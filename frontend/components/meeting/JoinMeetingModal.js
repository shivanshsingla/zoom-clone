"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { validateMeetingCode } from "@/lib/api";
import { extractMeetingCode, formatMeetingInputOnType } from "@/lib/meetingUtils";

export function JoinMeetingModal({ isOpen, onClose }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    setInput("");
    setError("");
    setSubmitting(false);
    onClose();
  };

  const trimmed = input.trim();
  const isDisabled = !trimmed || submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!trimmed) return;
    setSubmitting(true);
    setError("");

    const code = extractMeetingCode(trimmed);
    const result = await validateMeetingCode(code);

    if (!result.valid) {
      setError(result.message);
      setSubmitting(false);
      return;
    }

    onClose();
    router.push(`/meeting/${result.meeting.meeting_code}/prejoin`);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Join Meeting"
      maxWidth="max-w-[448px]"
      showClose={false}
    >
      <form onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="join-meeting-input"
            className="block text-[13px] font-medium text-[var(--text-body)]"
          >
            Meeting ID or Personal Link Name
          </label>
          <input
            id="join-meeting-input"
            type="text"
            autoFocus
            value={input}
            onChange={(e) => {
              setError("");
              setInput(formatMeetingInputOnType(e.target.value));
            }}
            placeholder=""
            className={`mt-2 h-[42px] w-full rounded-[8px] border px-3 text-[14px] text-[var(--text-primary)] outline-none transition-colors ${
              error
                ? "border-[#d9383a] focus:ring-2 focus:ring-[#d9383a]/20"
                : "border-[var(--border-input)] focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
            }`}
          />

          {error && (
            <div className="mt-2 flex items-start gap-1.5 text-[12px] text-[#d9383a]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            Enter a 10-digit Meeting ID or paste a full invitation URL.
          </p>
        </div>

        <div className="mt-7 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="h-[36px] rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-4 text-[13px] font-semibold text-[var(--zoom-blue-primary)] transition-colors hover:bg-[#dceafb]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isDisabled}
            className={`h-[36px] rounded-[8px] px-5 text-[13px] font-semibold transition-colors ${
              isDisabled
                ? "cursor-not-allowed bg-[var(--bg-surface-subtle)] text-[#a3aab2]"
                : "bg-[var(--zoom-blue-primary)] text-white hover:bg-[var(--zoom-blue-hover)]"
            }`}
          >
            {submitting ? "Checking..." : "Join"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
