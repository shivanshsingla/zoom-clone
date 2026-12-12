"use client";

import { useState } from "react";
import { Info, MonitorUp, Volume2, Zap } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export function ShareScreenDialog({ isOpen, onClose, onConfirmShare }) {
  const [shareAudio, setShareAudio] = useState(true);
  const [optimizeVideo, setOptimizeVideo] = useState(false);

  const handleConfirm = () => {
    onConfirmShare({ shareAudio, optimizeVideo });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Share Screen"
      maxWidth="max-w-[460px]"
      dark
    >
      <div className="space-y-4 text-[13px] text-[#e5e7eb]">
        <div className="flex items-start gap-2.5 rounded-[10px] border border-[#35373a] bg-[#28292b] p-3 text-[12px] text-[#cbd5e1]">
          <MonitorUp className="mt-0.5 h-4 w-4 shrink-0 text-[#4d9cff]" />
          <span>
            Click <strong>Share</strong> to open your browser&apos;s native picker and choose{" "}
            <strong>Entire Screen</strong>, <strong>Window</strong>, or <strong>Browser Tab</strong>.
          </span>
        </div>

        <div className="space-y-2.5 rounded-[10px] border border-[#35373a] bg-[#18191b] p-3.5">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={shareAudio}
              onChange={(e) => setShareAudio(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#4b5563] accent-[#0f71eb]"
            />
            <div>
              <div className="flex items-center gap-1.5 font-medium text-white">
                <Volume2 className="h-3.5 w-3.5 text-[#4d9cff]" />
                <span>Share sound</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#939ba4]">
                Captures tab or system audio when supported by the selected browser and source.
              </p>
            </div>
          </label>

          <div className="border-t border-[#2c2e31]" />

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={optimizeVideo}
              onChange={(e) => setOptimizeVideo(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#4b5563] accent-[#0f71eb]"
            />
            <div>
              <div className="flex items-center gap-1.5 font-medium text-white">
                <Zap className="h-3.5 w-3.5 text-[#f59e0b]" />
                <span>Optimize for video playback</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#939ba4]">
                Targets 30+ FPS smooth motion instead of static text sharpness.
              </p>
            </div>
          </label>
        </div>

        <div className="flex items-start gap-2 rounded-[8px] border border-[#2c2e31] bg-[#121619] px-3 py-2 text-[11px] text-[#939ba4]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#939ba4]" />
          <span>
            Chrome &amp; Edge on macOS/Windows support browser-tab audio; full system audio on macOS depends on OS permissions. Safari &amp; Firefox offer limited audio sharing.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[8px] bg-[#28292b] px-4 text-[13px] font-medium text-[#e5e7eb] transition-colors hover:bg-[#323335]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="h-[36px] rounded-[8px] bg-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--zoom-blue-hover)]"
          >
            Share
          </button>
        </div>
      </div>
    </Modal>
  );
}
