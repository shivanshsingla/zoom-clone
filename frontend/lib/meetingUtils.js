/**
 * Utility helpers for formatting Meeting IDs, invitation links, and dates.
 */

export function generateMeetingCode() {
  const digits = [];
  for (let i = 0; i < 10; i++) {
    const min = i === 0 ? 1 : 0;
    digits.push(Math.floor(min + Math.random() * (10 - min)));
  }
  return digits.join("");
}

export function formatMeetingCode(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  if (digits.length <= 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7, 11)}`;
}

export function formatMeetingInputOnType(raw) {
  const trimmed = String(raw || "");
  if (trimmed.includes("://") || trimmed.includes("/join") || /[a-zA-Z]/.test(trimmed)) {
    return trimmed;
  }
  const digits = trimmed.replace(/\D/g, "").slice(0, 11);
  return formatMeetingCode(digits);
}

/**
 * Normalizes a typed Meeting ID or pasted invitation URL into a clean meeting code.
 */
export function extractMeetingCode(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";

  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      const url = new URL(raw);
      const parts = url.pathname.split("/").filter(Boolean);
      const joinIdx = parts.findIndex((p) => p === "join" || p === "j" || p === "meeting");
      if (joinIdx !== -1 && parts[joinIdx + 1]) {
        return parts[joinIdx + 1].replace(/\D/g, "");
      }
      if (parts.length > 0) {
        return parts[parts.length - 1].replace(/\D/g, "");
      }
    }
  } catch {
    // Fall back to string parsing
  }

  const matchPath = raw.match(/\/(?:join|j|meeting)\/([0-9\-\s]+)/i);
  if (matchPath && matchPath[1]) {
    return matchPath[1].replace(/\D/g, "");
  }

  return raw.replace(/[\s\-]/g, "");
}

export function buildInviteUrl(meetingCode) {
  const cleanCode = String(meetingCode || "").replace(/\D/g, "");
  if (typeof window !== "undefined") {
    return `${window.location.origin}/join/${cleanCode}`;
  }
  return `/join/${cleanCode}`;
}

export function buildInvitationText(meeting) {
  const url = buildInviteUrl(meeting.meeting_code);
  const formattedId = formatMeetingCode(meeting.meeting_code);
  const lines = [
    `${meeting.host_name || "Alex Morgan"} is inviting you to a scheduled Zoom meeting.`,
    "",
    `Topic: ${meeting.title}`,
  ];
  if (meeting.scheduled_start) {
    lines.push(`Time: ${formatDateTimeShort(meeting.scheduled_start)} (${meeting.timezone || "Local Time"})`);
  }
  lines.push("");
  lines.push(`Join Zoom Meeting`);
  lines.push(url);
  lines.push("");
  lines.push(`Meeting ID: ${formattedId}`);
  if (meeting.passcode) {
    lines.push(`Passcode: ${meeting.passcode}`);
  }
  return lines.join("\n");
}

export function formatTimeClock(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatFullDate(date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function formatShortAgendaDate(date) {
  const today = new Date();
  const isToday =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  const short = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return isToday ? `Today, ${short}` : date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function formatDateTimeShort(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatTimeRange(iso, durationMinutes = 40) {
  if (!iso) return "";
  const start = new Date(iso);
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  const opts = { hour: "numeric", minute: "2-digit", hour12: true };
  return `${start.toLocaleTimeString("en-US", opts)} – ${end.toLocaleTimeString("en-US", opts)}`;
}

export function isSameLocalDay(iso, targetDate) {
  if (!iso) return false;
  const d = new Date(iso);
  return (
    d.getFullYear() === targetDate.getFullYear() &&
    d.getMonth() === targetDate.getMonth() &&
    d.getDate() === targetDate.getDate()
  );
}

export function getInitials(name) {
  const parts = String(name || "User")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
