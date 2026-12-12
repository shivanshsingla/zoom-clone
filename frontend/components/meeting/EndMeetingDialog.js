"use client";

import { Modal } from "@/components/ui/Modal";

export function EndMeetingDialog({
  isOpen,
  onClose,
  isHost,
  submitting = false,
  onEndForAll,
  onLeaveMeeting,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isHost ? "End or Leave Meeting?" : "Leave Meeting?"}
      maxWidth="max-w-[340px]"
      dark
    >
      <p className="text-[13px] text-[#939ba4]">
        {isHost
          ? "Ending the meeting will close the room for all participants and move it to Recent Meetings."
          : "You can rejoin anytime while the host keeps the meeting active."}
      </p>

      <div className="mt-5 flex flex-col gap-2.5">
        {isHost && (
          <button
            type="button"
            disabled={submitting}
            onClick={onEndForAll}
            className="h-[38px] w-full rounded-[8px] bg-[var(--danger-end-red)] text-[13px] font-semibold text-white transition-colors hover:bg-[var(--danger-end-hover)] disabled:opacity-60"
          >
            {submitting ? "Ending..." : "End Meeting for All"}
          </button>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={onLeaveMeeting}
          className={`h-[38px] w-full rounded-[8px] text-[13px] font-semibold transition-colors disabled:opacity-60 ${
            isHost
              ? "bg-[#28292b] text-white hover:bg-[#323335]"
              : "bg-[var(--danger-end-red)] text-white hover:bg-[var(--danger-end-hover)]"
          }`}
        >
          {submitting ? "Leaving..." : "Leave Meeting"}
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="h-[36px] w-full rounded-[8px] text-[13px] font-medium text-[#cbd5e1] hover:bg-white/10"
        >
          Cancel
        </button>
      </div>
    </Modal>
  );
}
