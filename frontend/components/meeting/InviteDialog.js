"use client";

import { useState } from "react";
import { Check, Copy, Link as LinkIcon } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  buildInvitationText,
  buildInviteUrl,
  formatMeetingCode,
} from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

export function InviteDialog({ isOpen, onClose, meeting, dark = false }) {
  const { showToast } = useToast();
  const [copiedType, setCopiedType] = useState("");

  if (!meeting) return null;

  const inviteUrl = buildInviteUrl(meeting.meeting_code);
  const fullText = buildInvitationText(meeting);

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(label);
      showToast(`${label} copied to clipboard`, { type: "success" });
      setTimeout(() => setCopiedType(""), 2000);
    } catch {
      showToast("Unable to copy to clipboard", { type: "error" });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Invite people to join meeting"
      maxWidth="max-w-[480px]"
      dark={dark}
    >
      <div className="space-y-4">
        <div
          className={`rounded-[10px] border p-3.5 ${
            dark
              ? "border-[#35373a] bg-[#28292b]"
              : "border-[var(--border-default)] bg-[var(--bg-rail)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div
                className={`text-[11px] font-medium uppercase tracking-wide ${
                  dark ? "text-[#939ba4]" : "text-[var(--text-muted)]"
                }`}
              >
                Meeting ID
              </div>
              <div className="mt-0.5 text-[16px] font-bold tracking-wide">
                {formatMeetingCode(meeting.meeting_code)}
              </div>
            </div>
            {meeting.passcode && (
              <div className="text-right">
                <div
                  className={`text-[11px] font-medium uppercase tracking-wide ${
                    dark ? "text-[#939ba4]" : "text-[var(--text-muted)]"
                  }`}
                >
                  Passcode
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold">
                  {meeting.passcode}
                </div>
              </div>
            )}
          </div>
        </div>

        <div>
          <label
            className={`block text-[12px] font-medium ${
              dark ? "text-[#939ba4]" : "text-[var(--text-muted)]"
            }`}
          >
            Shareable Invitation Link
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <div
              className={`flex h-[38px] flex-1 items-center gap-2 overflow-hidden rounded-[8px] border px-3 text-[13px] ${
                dark
                  ? "border-[#35373a] bg-[#121619] text-[#e5e7eb]"
                  : "border-[var(--border-input)] bg-white text-[var(--text-body)]"
              }`}
            >
              <LinkIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zoom-blue-primary)]" />
              <span className="truncate">{inviteUrl}</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(inviteUrl, "Invite link")}
              className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--zoom-blue-hover)]"
            >
              {copiedType === "Invite link" ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span
              className={`text-[12px] font-medium ${
                dark ? "text-[#939ba4]" : "text-[var(--text-muted)]"
              }`}
            >
              Full Invitation Preview
            </span>
          </div>
          <pre
            className={`mt-1.5 max-h-[140px] overflow-y-auto whitespace-pre-wrap rounded-[8px] border p-3 font-sans text-[12px] leading-relaxed ${
              dark
                ? "border-[#35373a] bg-[#121619] text-[#cbd5e1]"
                : "border-[var(--border-default)] bg-[var(--bg-surface-hover)] text-[var(--text-body)]"
            }`}
          >
            {fullText}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className={`h-[36px] rounded-[8px] px-4 text-[13px] font-medium ${
              dark
                ? "bg-[#28292b] text-white hover:bg-[#323335]"
                : "bg-[var(--bg-surface-subtle)] text-[var(--text-body)] hover:bg-[#e1e4e8]"
            }`}
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => handleCopy(fullText, "Full invitation")}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>
              {copiedType === "Full invitation" ? "Copied!" : "Copy Invitation"}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
