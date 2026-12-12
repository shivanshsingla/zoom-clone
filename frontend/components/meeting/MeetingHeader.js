"use client";

import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Info,
  LayoutGrid,
  ShieldCheck,
  Sparkles,
  SquareUser,
} from "lucide-react";
import { formatMeetingCode } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

function formatElapsed(sec) {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function MeetingHeader({
  meeting,
  elapsedSeconds,
  layoutMode,
  onToggleLayout,
  onOpenInvite,
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!infoOpen) return;
    const close = (e) => {
      if (infoRef.current && !infoRef.current.contains(e.target)) {
        setInfoOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [infoOpen]);

  return (
    <header className="relative z-20 flex h-[40px] w-full shrink-0 items-center justify-between bg-[#121619] px-3.5 text-white">
      {/* Left: Info + Meeting Title */}
      <div className="relative flex min-w-0 items-center gap-2" ref={infoRef}>
        <button
          type="button"
          onClick={() => setInfoOpen((v) => !v)}
          title="Meeting information"
          aria-label="Meeting information"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#939ba4] hover:bg-white/10 hover:text-white"
        >
          <Info className="h-4 w-4" />
        </button>
        <span className="truncate text-[13px] font-medium text-white">
          {meeting?.title || "Zoom Meeting"}
        </span>

        {infoOpen && (
          <div className="absolute left-0 top-[36px] z-40 w-[300px] rounded-[12px] border border-[#35373a] bg-[#1e1f21] p-4 text-[12px] text-white shadow-[var(--shadow-modal)]">
            <div className="text-[14px] font-semibold">{meeting?.title}</div>
            <div className="mt-2.5 space-y-1.5 text-[#939ba4]">
              <div className="flex justify-between">
                <span>Meeting ID</span>
                <span className="font-mono text-white">
                  {formatMeetingCode(meeting?.meeting_code)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Host</span>
                <span className="text-white">{meeting?.host_name}</span>
              </div>
              {meeting?.passcode && (
                <div className="flex justify-between">
                  <span>Passcode</span>
                  <span className="font-mono text-white">{meeting.passcode}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setInfoOpen(false);
                onOpenInvite();
              }}
              className="mt-3 flex h-[32px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-[#28292b] font-medium text-white hover:bg-[#323335]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Invite Link</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: Security Shield, Elapsed Timer, View Switcher */}
      <div className="flex items-center gap-2">
        <span
          title="Encrypted session indicator"
          className="flex h-6 w-6 items-center justify-center rounded-md text-[#46b358]"
        >
          <ShieldCheck className="h-4 w-4" />
        </span>

        <span className="hidden rounded bg-[#28292b] px-2 py-0.5 font-mono text-[11px] text-[#cbd5e1] sm:inline-block">
          {formatElapsed(elapsedSeconds)}
        </span>

        <button
          type="button"
          onClick={() =>
            showToast("AI Companion placeholder — out of scope for assignment.", {
              type: "info",
            })
          }
          title="AI Companion placeholder"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-[#939ba4] hover:bg-white/10 hover:text-white sm:flex"
        >
          <Sparkles className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleLayout}
          title={layoutMode === "gallery" ? "Switch to Speaker View" : "Switch to Gallery View"}
          className="inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-[#28292b] px-2.5 text-[12px] font-medium text-white hover:bg-[#323335]"
        >
          {layoutMode === "gallery" ? (
            <LayoutGrid className="h-3.5 w-3.5" />
          ) : (
            <SquareUser className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {layoutMode === "gallery" ? "View" : "Speaker"}
          </span>
        </button>
      </div>
    </header>
  );
}
