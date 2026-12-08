import { AttendanceFilter, AttendanceRecord } from "./types";

export interface AttendanceStats {
  total: number;
  inOffice: number;
  checkedOut: number;
  unauthorized: number;
}

export interface ActionBadgeStyle {
  text: string;
  tone: "success" | "checkedout" | "danger";
}

export function isUnknownRecord(record: Pick<AttendanceRecord, "status" | "user_id">): boolean {
  return record.status === "UNAUTHORIZED" || record.user_id === "UNKNOWN";
}

export function computeAttendanceStats(records: AttendanceRecord[]): AttendanceStats {
  let inOffice = 0;
  let checkedOut = 0;
  let unauthorized = 0;

  for (const record of records) {
    if (record.status === "IN OFFICE") {
      inOffice += 1;
    } else if (record.status === "CHECKED OUT") {
      checkedOut += 1;
    } else if (isUnknownRecord(record)) {
      unauthorized += 1;
    }
  }

  return {
    total: records.length,
    inOffice,
    checkedOut,
    unauthorized,
  };
}

export function filterAttendanceRecords(
  records: AttendanceRecord[],
  filter: AttendanceFilter,
  searchQuery: string
): AttendanceRecord[] {
  let filtered = records;

  if (filter === "IN_OFFICE") {
    filtered = filtered.filter((r) => r.status === "IN OFFICE");
  } else if (filter === "CHECKED_OUT") {
    filtered = filtered.filter((r) => r.status === "CHECKED OUT");
  } else if (filter === "UNAUTHORIZED") {
    filtered = filtered.filter((r) => isUnknownRecord(r));
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) {
    return filtered;
  }

  return filtered.filter((record) => {
    const fields = [
      record.id,
      record.user_id,
      record.name,
      record.camera_id,
      record.status,
      record.login_time,
      record.logout_time,
    ];
    return fields.some((val) =>
      String(val ?? "")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  });
}

export function upsertAttendanceRecord(
  current: AttendanceRecord[],
  incoming: AttendanceRecord
): AttendanceRecord[] {
  const existingIdx = current.findIndex(
    (item) => String(item.id) === String(incoming.id)
  );
  if (existingIdx === -1) {
    return [incoming, ...current];
  }
  const next = [...current];
  next[existingIdx] = incoming;
  return next;
}

export function formatDetectionActionLabel(action?: string): ActionBadgeStyle {
  const map: Record<string, ActionBadgeStyle> = {
    login_recorded: { text: "CHECKED IN", tone: "success" },
    logout_recorded: { text: "CHECKED OUT", tone: "checkedout" },
    unknown_detected: { text: "UNKNOWN VISITOR", tone: "danger" },
    already_logged_in_suppressed: { text: "IN OFFICE (SEEN)", tone: "success" },
    no_active_login_found: { text: "NO ACTIVE LOGIN", tone: "danger" },
    cooldown_throttled: { text: "VERIFIED (COOLDOWN)", tone: "success" },
    unknown_suppressed: { text: "UNKNOWN (SEEN)", tone: "danger" },
    uncertain_suppressed: { text: "EVALUATING", tone: "checkedout" },
    spoof_detected: { text: "SPOOF BLOCKED", tone: "danger" },
    liveness_uncertain: { text: "LIVENESS UNCERTAIN", tone: "checkedout" },
    liveness_model_error: { text: "LIVENESS ERROR", tone: "danger" },
    alignment_failed: { text: "ALIGNMENT FAILED", tone: "danger" },
  };
  if (action && map[action]) {
    return map[action];
  }
  return {
    text: String(action || "DETECTED").toUpperCase(),
    tone: "checkedout",
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const neutralized = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildAttendanceCsv(records: AttendanceRecord[]): string {
  const headers = [
    "Log ID",
    "User ID",
    "Name",
    "Camera Gate",
    "Login Time (IST)",
    "Logout Time (IST)",
    "Duration",
    "Status",
    "Similarity Score",
  ];
  const lines = [headers.join(",")];
  for (const r of records) {
    lines.push(
      [
        r.id,
        r.user_id,
        r.name,
        r.camera_id,
        r.login_time || "-",
        r.logout_time || "-",
        r.duration || "-",
        r.status,
        r.similarity_score ?? "-",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\r\n");
}
