"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { formatMeetingCode } from "@/lib/meetingUtils";

export function PreJoinForm({
  meeting,
  initialName,
  submitting = false,
  serverError = "",
  onJoin,
}) {
  const [displayName, setDisplayName] = useState(initialName || "");
  const [rememberName, setRememberName] = useState(true);
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError("Please enter your name before joining.");
      return;
    }
    onJoin({ displayName: trimmed, rememberName });
  };

  const activeError = error || serverError;

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-[360px]">
      <h1 className="text-center text-[22px] font-bold text-[var(--text-primary)]">
        Enter Meeting Info
      </h1>

      {meeting && (
        <p className="mt-1.5 text-center text-[12px] text-[var(--text-muted)]">
          {meeting.title} • ID: {formatMeetingCode(meeting.meeting_code)}
        </p>
      )}

      <div className="mt-6">
        <label
          htmlFor="prejoin-display-name"
          className="block text-[13px] font-medium text-[var(--text-body)]"
        >
          Your Name
        </label>
        <input
          id="prejoin-display-name"
          type="text"
          value={displayName}
          disabled={submitting}
          onChange={(e) => {
            setError("");
            setDisplayName(e.target.value);
          }}
          placeholder="Your Name"
          className={`mt-1.5 h-[42px] w-full rounded-[8px] border px-3 text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-subtle)] ${
            activeError
              ? "border-[#d9383a]"
              : "border-[var(--border-input)] focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
          }`}
        />
        {activeError && (
          <div className="mt-1.5 flex items-start gap-1.5 text-[12px] text-[#d9383a]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{activeError}</span>
          </div>
        )}
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2 text-[13px] text-[var(--text-body)]">
        <input
          type="checkbox"
          checked={rememberName}
          disabled={submitting}
          onChange={(e) => setRememberName(e.target.checked)}
          className="h-4 w-4 rounded border-[var(--border-input)] accent-[var(--zoom-blue-prejoin)]"
        />
        <span>Remember my name for future meetings</span>
      </label>

      <button
        type="submit"
        disabled={!displayName.trim() || submitting}
        className={`mt-6 h-[42px] w-full rounded-[8px] text-[14px] font-semibold transition-colors ${
          !displayName.trim() || submitting
            ? "cursor-not-allowed bg-[var(--bg-surface-subtle)] text-[#a3aab2]"
            : "bg-[var(--zoom-blue-prejoin)] text-white hover:bg-[var(--zoom-blue-hover)]"
        }`}
      >
        {submitting ? "Joining..." : "Join"}
      </button>

      <p className="mt-4 text-[12px] leading-relaxed text-[var(--text-muted)]">
        By clicking &quot;Join&quot;, you register your participant session with the server. Camera or microphone access is optional.
      </p>
    </form>
  );
}
