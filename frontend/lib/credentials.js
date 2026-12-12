/**
 * Centralized browser credential management for Phase 4.
 *
 * Security & Scope Notes:
 * - Host tokens are stored in localStorage keyed by meeting_code so hosts retain
 *   control of meetings they created across dashboard refreshes (no login model).
 * - Participant session tokens are stored in sessionStorage keyed by meeting_code
 *   so independent tabs/browser sessions maintain isolated participant identities.
 * - Credentials are NEVER placed in invitation URLs, query parameters, or logs.
 */

const HOST_TOKENS_KEY = "zoom_clone_host_tokens_v1";
const SESSION_PREFIX = "zoom_clone_meeting_session_v1_";

function normalizeCode(meetingCode) {
  return String(meetingCode || "").replace(/\D/g, "");
}

function readHostTokenMap() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(HOST_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHostToken(meetingCode, hostToken) {
  const code = normalizeCode(meetingCode);
  if (typeof window === "undefined" || !code || !hostToken) return;
  try {
    const map = readHostTokenMap();
    map[code] = hostToken;
    window.localStorage.setItem(HOST_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota failures
  }
}

export function getHostToken(meetingCode) {
  const code = normalizeCode(meetingCode);
  if (!code) return null;
  const map = readHostTokenMap();
  return map[code] || null;
}

export function clearHostToken(meetingCode) {
  const code = normalizeCode(meetingCode);
  if (typeof window === "undefined" || !code) return;
  try {
    const map = readHostTokenMap();
    if (code in map) {
      delete map[code];
      window.localStorage.setItem(HOST_TOKENS_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveParticipantSession(meetingCode, sessionData) {
  const code = normalizeCode(meetingCode);
  if (typeof window === "undefined" || !code || !sessionData?.session_token) return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_PREFIX}${code}`,
      JSON.stringify({
        participant_id: sessionData.participant_id,
        display_name: sessionData.display_name,
        role: sessionData.role,
        session_token: sessionData.session_token,
        audioOn: Boolean(sessionData.audioOn),
        videoOn: Boolean(sessionData.videoOn),
      })
    );
  } catch {
    // Ignore storage quota failures
  }
}

export function getParticipantSession(meetingCode) {
  const code = normalizeCode(meetingCode);
  if (typeof window === "undefined" || !code) return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.session_token ? parsed : null;
  } catch {
    return null;
  }
}

export function clearParticipantSession(meetingCode) {
  const code = normalizeCode(meetingCode);
  if (typeof window === "undefined" || !code) return;
  try {
    window.sessionStorage.removeItem(`${SESSION_PREFIX}${code}`);
  } catch {
    // Ignore storage errors
  }
}
