import { describe, expect, it } from "vitest";
import {
  buildAttendanceCsv,
  computeAttendanceStats,
  filterAttendanceRecords,
  formatDetectionActionLabel,
  upsertAttendanceRecord,
} from "@/lib/attendance-utils";
import { resolvePhotoUrl } from "@/lib/config";
import { formatIstParts } from "@/lib/ist";
import { AttendanceRecord } from "@/lib/types";

const SAMPLE_RECORDS: AttendanceRecord[] = [
  {
    id: 101,
    user_id: "Emp_01",
    name: "O'Connor, Rahul",
    camera_id: "OFFICE_RTSP_LOGIN",
    login_time: "2026-12-07 09:30:15",
    logout_time: "-",
    duration: "-",
    status: "IN OFFICE",
    similarity_score: "0.9412",
  },
  {
    id: 102,
    user_id: "Emp_02",
    name: "Priya Sharma",
    camera_id: "OFFICE_RTSP",
    login_time: "2026-12-07 09:00:00",
    logout_time: "2026-12-07 18:15:30",
    duration: "09:15:30",
    status: "CHECKED OUT",
    similarity_score: "0.9280",
  },
  {
    id: 103,
    user_id: "UNKNOWN",
    name: "Unknown Visitor",
    camera_id: "OFFICE_RTSP_LOGIN",
    login_time: "2026-12-07 14:05:00",
    logout_time: "-",
    duration: "-",
    status: "UNAUTHORIZED",
    similarity_score: "0.4100",
  },
];

describe("IST timestamp formatting", () => {
  it("converts 24h IST timestamp to readable 12h time and date", () => {
    const parts = formatIstParts("2026-12-07 14:05:09");
    expect(parts.dateText).toBe("07 Dec 2026");
    expect(parts.timeText).toBe("02:05:09 PM");
    expect(parts.fullText).toBe("07 Dec 2026, 02:05:09 PM IST");
  });

  it("handles empty or placeholder timestamps safely", () => {
    expect(formatIstParts("-").timeText).toBe("-");
    expect(formatIstParts(null).fullText).toBe("-");
  });
});

describe("attendance stats and filtering", () => {
  it("computes accurate KPI counters", () => {
    expect(computeAttendanceStats(SAMPLE_RECORDS)).toEqual({
      total: 3,
      inOffice: 1,
      checkedOut: 1,
      unauthorized: 1,
    });
  });

  it("filters by status and handles apostrophes in employee names safely", () => {
    expect(filterAttendanceRecords(SAMPLE_RECORDS, "IN_OFFICE", "")).toHaveLength(1);
    expect(filterAttendanceRecords(SAMPLE_RECORDS, "UNAUTHORIZED", "")).toHaveLength(1);
    const byQuoteName = filterAttendanceRecords(SAMPLE_RECORDS, "ALL", "O'Connor");
    expect(byQuoteName).toHaveLength(1);
    expect(byQuoteName[0].id).toBe(101);
  });

  it("upserts existing Option A daily records in-place and prepends new rows", () => {
    const updated = upsertAttendanceRecord(SAMPLE_RECORDS, {
      ...SAMPLE_RECORDS[0],
      status: "CHECKED OUT",
      logout_time: "2026-12-07 18:00:00",
      duration: "08:29:45",
    });
    expect(updated).toHaveLength(3);
    expect(updated[0].status).toBe("CHECKED OUT");

    const inserted = upsertAttendanceRecord(SAMPLE_RECORDS, {
      id: 104,
      user_id: "Emp_03",
      name: "New Arrival",
      camera_id: "OFFICE_RTSP_LOGIN",
      status: "IN OFFICE",
    });
    expect(inserted).toHaveLength(4);
    expect(inserted[0].id).toBe(104);
  });
});

describe("action labels, photo URLs, and CSV export", () => {
  it("maps known backend detection and liveness statuses cleanly", () => {
    expect(formatDetectionActionLabel("no_active_login_found")).toEqual({
      text: "NO ACTIVE LOGIN",
      tone: "danger",
    });
    expect(formatDetectionActionLabel("login_recorded").text).toBe("CHECKED IN");
    expect(formatDetectionActionLabel("spoof_detected")).toEqual({
      text: "SPOOF BLOCKED",
      tone: "danger",
    });
    expect(formatDetectionActionLabel("liveness_uncertain").text).toBe(
      "LIVENESS UNCERTAIN"
    );
    expect(formatDetectionActionLabel("liveness_model_error").text).toBe(
      "LIVENESS ERROR"
    );
  });

  it("normalizes relative photo paths for same-origin Next.js rewrites", () => {
    expect(resolvePhotoUrl("captures/live_punches/a.jpg")).toBe(
      "/captures/live_punches/a.jpg"
    );
    expect(resolvePhotoUrl("https://example.com/a.jpg")).toBe(
      "https://example.com/a.jpg"
    );
  });

  it("builds valid RFC-4180 CSV with comma and quote escaping", () => {
    const csv = buildAttendanceCsv(SAMPLE_RECORDS);
    expect(csv).toContain("Log ID,User ID,Name,Camera Gate");
    expect(csv).toContain('"O\'Connor, Rahul"');
  });
});
