"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ShieldCheck, Upload, Video, X } from "lucide-react";
import { toast } from "sonner";
import {
  captureRtspGateSnapshot,
  fetchRegistrationCameras,
  submitEmployeeRegistration,
  validateFaceBlob,
} from "@/lib/api";
import { MAX_REGISTRATION_SHOTS } from "@/lib/config";
import { RegistrationCameraOption } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";

type CaptureTab = "file" | "camera" | "rtsp";

interface QueuedShot {
  id: string;
  blob: Blob;
  previewUrl: string;
  angleKey: string;
  angleLabel: string;
  sharpness: number | string;
}

interface RegistrationStudioModalProps {
  open: boolean;
  mode: "create" | "add_angles";
  initialEmpId?: string;
  initialEmpName?: string;
  minSharpness: number;
  onClose: () => void;
  onSuccess: () => void;
}

const ANGLE_CHIPS = [
  { key: "Front Look", label: "1. Front Look" },
  { key: "Slight Left", label: "2. Slight Left" },
  { key: "Slight Right", label: "3. Slight Right" },
  { key: "Office Gate View", label: "4. Office Gate View" },
];

export function RegistrationStudioModal({
  open,
  mode,
  initialEmpId = "",
  initialEmpName = "",
  minSharpness,
  onClose,
  onSuccess,
}: RegistrationStudioModalProps) {
  const [empId, setEmpId] = useState(initialEmpId);
  const [empName, setEmpName] = useState(initialEmpName);
  const [activeTab, setActiveTab] = useState<CaptureTab>(
    mode === "add_angles" ? "camera" : "file"
  );
  const [selectedAngle, setSelectedAngle] = useState("Front Look");
  const [queuedShots, setQueuedShots] = useState<QueuedShot[]>([]);
  const [qualityBanner, setQualityBanner] = useState<{
    kind: "valid" | "invalid" | "pending" | "";
    message: string;
    sharpness?: number;
  }>({ kind: "", message: "" });

  const [rtspCameras, setRtspCameras] = useState<RegistrationCameraOption[]>([
    {
      id: "office_login",
      label: "Office Gate 1 (LOGIN RTSP Camera)",
      type: "rtsp",
      available: true,
    },
    {
      id: "office_logout",
      label: "Office Gate 2 (LOGOUT RTSP Camera)",
      type: "rtsp",
      available: true,
    },
  ]);
  const [selectedRtspGate, setSelectedRtspGate] = useState<
    "office_login" | "office_logout"
  >("office_login");
  const [rtspPreviewUrl, setRtspPreviewUrl] = useState<string>("");
  const [isFetchingRtsp, setIsFetchingRtsp] = useState(false);

  const [webcamDevices, setWebcamDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [isCapturingWebcam, setIsCapturingWebcam] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const shotsRef = useRef<QueuedShot[]>([]);
  const rtspPreviewRef = useRef<string>("");

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearAllObjectUrls = useCallback(() => {
    shotsRef.current.forEach((s) => URL.revokeObjectURL(s.previewUrl));
    shotsRef.current = [];
    if (rtspPreviewRef.current) {
      URL.revokeObjectURL(rtspPreviewRef.current);
      rtspPreviewRef.current = "";
    }
  }, []);

  useEffect(() => {
    shotsRef.current = queuedShots;
  }, [queuedShots]);

  useEffect(() => {
    let cancelled = false;
    fetchRegistrationCameras()
      .then((res) => {
        if (cancelled) return;
        const rtsp = (res.cameras || []).filter((c) => c.type === "rtsp");
        if (rtsp.length > 0) {
          setRtspCameras(rtsp);
          const firstAvail = rtsp.find((c) => c.available);
          if (
            firstAvail &&
            (firstAvail.id === "office_login" || firstAvail.id === "office_logout")
          ) {
            setSelectedRtspGate(firstAvail.id);
          }
        }
      })
      .catch(() => {
        // Optional discovery failure falls back to defaults
      });

    return () => {
      cancelled = true;
      stopWebcam();
      clearAllObjectUrls();
    };
  }, [stopWebcam, clearAllObjectUrls]);

  const refreshWebcamDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const videos = list.filter((d) => d.kind === "videoinput");
      setWebcamDevices(videos);
      setSelectedDeviceId((prev) => {
        if (prev && videos.some((v) => v.deviceId === prev)) return prev;
        return videos[0]?.deviceId || "";
      });
    } catch {
      // Ignore device enumeration errors
    }
  }, []);

  useEffect(() => {
    if (!open || activeTab !== "camera") {
      stopWebcam();
      return;
    }

    let cancelled = false;
    const startCam = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setQualityBanner({
          kind: "invalid",
          message:
            "Browser webcam access unavailable on this origin. Use Office Gate Camera or Upload Photo(s).",
        });
        setActiveTab("file");
        return;
      }

      stopWebcam();
      try {
        const videoConstraint: MediaTrackConstraints = selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: 640, height: 480 }
          : { width: 640, height: 480, facingMode: "user" };
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        await refreshWebcamDevices();
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setQualityBanner({
            kind: "invalid",
            message: `Webcam unavailable: ${msg}`,
          });
          setActiveTab("file");
        }
      }
    };

    startCam();
    return () => {
      cancelled = true;
      stopWebcam();
    };
  }, [open, activeTab, selectedDeviceId, stopWebcam, refreshWebcamDevices]);

  const queueVerifiedShot = useCallback(
    (
      blob: Blob,
      previewUrl: string,
      angleKey: string,
      angleLabel: string,
      sharpness?: number
    ): boolean => {
      if (shotsRef.current.length >= MAX_REGISTRATION_SHOTS) {
        URL.revokeObjectURL(previewUrl);
        toast.warning(
          `Maximum ${MAX_REGISTRATION_SHOTS} shots allowed. Remove a shot first.`
        );
        return false;
      }

      const nextShot: QueuedShot = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        blob,
        previewUrl,
        angleKey,
        angleLabel,
        sharpness: sharpness ?? "-",
      };

      const nextList = [...shotsRef.current, nextShot];
      shotsRef.current = nextList;
      setQueuedShots(nextList);

      const nextChip = ANGLE_CHIPS.find(
        (c) => !nextList.some((s) => s.angleKey === c.key)
      );
      if (nextChip) {
        setSelectedAngle(nextChip.key);
      }
      return true;
    },
    []
  );

  const removeShot = (id: string) => {
    const target = queuedShots.find((s) => s.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const next = queuedShots.filter((s) => s.id !== id);
    shotsRef.current = next;
    setQueuedShots(next);
  };

  const handleCaptureWebcam = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      toast.warning("Camera stream is still warming up.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        setIsCapturingWebcam(true);
        setQualityBanner({
          kind: "pending",
          message: "Checking face alignment and sharpness...",
        });
        try {
          const quality = await validateFaceBlob(blob);
          if (!quality.valid) {
            setQualityBanner({
              kind: "invalid",
              message: `Rejected: ${quality.reason}`,
              sharpness: quality.sharpness,
            });
            return;
          }
          const url = URL.createObjectURL(blob);
          const added = queueVerifiedShot(
            blob,
            url,
            selectedAngle,
            selectedAngle,
            quality.sharpness
          );
          if (added) {
            setQualityBanner({
              kind: "valid",
              message: `Added "${selectedAngle}" — ${quality.reason}`,
              sharpness: quality.sharpness,
            });
          }
        } catch (err) {
          setQualityBanner({
            kind: "invalid",
            message: `Validation failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        } finally {
          setIsCapturingWebcam(false);
        }
      },
      "image/jpeg",
      0.95
    );
  };

  const handleFetchRtspSnapshot = async () => {
    setIsFetchingRtsp(true);
    setQualityBanner({
      kind: "pending",
      message: `Fetching live frame from ${selectedRtspGate}...`,
    });
    try {
      const data = await captureRtspGateSnapshot(selectedRtspGate);
      const byteChars = atob(data.image_base64);
      const byteNums = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i += 1) {
        byteNums[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteNums], {
        type: data.content_type || "image/jpeg",
      });

      if (rtspPreviewRef.current) {
        URL.revokeObjectURL(rtspPreviewRef.current);
      }
      const previewUrl = URL.createObjectURL(blob);
      rtspPreviewRef.current = previewUrl;
      setRtspPreviewUrl(previewUrl);

      if (!data.quality?.valid) {
        setQualityBanner({
          kind: "invalid",
          message: `Gate frame captured, but failed quality check: ${
            data.quality?.reason || "Unclear face"
          }`,
          sharpness: data.quality?.sharpness,
        });
        return;
      }

      const trayUrl = URL.createObjectURL(blob);
      const displayLabel =
        selectedRtspGate === "office_logout"
          ? "Office Logout Gate"
          : "Office Login Gate";
      const added = queueVerifiedShot(
        blob,
        trayUrl,
        "Office Gate View",
        displayLabel,
        data.quality.sharpness
      );
      if (added) {
        setQualityBanner({
          kind: "valid",
          message: `Captured from ${displayLabel} — ${data.quality.reason}`,
          sharpness: data.quality.sharpness,
        });
      }
    } catch (err) {
      setQualityBanner({
        kind: "invalid",
        message: `RTSP capture failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsFetchingRtsp(false);
    }
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (files.length === 0) return;

    setQualityBanner({
      kind: "pending",
      message: `Inspecting ${files.length} selected photo(s)...`,
    });

    let addedCount = 0;
    let lastError = "";
    let lastSharpness: number | undefined;

    for (const file of files) {
      if (shotsRef.current.length >= MAX_REGISTRATION_SHOTS) break;
      try {
        const quality = await validateFaceBlob(file);
        lastSharpness = quality.sharpness;
        if (!quality.valid) {
          lastError = `${file.name}: ${quality.reason}`;
          continue;
        }
        const url = URL.createObjectURL(file);
        const added = queueVerifiedShot(
          file,
          url,
          selectedAngle,
          selectedAngle,
          quality.sharpness
        );
        if (added) addedCount += 1;
      } catch (err) {
        lastError = `${file.name}: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    if (addedCount > 0 && !lastError) {
      setQualityBanner({
        kind: "valid",
        message: `Verified and queued ${addedCount} photo(s).`,
        sharpness: lastSharpness,
      });
    } else if (addedCount > 0 && lastError) {
      setQualityBanner({
        kind: "pending",
        message: `Queued ${addedCount} photo(s). Skipped: ${lastError}`,
        sharpness: lastSharpness,
      });
    } else if (lastError) {
      setQualityBanner({
        kind: "invalid",
        message: lastError,
        sharpness: lastSharpness,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = empId.trim();
    const cleanName = empName.trim();
    if (!cleanId || !cleanName) {
      toast.error("Please enter both Employee ID and Name.");
      return;
    }
    if (queuedShots.length === 0) {
      toast.error(
        "Please capture or upload at least 1 clear verified face shot."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitEmployeeRegistration({
        mode,
        empId: cleanId,
        name: cleanName,
        shots: queuedShots.map((s) => ({ blob: s.blob })),
      });
      toast.success(res.message || "Saved successfully.");
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setQualityBanner({ kind: "invalid", message: msg });
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const sharpnessPct =
    qualityBanner.sharpness !== undefined
      ? Math.min(100, Math.round((qualityBanner.sharpness / (minSharpness * 2)) * 100))
      : 0;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={
        mode === "add_angles"
          ? `Add Camera Angles — ${empName} (${empId})`
          : "Register New Employee"
      }
      subtitle="Enroll clear multi-angle portraits verified against sharpness & Typesense 0.90 threshold"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="regEmpId"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400"
            >
              User ID (Unique Employee ID)
            </label>
            <input
              id="regEmpId"
              type="text"
              value={empId}
              readOnly={mode === "add_angles"}
              onChange={(e) => setEmpId(e.target.value)}
              placeholder="e.g. Emp_01"
              maxLength={50}
              required
              className="w-full rounded-lg border border-slate-700/70 bg-slate-950 px-3 py-2 text-sm text-slate-100 read-only:opacity-65 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="regName"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400"
            >
              User Name (Full Name)
            </label>
            <input
              id="regName"
              type="text"
              value={empName}
              readOnly={mode === "add_angles"}
              onChange={(e) => setEmpName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              maxLength={100}
              required
              className="w-full rounded-lg border border-slate-700/70 bg-slate-950 px-3 py-2 text-sm text-slate-100 read-only:opacity-65 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Step 1: Choose Camera Source
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              {
                id: "camera" as const,
                label: "Webcam Studio",
                icon: <Camera className="h-3.5 w-3.5" />,
              },
              {
                id: "rtsp" as const,
                label: "Office Gate Camera",
                icon: <Video className="h-3.5 w-3.5" />,
              },
              {
                id: "file" as const,
                label: "Upload Photo(s)",
                icon: <Upload className="h-3.5 w-3.5" />,
              },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === "rtsp") {
                      setSelectedAngle("Office Gate View");
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-blue-500 bg-blue-600/20 text-blue-200"
                      : "border-slate-700/70 bg-slate-950 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Step 2: Target Angle (2–4 angles recommended)
          </span>
          <div className="flex flex-wrap gap-2">
            {ANGLE_CHIPS.map((chip) => {
              const done = queuedShots.some((s) => s.angleKey === chip.key);
              const active = selectedAngle === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setSelectedAngle(chip.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "border-blue-500 bg-blue-600/25 text-blue-200"
                      : done
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {done && <Check className="h-3 w-3" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === "file" && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4">
            <label
              htmlFor="regPhotoFile"
              className="mb-1.5 block text-xs font-semibold text-slate-300"
            >
              Select clear face portrait(s)
            </label>
            <input
              id="regPhotoFile"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileUpload}
              className="block w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-2 text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
            />
            <p className="mt-2 text-[11px] text-slate-400">
              Each photo is automatically checked for single face &amp; sharpness
              (&ge; {minSharpness.toFixed(0)}).
            </p>
          </div>
        )}

        {activeTab === "camera" && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-4">
            <div className="flex w-full items-center gap-2">
              <label
                htmlFor="webcamDeviceSelect"
                className="text-xs font-semibold text-slate-400"
              >
                Camera:
              </label>
              <select
                id="webcamDeviceSelect"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
              >
                {webcamDevices.length === 0 ? (
                  <option value="">Default Webcam</option>
                ) : (
                  webcamDevices.map((dev, i) => (
                    <option key={dev.deviceId || i} value={dev.deviceId}>
                      {dev.label || `Camera ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="relative w-full max-w-md overflow-hidden rounded-xl border border-slate-700 bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="aspect-video w-full object-cover"
              />
              {/* Face alignment oval overlay */}
              <svg
                viewBox="0 0 320 180"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <ellipse
                  cx="160"
                  cy="90"
                  rx="52"
                  ry="68"
                  fill="none"
                  stroke="rgba(96, 165, 250, 0.72)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </svg>
            </div>

            <button
              type="button"
              disabled={isCapturingWebcam}
              onClick={handleCaptureWebcam}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {isCapturingWebcam ? "Validating..." : "Capture & Check Face"}
            </button>
          </div>
        )}

        {activeTab === "rtsp" && (
          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="rtspGateSelect"
                className="text-xs font-semibold text-slate-400"
              >
                Office Gate:
              </label>
              <select
                id="rtspGateSelect"
                value={selectedRtspGate}
                onChange={(e) =>
                  setSelectedRtspGate(
                    e.target.value as "office_login" | "office_logout"
                  )
                }
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
              >
                {rtspCameras.map((cam) => (
                  <option
                    key={cam.id}
                    value={cam.id}
                    disabled={!cam.available}
                  >
                    {cam.label}
                    {cam.available ? "" : " (Not configured)"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isFetchingRtsp}
                onClick={handleFetchRtspSnapshot}
                className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
              >
                {isFetchingRtsp ? "Fetching..." : "Capture Gate Frame"}
              </button>
            </div>

            {rtspPreviewUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={rtspPreviewUrl}
                alt="Office gate frame preview"
                className="max-h-60 w-full rounded-xl border border-slate-700 bg-black object-contain"
              />
            )}
          </div>
        )}

        {qualityBanner.kind && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              qualityBanner.kind === "valid"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : qualityBanner.kind === "invalid"
                ? "border-red-500/40 bg-red-500/15 text-red-200"
                : "border-amber-500/40 bg-amber-500/15 text-amber-200"
            }`}
          >
            <div className="font-semibold">{qualityBanner.message}</div>
            {qualityBanner.sharpness !== undefined && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full transition-all ${
                      qualityBanner.sharpness >= minSharpness
                        ? "bg-emerald-400"
                        : "bg-red-400"
                    }`}
                    style={{ width: `${sharpnessPct}%` }}
                  />
                </div>
                <span className="tabular-nums text-[10.5px] opacity-85">
                  {qualityBanner.sharpness.toFixed(1)} / {minSharpness.toFixed(0)}
                </span>
              </div>
            )}
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Step 3: Verified Capture Queue
            </span>
            <span className="text-xs font-semibold tabular-nums text-slate-400">
              {queuedShots.length} / {MAX_REGISTRATION_SHOTS} shots ready
            </span>
          </div>

          {queuedShots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/75 p-4 text-center text-xs text-slate-400">
              No verified face shots queued yet. Capture from Webcam, Office
              Gate Camera, or upload photos.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {queuedShots.map((shot) => (
                <div
                  key={shot.id}
                  className="relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950 p-1.5 text-center"
                >
                  <button
                    type="button"
                    aria-label="Remove shot"
                    onClick={() => removeShot(shot.id)}
                    className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/90 text-slate-300 hover:bg-red-600 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={shot.previewUrl}
                    alt={shot.angleLabel}
                    className="h-20 w-full rounded-lg object-cover"
                  />
                  <div className="mt-1 truncate text-[10.5px] font-semibold text-slate-200">
                    {shot.angleLabel}
                  </div>
                  <div className="text-[10px] tabular-nums text-emerald-400">
                    Sharp: {shot.sharpness}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
        >
          {isSubmitting
            ? mode === "add_angles"
              ? "Saving Angles..."
              : "Registering Face..."
            : mode === "add_angles"
            ? "Save Additional Face Angles"
            : "Submit & Register Employee"}
        </button>
      </form>
    </ModalShell>
  );
}
