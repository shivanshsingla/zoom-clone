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
      maxWidth="max-w-[330px]"
      dark
    >
      <p className="text-[12.5px] leading-relaxed text-[#999CA1]">
        {isHost
          ? "Ending the meeting will close the room for all participants and move it to Recent Meetings."
          : "You can rejoin anytime while the host keeps the meeting active."}
      </p>

      <div className="mt-4 flex flex-col gap-2">
        {isHost && (
          <button
            type="button"
            disabled={submitting}
            onClick={onEndForAll}
            className="h-[36px] w-full rounded-[8px] bg-[#E5485D] text-[12.5px] font-semibold text-white transition-colors hover:bg-[#CC394D] disabled:opacity-60"
          >
            {submitting ? "Ending..." : "End Meeting for All"}
          </button>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={onLeaveMeeting}
          className={`h-[36px] w-full rounded-[8px] text-[12.5px] font-semibold transition-colors disabled:opacity-60 ${
            isHost
              ? "bg-[#2C2D30] text-[#F5F5F5] hover:bg-[#383A3E]"
              : "bg-[#E5485D] text-white hover:bg-[#CC394D]"
          }`}
        >
          {submitting ? "Leaving..." : "Leave Meeting"}
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="h-[34px] w-full rounded-[8px] text-[12.5px] font-medium text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
        >
          Cancel
        </button>
      </div>
    </Modal>
  );
}
