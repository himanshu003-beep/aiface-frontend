export const DUMMY_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 24 24' fill='%2364748b'><path d='M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'/></svg>";

export const MAX_REGISTRATION_SHOTS = 5;
export const DEFAULT_RECOGNITION_THRESHOLD = 0.9;
export const DEFAULT_MIN_SHARPNESS = 45.0;

export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_BACKEND_BASE?.trim();
  if (!configured) {
    // Same-origin Next.js rewrites proxy /api/*, /attendance/*, /captures/*, /employee_photos/*
    return "";
  }
  return configured.replace(/\/+$/, "");
}

export function getWebSocketUrl(): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (configured) {
    return configured;
  }

  if (typeof window === "undefined") {
    return "ws://127.0.0.1:8000/ws/attendance";
  }

  const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.hostname || "127.0.0.1";
  const backendPort = process.env.NEXT_PUBLIC_BACKEND_PORT?.trim() || "8000";
  return `${wsProto}//${host}:${backendPort}/ws/attendance`;
}

export function resolvePhotoUrl(value?: string | null): string {
  if (!value) {
    return DUMMY_AVATAR;
  }

  const trimmed = String(value).trim();
  if (!trimmed) {
    return DUMMY_AVATAR;
  }

  if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }

  const base = getApiBase();
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${normalizedPath}`;
}
