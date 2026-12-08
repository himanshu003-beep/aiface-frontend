export type AttendanceFilter = "ALL" | "IN_OFFICE" | "CHECKED_OUT" | "UNAUTHORIZED";

export type LivenessStatusValue =
  | "LIVE"
  | "SPOOF"
  | "UNCERTAIN"
  | "PROCESSING"
  | "MODEL_UNAVAILABLE";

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

export interface LivenessEngineStatus {
  available: boolean;
  model_version: string;
  license?: string;
  model_file?: string;
  providers?: string[];
  last_latency_ms?: number | null;
  last_error?: string | null;
  loaded?: boolean;
}

export interface LivenessStatusResponse {
  engine: LivenessEngineStatus;
  config: {
    model_version: string;
    model_license: string;
    crop_scale: number;
    input_size: number[];
    min_frames: number;
    max_frames: number;
    max_sequence_age_seconds: number;
    live_threshold: number;
    spoof_threshold: number;
    min_frame_sharpness: number;
  };
  recent_events_count: number;
  server_time_ist?: string;
}

export interface SecurityEventItem {
  id: number | string | null;
  camera_id: string;
  track_id: string;
  event_type: "spoof_detected" | "liveness_uncertain" | "liveness_model_error" | string;
  model_version: string;
  created_at: string;
}

export interface LivenessEventsResponse {
  events: SecurityEventItem[];
  count: number;
  model_version: string;
  server_time_ist?: string;
}

export interface StreamTrackState {
  track_id: string;
  liveness_status: LivenessStatusValue | string;
  frames_collected: number;
  min_frames: number;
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
  track_states?: StreamTrackState[];
  seenAtClientMs?: number;
}

export interface LiveDetectionEvent {
  action: string;
  user_id: string;
  name: string;
  camera_id: string;
  camera_type: string;
  track_id?: string;
  liveness_status?: LivenessStatusValue | string;
  real_score?: number;
  spoof_score?: number;
  similarity_score?: number | string | null;
  threshold?: number;
  search_engine?: string;
  event_time_ist?: string;
  live_photo_url?: string;
  record_id?: number | string | null;
  reason?: string;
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
  liveness?: LivenessEngineStatus;
  recognition_threshold: number;
  registered_employees: number;
  attendance_logs_cached: number;
}

export interface StreamStatusResponse {
  cameras: StreamCameraInfo[];
  recent_detections: LiveDetectionEvent[];
  vector_store?: VectorStoreStatus;
  liveness?: LivenessEngineStatus;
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
  liveness?: LivenessEngineStatus;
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
  liveness?: LivenessEngineStatus;
}

export interface WsSecurityLivenessPayload {
  event: "spoof_detected" | "liveness_uncertain" | "liveness_model_error";
  camera_id: string;
  track_id: string;
  liveness_status: LivenessStatusValue | string;
  real_score?: number;
  spoof_score?: number;
  model_version?: string;
  reason?: string;
  event_time_ist?: string;
  liveness?: LivenessEngineStatus;
  security_event?: SecurityEventItem | null;
  vector_store?: VectorStoreStatus;
  recognition_threshold?: number;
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
  security_events?: SecurityEventItem[];
  event_time_ist?: string;
  server_time_ist?: string;
  search_engine?: string;
  recognition_threshold?: number;
  vector_store?: VectorStoreStatus;
  liveness?: LivenessEngineStatus;
}

export type WsIncomingMessage =
  | WsStreamHeartbeatPayload
  | WsCameraDetectionPayload
  | WsSecurityLivenessPayload
  | WsAttendanceUpdatePayload;
