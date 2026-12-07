export interface IstFormattedParts {
  dateText: string;
  timeText: string;
  fullText: string;
  raw: string;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatIstParts(rawTimestamp?: string | null): IstFormattedParts {
  const raw = String(rawTimestamp ?? "").trim();
  if (!raw || raw === "-") {
    return { dateText: "", timeText: "-", fullText: "-", raw: "-" };
  }

  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/
  );
  if (!match) {
    return { dateText: "", timeText: raw, fullText: raw, raw };
  }

  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour24 = Number(match[4]);
  const minute = match[5];
  const second = match[6];

  const dateText = `${String(day).padStart(2, "0")} ${MONTHS[monthIdx] || ""} ${year}`;
  const ampm = hour24 >= 12 ? "PM" : "AM";
  const hour12 = String(hour24 % 12 || 12).padStart(2, "0");
  const timeText = `${hour12}:${minute}:${second} ${ampm}`;

  return {
    dateText,
    timeText,
    fullText: `${dateText}, ${timeText} IST`,
    raw,
  };
}

export function getLiveIstClockLabel(now: Date = new Date()): string {
  try {
    const dateStr = now.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timeStr = now.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour12: true,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    return `${dateStr} · ${timeStr.toUpperCase()} IST`;
  } catch {
    return now.toLocaleString();
  }
}
