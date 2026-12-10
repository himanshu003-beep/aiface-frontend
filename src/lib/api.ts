import { getApiBase } from "./config";
import {
  AttendanceRecord,
  ClientConfigResponse,
  EmployeeItem,
  EmployeePhotosComparison,
  FaceValidationQuality,
  HealthResponse,
  LivenessEventsResponse,
  LivenessStatusResponse,
  RegistrationCamerasResponse,
  RtspSnapshotResponse,
  StreamStatusResponse,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await res.json();
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBase()}${path}`;
  const res = await fetch(url, init);
  if (!res.ok) {
    const errBody = await parseJsonSafe(res);
    const jsonMsg =
      (typeof errBody.detail === "string" && errBody.detail) ||
      (typeof errBody.message === "string" && errBody.message) ||
      (typeof errBody.reason === "string" && errBody.reason) ||
      "";
    const msg =
      jsonMsg ||
      (res.status >= 500
        ? `Backend API server unreachable or internal error (HTTP ${res.status}). Ensure aiface-backend is running on port 8000.`
        : `HTTP ${res.status}`);
    throw new ApiError(msg, res.status);
  }
  return (await res.json()) as T;
}

export function fetchClientConfig(): Promise<ClientConfigResponse> {
  return requestJson<ClientConfigResponse>("/api/config/client");
}

export function fetchHealthStatus(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health");
}

export function fetchStreamStatus(): Promise<StreamStatusResponse> {
  return requestJson<StreamStatusResponse>("/api/stream/status");
}

export function fetchAttendanceLogs(): Promise<AttendanceRecord[]> {
  return requestJson<AttendanceRecord[]>("/attendance/logs");
}

export function fetchEmployeeList(): Promise<EmployeeItem[]> {
  return requestJson<EmployeeItem[]>("/api/employees/list");
}

export function fetchEmployeePhotos(empId: string): Promise<EmployeePhotosComparison> {
  return requestJson<EmployeePhotosComparison>(
    `/api/employees/${encodeURIComponent(empId)}/photos`
  );
}

export function deleteEmployeeById(empId: string): Promise<{
  status: string;
  message: string;
  typesense_index_removed: boolean;
}> {
  return requestJson(`/api/employees/${encodeURIComponent(empId)}`, {
    method: "DELETE",
  });
}

export function clearAttendanceDashboard(): Promise<{
  status: string;
  message: string;
  backup: string;
  count: number;
}> {
  return requestJson("/api/attendance/clear-dashboard", {
    method: "POST",
  });
}

export function restoreLatestAttendanceBackup(): Promise<{
  status: string;
  message: string;
  count: number;
}> {
  return requestJson("/api/attendance/restore-latest-backup", {
    method: "POST",
  });
}

export function fetchRegistrationCameras(): Promise<RegistrationCamerasResponse> {
  return requestJson<RegistrationCamerasResponse>("/api/registration/cameras");
}

export function captureRtspGateSnapshot(
  gate: "office_login" | "office_logout"
): Promise<RtspSnapshotResponse> {
  return requestJson<RtspSnapshotResponse>(
    `/api/registration/rtsp-snapshot/${encodeURIComponent(gate)}`
  );
}

export async function validateFaceBlob(blob: Blob): Promise<FaceValidationQuality> {
  const fd = new FormData();
  fd.append("file", blob, "validate.jpg");
  return requestJson<FaceValidationQuality>("/api/employees/validate-face", {
    method: "POST",
    body: fd,
  });
}

export async function submitEmployeeRegistration(params: {
  mode: "create" | "add_angles";
  empId: string;
  name: string;
  shots: Array<{ blob: Blob; filename?: string }>;
}): Promise<{
  status: string;
  message: string;
  vector_count: number;
  recognition_threshold: number;
}> {
  const fd = new FormData();
  if (params.mode === "create") {
    fd.append("emp_id", params.empId.trim());
    fd.append("name", params.name.trim());
  }
  params.shots.forEach((shot, index) => {
    const filename =
      shot.filename ||
      (shot.blob instanceof File && shot.blob.name
        ? shot.blob.name
        : `${params.empId.trim()}_angle_${index + 1}.jpg`);
    fd.append("files", shot.blob, filename);
  });

  const path =
    params.mode === "add_angles"
      ? `/api/employees/${encodeURIComponent(params.empId.trim())}/add-photos`
      : "/api/employees/register";

  return requestJson(path, {
    method: "POST",
    body: fd,
  });
}

export function buildStreamFrameUrl(cameraId: string, cacheBust: number): string {
  return `${getApiBase()}/api/stream/frame/${encodeURIComponent(cameraId)}?t=${cacheBust}`;
}

export function fetchLivenessStatus(): Promise<LivenessStatusResponse> {
  return requestJson<LivenessStatusResponse>("/api/liveness/status");
}

export function fetchLivenessEvents(limit = 50): Promise<LivenessEventsResponse> {
  return requestJson<LivenessEventsResponse>(
    `/api/liveness/events?limit=${encodeURIComponent(String(limit))}`
  );
}
