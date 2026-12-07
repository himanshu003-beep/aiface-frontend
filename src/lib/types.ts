export type AttendanceFilter = "ALL" | "IN_OFFICE" | "CHECKED_OUT" | "UNAUTHORIZED";

export interface VectorStoreStatus {
  backend?: string;
  primary_engine?: string;
  active_search_engine?: string;
  last_search_engine?: string;
  in_memory_numpy_removed?: boolean;
  enabled?: boolean;
  client_installed?: boolean;
  ready?: boolean;
  unknown_ready?: boolean;
  collection?: string;
  unknown_collection?: string;
  last_error?: string | null;
}

export interface AttendanceRecord {
  id: number | string;
  user_id: string;
  name: string;
  camera_id: string;
  photo_url?: string | null;
  live_photo_url?: string | null;
  registered_photo_url?: string | null;
  similarity_score?: string | number | null;
  login_time?: string | null;
  logout_time?: string | null;
  duration?: string | null;
  status: string;
}

export interface EmployeeItem {
  emp_id: string;
  name: string;
  photo_url?: string;
  latest_live_photo?: string;
  latest_live_timestamp?: string;
  vector_count: number;
}

export interface EmployeePhotosComparison {
  emp_id: string;
  name: string;
  registered_photo?: string;
  latest_live_photo?: string;
  latest_live_timestamp?: string;
}

export interface StreamCameraInfo {
  camera_id: string;
  camera_type: string;
  mode_info?: string;
  updated_at_ist?: string;
  updated_at_ts?: number;
  age_seconds?: number;
  active?: boolean;
  seenAtClientMs?: number;
}

export interface LiveDetectionEvent {
  action: string;
  user_id: string;
  name: string;
  camera_id: string;
  camera_type: string;
  similarity_score?: number | string | null;
  threshold?: number;
  search_engine?: string;
  event_time_ist?: string;
  live_photo_url?: string;
  record_id?: number | string | null;
}

export interface ClientConfigResponse {
  refresh_interval_seconds: number;
  recognition_threshold: number;
  unknown_threshold: number;
  min_registration_sharpness: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  vector_store?: VectorStoreStatus;
  recognition_threshold: number;
  registered_employees: number;
  attendance_logs_cached: number;
}

export interface StreamStatusResponse {
  cameras: StreamCameraInfo[];
  recent_detections: LiveDetectionEvent[];
  vector_store?: VectorStoreStatus;
  recognition_threshold?: number;
  server_time_ist?: string;
}

export interface RegistrationCameraOption {
  id: string;
  label: string;
  type: "webcam" | "rtsp" | string;
  available: boolean;
}

export interface RegistrationCamerasResponse {
  cameras: RegistrationCameraOption[];
  min_sharpness: number;
}

export interface FaceValidationQuality {
  valid: boolean;
  face_detected: boolean;
  face_count?: number;
  sharpness?: number;
  min_sharpness?: number;
  width?: number;
  height?: number;
  reason: string;
}

export interface RtspSnapshotResponse {
  status: string;
  gate: string;
  content_type: string;
  image_base64: string;
  quality: FaceValidationQuality;
}

export interface WsStreamHeartbeatPayload {
  event: "STREAM_HEARTBEAT";
  cameras?: StreamCameraInfo[];
  event_time_ist?: string;
  vector_store?: VectorStoreStatus;
  recognition_threshold?: number;
  search_engine?: string;
}

export interface WsCameraDetectionPayload {
  event: "CAMERA_DETECTION";
  detection?: LiveDetectionEvent;
  event_time_ist?: string;
  search_engine?: string;
  recognition_threshold?: number;
  vector_store?: VectorStoreStatus;
}

export interface WsAttendanceUpdatePayload {
  event: "ATTENDANCE_UPDATE";
  action:
    | "initial_load"
    | "login_recorded"
    | "logout_recorded"
    | "unknown_detected"
    | "dashboard_cleared"
    | "backup_restored"
    | string;
  record?: AttendanceRecord | null;
  logs?: AttendanceRecord[];
  detection?: LiveDetectionEvent;
  stream_cameras?: StreamCameraInfo[];
  recent_detections?: LiveDetectionEvent[];
  event_time_ist?: string;
  server_time_ist?: string;
  search_engine?: string;
  recognition_threshold?: number;
  vector_store?: VectorStoreStatus;
}

export type WsIncomingMessage =
  | WsStreamHeartbeatPayload
  | WsCameraDetectionPayload
  | WsAttendanceUpdatePayload;
