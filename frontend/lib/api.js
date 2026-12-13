/**
 * Centralized Fetch API abstraction for Zoom Clone (Phase 4).
 *
 * Backend (FastAPI + SQLite) is the single source of truth for users, meetings,
 * and participants. Only non-authoritative UI preferences (like default mic/cam
 * toggle or calendar info banner dismissal) remain in browser storage.
 */

import {
  clearHostToken,
  clearParticipantSession,
  getHostToken,
  getParticipantSession,
  saveHostToken,
} from "./credentials";
import { buildInviteUrl } from "./meetingUtils";

const STORAGE_KEY_PREFS = "zoom_clone_ui_prefs_v1";
const STORAGE_KEY_BANNER = "zoom_clone_calendar_banner_dismissed_v1";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export const WS_BASE_URL = (
  process.env.NEXT_PUBLIC_WS_BASE_URL ||
  API_BASE_URL.replace(/^http(s?):\/\//i, "ws$1://")
).replace(/\/+$/, "");

const DEFAULT_PREFS = {
  name: "Alex Morgan",
  email: "alex.morgan@example.com",
  default_audio_on: true,
  default_video_on: true,
};

export class ApiError extends Error {
  constructor(message, { status = 0, code = "network_error", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function extractErrorMessage(data, fallbackStatus) {
  if (!data || typeof data !== "object") {
    return fallbackStatus >= 500
      ? "The server encountered an unexpected error. Please try again."
      : "Request failed. Please check your input and try again.";
  }

  if (data.error?.message && typeof data.error.message === "string") {
    return data.error.message.replace(/^Value error,\s*/i, "");
  }

  if (typeof data.detail === "string") {
    return data.detail;
  }

  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    if (first?.msg) {
      return String(first.msg).replace(/^Value error,\s*/i, "");
    }
  }

  return "Request failed. Please try again.";
}

export async function apiRequest(
  path,
  { method = "GET", body = undefined, headers = {}, timeoutMs = 45000, signal, keepalive = false } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const reqHeaders = { ...headers };
    if (body !== undefined && !reqHeaders["Content-Type"]) {
      reqHeaders["Content-Type"] = "application/json";
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      keepalive,
    });

    let data = null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await res.json().catch(() => null);
    }

    if (!res.ok) {
      throw new ApiError(extractErrorMessage(data, res.status), {
        status: res.status,
        code: data?.error?.code || "http_error",
        details: data?.error?.details || data?.detail || null,
      });
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.name === "AbortError") {
      throw new ApiError(
        "Request timed out. Verify that the backend server is reachable.",
        { status: 0, code: "timeout" }
      );
    }
    throw new ApiError(
      "Unable to reach the meeting server. Please ensure the backend is running.",
      { status: 0, code: "network_error" }
    );
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * Maps FastAPI meeting schema to the frontend shape used by existing UI components.
 */
export function mapBackendMeeting(m) {
  if (!m) return null;
  const hostToken = getHostToken(m.meeting_code);
  const frontendStatus = m.status === "completed" ? "ended" : m.status;
  return {
    id: m.id,
    meeting_code: m.meeting_code,
    formatted_code: m.formatted_code,
    invite_url: buildInviteUrl(m.meeting_code),
    host_id: m.host_id,
    host_name: m.host_name || "Alex Morgan",
    title: m.title,
    description: m.description || "",
    meeting_type: m.meeting_type,
    is_instant: m.meeting_type === "instant",
    scheduled_at: m.scheduled_at,
    scheduled_start: m.scheduled_at || m.created_at,
    duration_minutes: m.duration_minutes,
    timezone: m.timezone || "UTC",
    status: frontendStatus,
    backend_status: m.status,
    host_video_on: Boolean(m.host_video_enabled),
    participant_video_on: Boolean(m.participant_video_enabled),
    waiting_room_enabled: Boolean(m.waiting_room_enabled),
    is_locked: Boolean(m.is_locked),
    allow_participant_unmute: m.allow_participant_unmute !== false,
    allow_participant_video: m.allow_participant_video !== false,
    allow_participant_chat: m.allow_participant_chat !== false,
    allow_participant_rename: m.allow_participant_rename !== false,
    allow_participant_share: m.allow_participant_share !== false,
    participant_count: m.participant_count ?? 0,
    created_at: m.created_at,
    started_at: m.started_at,
    ended_at: m.ended_at,
    has_host_control: Boolean(hostToken),
  };
}

export function getStoredUser() {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function updateStoredUser(partial) {
  const next = { ...getStoredUser(), ...partial };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(next));
  }
  return next;
}

export async function fetchCurrentUser() {
  const remote = await apiRequest("/api/users/me");
  const current = getStoredUser();
  return updateStoredUser({
    id: remote.id,
    name: current.name || remote.name,
    email: remote.email,
    avatar_url: remote.avatar_url,
  });
}

export function getCalendarBannerDismissed() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY_BANNER) === "1";
}

export function setCalendarBannerDismissed(val) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY_BANNER, val ? "1" : "0");
}

export async function getMeetings({ status = "all", signal } = {}) {
  if (status === "upcoming") {
    const res = await apiRequest("/api/meetings/upcoming", { signal });
    return (res.items || []).map(mapBackendMeeting);
  }
  if (status === "recent") {
    const res = await apiRequest("/api/meetings/recent", { signal });
    return (res.items || []).map(mapBackendMeeting);
  }

  const [up, rec] = await Promise.all([
    apiRequest("/api/meetings/upcoming", { signal }),
    apiRequest("/api/meetings/recent", { signal }),
  ]);
  return [
    ...(up.items || []).map(mapBackendMeeting),
    ...(rec.items || []).map(mapBackendMeeting),
  ];
}

export async function getMeetingByCode(code) {
  const clean = String(code || "").replace(/\D/g, "");
  if (!clean) {
    throw new ApiError("Invalid Meeting ID.", { status: 400, code: "bad_request" });
  }
  const res = await apiRequest(`/api/meetings/${clean}`);
  return mapBackendMeeting(res);
}

export async function validateMeetingCode(code) {
  const clean = String(code || "").replace(/\D/g, "");
  if (!clean || clean.length < 9 || clean.length > 11) {
    return {
      valid: false,
      reason: "invalid_format",
      message:
        "Invalid Meeting ID. Please enter a 9 to 11 digit Meeting ID or valid invitation link.",
    };
  }

  try {
    const meeting = await getMeetingByCode(clean);
    if (meeting.backend_status === "completed") {
      return {
        valid: false,
        reason: "ended",
        message: "This meeting has already ended.",
        meeting,
      };
    }
    if (meeting.backend_status === "cancelled") {
      return {
        valid: false,
        reason: "cancelled",
        message: "This meeting has been cancelled.",
        meeting,
      };
    }
    if (meeting.backend_status === "scheduled" && !meeting.has_host_control) {
      return {
        valid: false,
        reason: "not_started",
        message: "This meeting has not started yet. Ask the host to start it first.",
        meeting,
      };
    }
    if (meeting.is_locked && !meeting.has_host_control) {
      return {
        valid: false,
        reason: "locked",
        message: "This meeting has been locked by the host.",
        meeting,
      };
    }
    return { valid: true, meeting };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return {
        valid: false,
        reason: "not_found",
        message: "This meeting ID is not valid. Please check and try again.",
      };
    }
    if (err instanceof ApiError && err.status === 400) {
      return {
        valid: false,
        reason: "invalid_format",
        message: err.message,
      };
    }
    return {
      valid: false,
      reason: "network_error",
      message: err?.message || "Unable to verify meeting with the server.",
    };
  }
}

export async function createInstantMeeting({ title, startWithVideo = true } = {}) {
  const user = getStoredUser();
  const data = await apiRequest("/api/meetings/instant", {
    method: "POST",
    body: {
      title: title || `${user.name}'s Zoom Meeting`,
      host_video_enabled: Boolean(startWithVideo),
      participant_video_enabled: true,
    },
  });
  saveHostToken(data.meeting_code, data.host_token);
  return mapBackendMeeting(data);
}

export async function createScheduledMeeting(payload) {
  const data = await apiRequest("/api/meetings/schedule", {
    method: "POST",
    body: {
      title: payload.title,
      description: payload.description || "",
      scheduled_at: payload.scheduled_at || payload.scheduled_start,
      duration_minutes: Number(payload.duration_minutes) || 40,
      timezone: payload.timezone || "UTC",
      host_video_enabled: Boolean(payload.host_video_on ?? payload.host_video_enabled),
      participant_video_enabled: Boolean(
        payload.participant_video_on ?? payload.participant_video_enabled
      ),
    },
  });
  saveHostToken(data.meeting_code, data.host_token);
  return mapBackendMeeting(data);
}

export async function updateScheduledMeeting(code, payload) {
  const hostToken = getHostToken(code);
  if (!hostToken) {
    throw new ApiError("Host authorization is required to update this meeting.", {
      status: 403,
      code: "forbidden",
    });
  }
  const data = await apiRequest(`/api/meetings/${code}`, {
    method: "PUT",
    headers: { "X-Host-Token": hostToken },
    body: payload,
  });
  return mapBackendMeeting(data);
}

export async function startMeetingByCode(code) {
  const hostToken = getHostToken(code);
  if (!hostToken) {
    throw new ApiError("Host authorization is required to start this meeting.", {
      status: 403,
      code: "forbidden",
    });
  }
  const data = await apiRequest(`/api/meetings/${code}/start`, {
    method: "POST",
    headers: { "X-Host-Token": hostToken },
  });
  return mapBackendMeeting(data);
}

export async function deleteMeetingByCode(code) {
  const hostToken = getHostToken(code);
  if (!hostToken) {
    throw new ApiError("Host authorization is required to delete this meeting.", {
      status: 403,
      code: "forbidden",
    });
  }
  const res = await apiRequest(`/api/meetings/${code}`, {
    method: "DELETE",
    headers: { "X-Host-Token": hostToken },
  });
  clearHostToken(code);
  return res;
}

export async function joinMeetingByCode(code, { displayName }) {
  const hostToken = getHostToken(code);
  const headers = {};
  if (hostToken) {
    headers["X-Host-Token"] = hostToken;
  }
  return apiRequest(`/api/meetings/${code}/join`, {
    method: "POST",
    headers,
    body: { display_name: displayName },
  });
}

export async function getIceServers(code, { signal } = {}) {
  const session = getParticipantSession(code);
  const hostToken = getHostToken(code);
  const headers = {};
  if (session?.session_token) {
    headers["X-Session-Token"] = session.session_token;
  }
  if (hostToken) {
    headers["X-Host-Token"] = hostToken;
  }
  return apiRequest(`/api/meetings/${code}/ice-servers`, { headers, signal });
}

export async function getMeetingParticipants(code, { signal } = {}) {
  const session = getParticipantSession(code);
  const hostToken = getHostToken(code);
  const headers = {};
  if (session?.session_token) {
    headers["X-Session-Token"] = session.session_token;
  }
  if (hostToken) {
    headers["X-Host-Token"] = hostToken;
  }
  return apiRequest(`/api/meetings/${code}/participants`, { headers, signal });
}

export async function leaveMeetingByCode(code, { keepalive = false } = {}) {
  const session = getParticipantSession(code);
  if (!session?.session_token) return null;

  try {
    return await apiRequest(`/api/meetings/${code}/leave`, {
      method: "POST",
      headers: { "X-Session-Token": session.session_token },
      keepalive,
    });
  } finally {
    if (!keepalive) {
      clearParticipantSession(code);
    }
  }
}

export async function endMeetingByCode(code) {
  const hostToken = getHostToken(code);
  if (!hostToken) {
    throw new ApiError("Only the host can end this meeting for everyone.", {
      status: 403,
      code: "forbidden",
    });
  }
  const data = await apiRequest(`/api/meetings/${code}/end`, {
    method: "POST",
    headers: { "X-Host-Token": hostToken },
  });
  clearParticipantSession(code);
  clearHostToken(code);
  return mapBackendMeeting(data);
}

export async function updateMeetingPermissionsByCode(code, permissions) {
  const hostToken = getHostToken(code);
  if (!hostToken) {
    throw new ApiError("Only the host can modify meeting controls.", {
      status: 403,
      code: "forbidden",
    });
  }
  const data = await apiRequest(`/api/meetings/${code}/permissions`, {
    method: "PATCH",
    headers: { "X-Host-Token": hostToken },
    body: permissions,
  });
  return mapBackendMeeting(data);
}

/* ---------------- Workplace Chat API Helpers ---------------- */

export async function fetchChatConversations({ signal } = {}) {
  return apiRequest("/api/chat/conversations", { signal });
}

export async function createChatConversation({ title, isStarred = false }) {
  return apiRequest("/api/chat/conversations", {
    method: "POST",
    body: { title, is_starred: isStarred },
  });
}

export async function fetchChatMessages(conversationId, { query = "", signal } = {}) {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  return apiRequest(`/api/chat/conversations/${conversationId}/messages${qs}`, {
    signal,
  });
}

export async function sendChatMessage(conversationId, { content }) {
  return apiRequest(`/api/chat/conversations/${conversationId}/messages`, {
    method: "POST",
    body: { content },
  });
}

export async function updateChatMessage(messageId, { content, isStarred } = {}) {
  const body = {};
  if (content !== undefined) body.content = content;
  if (isStarred !== undefined) body.is_starred = isStarred;
  return apiRequest(`/api/chat/messages/${messageId}`, {
    method: "PATCH",
    body,
  });
}

export async function deleteChatMessage(messageId) {
  return apiRequest(`/api/chat/messages/${messageId}`, {
    method: "DELETE",
  });
}
