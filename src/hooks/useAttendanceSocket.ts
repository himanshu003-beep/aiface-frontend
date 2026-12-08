"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  fetchAttendanceLogs,
  fetchClientConfig,
  fetchLivenessEvents,
  fetchLivenessStatus,
  fetchStreamStatus,
} from "@/lib/api";
import { upsertAttendanceRecord } from "@/lib/attendance-utils";
import {
  DEFAULT_MIN_SHARPNESS,
  DEFAULT_RECOGNITION_THRESHOLD,
  getWebSocketUrl,
} from "@/lib/config";
import {
  AttendanceRecord,
  LiveDetectionEvent,
  LivenessEngineStatus,
  SecurityEventItem,
  StreamCameraInfo,
  VectorStoreStatus,
  WsIncomingMessage,
} from "@/lib/types";

export type WsConnectionStatus = "connecting" | "connected" | "reconnecting";

export interface ActiveLivenessBanner {
  status: string;
  camera_id: string;
  track_id: string;
  real_score?: number;
  event_time_ist?: string;
  seenAtClientMs: number;
}

const SYNC_CHANNEL_NAME = "aiface_attendance_sync";
const LIVENESS_DISPLAY_TTL_MS = 10000;

export function useAttendanceSocket() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(true);
  const [liveDetections, setLiveDetections] = useState<LiveDetectionEvent[]>([]);
  const [streamCameras, setStreamCameras] = useState<StreamCameraInfo[]>([]);
  const [vectorStore, setVectorStore] = useState<VectorStoreStatus | null>(null);
  const [livenessEngine, setLivenessEngine] =
    useState<LivenessEngineStatus | null>(null);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventItem[]>([]);
  const [activeLivenessBanner, setActiveLivenessBanner] =
    useState<ActiveLivenessBanner | null>(null);
  const [recognitionThreshold, setRecognitionThreshold] = useState<number>(
    DEFAULT_RECOGNITION_THRESHOLD
  );
  const [minSharpness, setMinSharpness] = useState<number>(DEFAULT_MIN_SHARPNESS);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>("connecting");
  const [lastPulsedRecordId, setLastPulsedRecordId] = useState<
    string | number | null
  >(null);
  const [cameraHeartbeatTick, setCameraHeartbeatTick] = useState<number>(0);

  const socketRef = useRef<WebSocket | null>(null);
  const pollIntervalMsRef = useRef<number>(15000);
  const pollTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const triggerPulse = useCallback((recordId?: string | number | null) => {
    if (recordId === null || recordId === undefined || recordId === "") {
      return;
    }
    setLastPulsedRecordId(recordId);
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setLastPulsedRecordId(null);
    }, 2500);
  }, []);

  const mergeActiveCameras = useCallback((cameras?: StreamCameraInfo[]) => {
    const nowMs = Date.now();
    const fresh = (Array.isArray(cameras) ? cameras : [])
      .filter((cam) => cam && cam.camera_id && cam.active !== false)
      .map((cam) => ({ ...cam, seenAtClientMs: nowMs }));
    setStreamCameras(fresh);
    setCameraHeartbeatTick((n) => n + 1);

    // Reflect live PROCESSING status while edge buffers frames for a track
    for (const cam of fresh) {
      const processingTrack = (cam.track_states || []).find(
        (tr) => String(tr.liveness_status).toUpperCase() === "PROCESSING"
      );
      if (processingTrack) {
        setActiveLivenessBanner({
          status: "PROCESSING",
          camera_id: cam.camera_id,
          track_id: processingTrack.track_id,
          event_time_ist: cam.updated_at_ist,
          seenAtClientMs: nowMs,
        });
        break;
      }
    }
  }, []);

  const pushDetection = useCallback((detection?: LiveDetectionEvent | null) => {
    if (!detection) return;
    setLiveDetections((prev) => [detection, ...prev].slice(0, 8));
    if (detection.liveness_status) {
      setActiveLivenessBanner({
        status: detection.liveness_status,
        camera_id: detection.camera_id,
        track_id: detection.track_id || "face_001",
        real_score: detection.real_score,
        event_time_ist: detection.event_time_ist,
        seenAtClientMs: Date.now(),
      });
    }
  }, []);

  const refreshLogs = useCallback(async (silent = false) => {
    try {
      const logs = await fetchAttendanceLogs();
      setRecords(Array.isArray(logs) ? logs : []);
    } catch (err) {
      if (!silent) {
        console.error("[REST] Failed to fetch attendance logs:", err);
      }
    } finally {
      setIsLoadingLogs(false);
    }
  }, []);

  const refreshSecurityEvents = useCallback(async () => {
    try {
      const res = await fetchLivenessEvents(50);
      if (Array.isArray(res.events)) {
        setSecurityEvents(res.events);
      }
    } catch {
      // Optional telemetry refresh
    }
  }, []);

  const notifyOtherTabs = useCallback(
    (type: "dashboard_cleared" | "backup_restored") => {
      try {
        channelRef.current?.postMessage({ type });
      } catch {
        // Ignore BroadcastChannel errors
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;

    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.onmessage = (evt) => {
        if (
          evt.data?.type === "dashboard_cleared" ||
          evt.data?.type === "backup_restored"
        ) {
          refreshLogs(true);
        }
      };
      channelRef.current = bc;
    }

    const startFallbackPoller = () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
      pollTimerRef.current = window.setInterval(() => {
        const isWsOpen =
          socketRef.current &&
          socketRef.current.readyState === WebSocket.OPEN;
        if (document.visibilityState === "visible" && !isWsOpen) {
          refreshLogs(true);
        }
      }, pollIntervalMsRef.current);
    };

    const bootstrapInitial = async () => {
      try {
        const cfg = await fetchClientConfig();
        if (!cancelled) {
          if (cfg.recognition_threshold) {
            setRecognitionThreshold(Number(cfg.recognition_threshold) || 0.9);
          }
          if (cfg.min_registration_sharpness) {
            setMinSharpness(Number(cfg.min_registration_sharpness) || 45.0);
          }
          if (cfg.refresh_interval_seconds) {
            pollIntervalMsRef.current =
              Math.max(3, Number(cfg.refresh_interval_seconds)) * 1000;
          }
        }
      } catch {
        // Default interval fallback
      }
      startFallbackPoller();

      await refreshLogs(false);

      try {
        const [streamRes, liveRes, secRes] = await Promise.all([
          fetchStreamStatus().catch(() => null),
          fetchLivenessStatus().catch(() => null),
          fetchLivenessEvents(50).catch(() => null),
        ]);
        if (!cancelled && streamRes) {
          if (streamRes.recognition_threshold !== undefined) {
            setRecognitionThreshold(
              Number(streamRes.recognition_threshold) || 0.9
            );
          }
          if (streamRes.vector_store) setVectorStore(streamRes.vector_store);
          if (streamRes.liveness) setLivenessEngine(streamRes.liveness);
          mergeActiveCameras(streamRes.cameras);
          if (
            Array.isArray(streamRes.recent_detections) &&
            streamRes.recent_detections.length > 0
          ) {
            setLiveDetections((prev) =>
              prev.length === 0 ? streamRes.recent_detections.slice(0, 8) : prev
            );
          }
        }
        if (!cancelled && liveRes?.engine) {
          setLivenessEngine(liveRes.engine);
        }
        if (!cancelled && Array.isArray(secRes?.events)) {
          setSecurityEvents(secRes.events);
        }
      } catch {
        // Optional status hydration
      }
    };

    const connectWs = () => {
      if (cancelled) return;
      const wsUrl = getWebSocketUrl();
      setWsStatus((prev) =>
        prev === "reconnecting" ? "reconnecting" : "connecting"
      );

      try {
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          setWsStatus("connected");
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          try {
            const data = JSON.parse(event.data) as WsIncomingMessage;
            if (data.recognition_threshold !== undefined) {
              setRecognitionThreshold(Number(data.recognition_threshold) || 0.9);
            }
            if (data.vector_store) {
              setVectorStore(data.vector_store);
            }
            if ("liveness" in data && data.liveness) {
              setLivenessEngine(data.liveness);
            }

            if (data.event === "STREAM_HEARTBEAT") {
              mergeActiveCameras(data.cameras);
              return;
            }

            if (
              data.event === "spoof_detected" ||
              data.event === "liveness_uncertain" ||
              data.event === "liveness_model_error"
            ) {
              setActiveLivenessBanner({
                status: data.liveness_status,
                camera_id: data.camera_id,
                track_id: data.track_id,
                real_score: data.real_score,
                event_time_ist: data.event_time_ist,
                seenAtClientMs: Date.now(),
              });

              const syntheticDetection: LiveDetectionEvent = {
                action: data.event,
                user_id: "-",
                name:
                  data.event === "spoof_detected"
                    ? "Presentation Attack Blocked"
                    : data.event === "liveness_model_error"
                    ? "Liveness Engine Offline"
                    : "Liveness Check Uncertain",
                camera_id: data.camera_id,
                camera_type: "SECURITY",
                track_id: data.track_id,
                liveness_status: data.liveness_status,
                real_score: data.real_score,
                spoof_score: data.spoof_score,
                similarity_score: "-",
                event_time_ist: data.event_time_ist,
                reason: data.reason,
              };
              setLiveDetections((prev) => [syntheticDetection, ...prev].slice(0, 8));

              if (data.security_event) {
                const ev = data.security_event;
                setSecurityEvents((prev) => [ev, ...prev].slice(0, 100));
              }

              if (data.event === "spoof_detected") {
                toast.error(
                  `SPOOF DETECTED at ${data.camera_id} (${data.track_id}) — Recognition Skipped`
                );
              } else if (data.event === "liveness_model_error") {
                toast.error(
                  `Liveness model unavailable at ${data.camera_id} — Fail-closed active`
                );
              }
              return;
            }

            if (data.event === "CAMERA_DETECTION") {
              if (data.detection) {
                pushDetection(data.detection);
                if (data.detection.record_id) {
                  triggerPulse(data.detection.record_id);
                }
              }
              return;
            }

            if (data.event !== "ATTENDANCE_UPDATE") {
              return;
            }

            setIsLoadingLogs(false);

            if (
              data.action === "initial_load" ||
              data.action === "dashboard_cleared" ||
              data.action === "backup_restored"
            ) {
              setRecords(Array.isArray(data.logs) ? data.logs : []);
              if (Array.isArray(data.stream_cameras)) {
                mergeActiveCameras(data.stream_cameras);
              }
              if (Array.isArray(data.recent_detections)) {
                setLiveDetections(data.recent_detections.slice(0, 8));
              }
              if (Array.isArray(data.security_events)) {
                setSecurityEvents(data.security_events);
              }
            } else if (
              data.action === "login_recorded" ||
              data.action === "unknown_detected" ||
              data.action === "logout_recorded"
            ) {
              if (Array.isArray(data.logs)) {
                setRecords(data.logs);
              } else if (data.record) {
                const updatedRecord = data.record;
                setRecords((prev) => upsertAttendanceRecord(prev, updatedRecord));
              }
              if (data.record?.id) {
                triggerPulse(data.record.id);
              }
              if (data.detection) {
                pushDetection(data.detection);
              }
            }
          } catch (err) {
            console.error("[WS] Failed to parse event:", err);
          }
        };

        ws.onclose = () => {
          if (socketRef.current === ws) {
            socketRef.current = null;
          }
          if (cancelled) return;
          setWsStatus("reconnecting");
          reconnectTimer = window.setTimeout(connectWs, 3000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setWsStatus("reconnecting");
        reconnectTimer = window.setTimeout(connectWs, 3000);
      }
    };

    bootstrapInitial();
    connectWs();

    const stalenessTimer = window.setInterval(() => {
      const now = Date.now();
      setStreamCameras((prev) => {
        if (prev.length === 0) return prev;
        const kept = prev.filter((c) => now - (c.seenAtClientMs || 0) <= 10000);
        return kept.length === prev.length ? prev : kept;
      });
      setActiveLivenessBanner((prev) => {
        if (!prev) return null;
        return now - prev.seenAtClientMs > LIVENESS_DISPLAY_TTL_MS ? null : prev;
      });
    }, 3000);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      window.clearInterval(stalenessTimer);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
    };
  }, [mergeActiveCameras, pushDetection, refreshLogs, triggerPulse]);

  return {
    records,
    setRecords,
    isLoadingLogs,
    liveDetections,
    streamCameras,
    cameraHeartbeatTick,
    vectorStore,
    livenessEngine,
    securityEvents,
    activeLivenessBanner,
    recognitionThreshold,
    minSharpness,
    wsStatus,
    lastPulsedRecordId,
    refreshLogs,
    refreshSecurityEvents,
    notifyOtherTabs,
  };
}
