"use client";

import {
  Captions,
  MonitorUp,
  Presentation,
  Settings,
  ShieldAlert,
  VideoOff,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

export function MoreMenuPopover({
  stopIncomingVideo = false,
  isSharing = false,
  isHost = false,
  canShare = true,
  onToggleStopIncomingVideo,
  onOpenSettings,
  onResetDefaults,
  onToggleShare,
  onToggleHostTools,
  onClose,
}) {
  const { showToast } = useToast();

  const notifyUnavailable = (feature) => {
    showToast(`${feature} is unavailable in this web prototype.`, { type: "info" });
    onClose?.();
  };

  return (
    <div
      role="dialog"
      aria-label="More meeting options"
      className="w-[288px] rounded-[12px] border border-[#2E3033] bg-[#141517] p-2.5 text-[#F5F5F5] shadow-2xl"
    >
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => notifyUnavailable("Live Captions")}
          title="Live Captions are unavailable in this prototype"
          className="flex flex-col items-center gap-1.5 rounded-[8px] px-1 py-2 text-center text-[#999CA1] transition-colors hover:bg-[#232528]"
        >
          <Captions className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span className="text-[10.5px] leading-tight">
            Show Captions
            <span className="block text-[9px] text-[#6E7177]">Unavailable</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => notifyUnavailable("Whiteboards")}
          title="Whiteboards are unavailable in this prototype"
          className="flex flex-col items-center gap-1.5 rounded-[8px] px-1 py-2 text-center text-[#999CA1] transition-colors hover:bg-[#232528]"
        >
          <Presentation className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span className="text-[10.5px] leading-tight">
            Whiteboards
            <span className="block text-[9px] text-[#6E7177]">Unavailable</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSettings?.();
            onClose?.();
          }}
          className="flex flex-col items-center gap-1.5 rounded-[8px] px-1 py-2 text-center text-[#F5F5F5] transition-colors hover:bg-[#232528]"
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span className="text-[10.5px] leading-tight">Settings</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onToggleStopIncomingVideo?.();
            onClose?.();
          }}
          title="Locally pauses incoming participant video rendering"
          className={`flex flex-col items-center gap-1.5 rounded-[8px] px-1 py-2 text-center transition-colors ${
            stopIncomingVideo
              ? "bg-[#0B6FE8]/20 text-[#60A5FA]"
              : "text-[#F5F5F5] hover:bg-[#232528]"
          }`}
        >
          <VideoOff className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span className="text-[10.5px] leading-tight">
            {stopIncomingVideo ? "Resume Incoming Video" : "Stop Incoming Video"}
          </span>
        </button>

        {/* Secondary mobile-only shortcuts so narrow screens never lose controls */}
        <button
          type="button"
          disabled={!isHost && !canShare && !isSharing}
          onClick={() => {
            onToggleShare?.();
            onClose?.();
          }}
          className="flex flex-col items-center gap-1.5 rounded-[8px] px-1.5 py-2.5 text-center text-[#F5F5F5] transition-colors hover:bg-[#232528] disabled:opacity-45 sm:hidden"
        >
          <MonitorUp className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span className="text-[10.5px] leading-tight">
            {isSharing ? "Stop Share" : "Share"}
          </span>
        </button>

        {isHost && (
          <button
            type="button"
            onClick={() => {
              onToggleHostTools?.();
              onClose?.();
            }}
            className="flex flex-col items-center gap-1.5 rounded-[8px] px-1.5 py-2.5 text-center text-[#F5F5F5] transition-colors hover:bg-[#232528] md:hidden"
          >
            <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={1.7} />
            <span className="text-[10.5px] leading-tight">Host tools</span>
          </button>
        )}
      </div>

      <div className="mt-2 flex items-center justify-center gap-2 border-t border-[#2A2C2F] pt-2 text-[11.5px]">
        <span className="text-[#999CA1]">Reset to default</span>
        <button
          type="button"
          onClick={() => {
            onResetDefaults?.();
            onClose?.();
          }}
          className="font-medium text-[#2D8CFF] hover:underline"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
