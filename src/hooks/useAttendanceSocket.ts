"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchAttendanceLogs,
  fetchClientConfig,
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
  StreamCameraInfo,
  VectorStoreStatus,
  WsIncomingMessage,
} from "@/lib/types";

export type WsConnectionStatus = "connecting" | "connected" | "reconnecting";

const SYNC_CHANNEL_NAME = "aiface_attendance_sync";

export function useAttendanceSocket() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(true);
  const [liveDetections, setLiveDetections] = useState<LiveDetectionEvent[]>([]);
  const [streamCameras, setStreamCameras] = useState<StreamCameraInfo[]>([]);
  const [vectorStore, setVectorStore] = useState<VectorStoreStatus | null>(null);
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
  }, []);

  const pushDetection = useCallback((detection?: LiveDetectionEvent | null) => {
    if (!detection) return;
    setLiveDetections((prev) => [detection, ...prev].slice(0, 8));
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

  const notifyOtherTabs = useCallback((type: "dashboard_cleared" | "backup_restored") => {
    try {
      channelRef.current?.postMessage({ type });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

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
        const status = await fetchStreamStatus();
        if (!cancelled) {
          if (status.recognition_threshold !== undefined) {
            setRecognitionThreshold(
              Number(status.recognition_threshold) || 0.9
            );
          }
          if (status.vector_store) {
            setVectorStore(status.vector_store);
          }
          mergeActiveCameras(status.cameras);
          if (
            Array.isArray(status.recent_detections) &&
            status.recent_detections.length > 0
          ) {
            setLiveDetections((prev) =>
              prev.length === 0 ? status.recent_detections.slice(0, 8) : prev
            );
          }
        }
      } catch {
        // Stream status is optional during cold boot
      }
    };

    const connectWs = () => {
      if (cancelled) return;
      const wsUrl = getWebSocketUrl();
      setWsStatus((prev) => (prev === "reconnecting" ? "reconnecting" : "connecting"));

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

            if (data.event === "STREAM_HEARTBEAT") {
              mergeActiveCameras(data.cameras);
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
    }, 4000);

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
    recognitionThreshold,
    minSharpness,
    wsStatus,
    lastPulsedRecordId,
    refreshLogs,
    notifyOtherTabs,
  };
}
