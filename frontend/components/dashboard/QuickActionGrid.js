"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, Video } from "lucide-react";
import {
  JoinTileIcon,
  NewMeetingTileIcon,
  ScheduleTileIcon,
} from "@/components/ui/ZoomLogo";

export function QuickActionGrid({
  onNewMeeting,
  onOpenJoin,
  onOpenSchedule,
  creatingInstant = false,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [startWithVideo, setStartWithVideo] = useState(true);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const todayDay = String(new Date().getDate());

  return (
    <div className="mt-6 flex items-start justify-center gap-8 sm:gap-10">
      {/* Orange New Meeting Tile + Dropdown Caret */}
      <div className="relative flex flex-col items-center" ref={menuRef}>
        <button
          type="button"
          disabled={creatingInstant}
          onClick={() => onNewMeeting({ startWithVideo })}
          className="flex h-[56px] w-[56px] items-center justify-center rounded-[16px] bg-[var(--zoom-orange-meeting)] text-white shadow-sm transition-all hover:bg-[var(--zoom-orange-hover)] active:scale-[0.97] disabled:cursor-wait disabled:opacity-70"
          aria-label="Start a new meeting"
        >
          <NewMeetingTileIcon />
        </button>

        <button
          type="button"
          disabled={creatingInstant}
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          className="mt-2 flex items-center gap-0.5 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-60"
        >
          <span>{creatingInstant ? "Starting..." : "New meeting"}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {menuOpen && (
          <div className="absolute left-1/2 top-[64px] z-30 w-[244px] -translate-x-1/2 rounded-[12px] border border-[var(--border-default)] bg-white p-2 shadow-[var(--shadow-modal)]">
            <button
              type="button"
              disabled={creatingInstant}
              onClick={() => {
                setMenuOpen(false);
                onNewMeeting({ startWithVideo });
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[var(--bg-info-banner)] disabled:opacity-60"
            >
              <Video className="h-4 w-4" />
              <span>Start instant meeting</span>
            </button>

            <div className="my-1.5 h-[1px] bg-[var(--border-default)]" />

            <button
              type="button"
              onClick={() => setStartWithVideo((v) => !v)}
              className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13px] text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
            >
              <span>Start with video</span>
              <span
                className={`flex h-4 w-4 items-center justify-center rounded border ${
                  startWithVideo
                    ? "border-[var(--zoom-blue-primary)] bg-[var(--zoom-blue-primary)] text-white"
                    : "border-[var(--border-input)] bg-white"
                }`}
              >
                {startWithVideo && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
            </button>

            <div
              className="flex w-full cursor-not-allowed items-center justify-between rounded-[8px] px-3 py-2 text-left text-[12px] text-[var(--text-subtle)]"
              title="Server generates a unique 10-digit Meeting ID per meeting"
            >
              <div>
                <div>Use Personal Meeting ID</div>
                <div className="text-[11px]">Disabled (unique ID per meeting)</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Blue Join Tile */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onOpenJoin}
          className="flex h-[56px] w-[56px] items-center justify-center rounded-[16px] bg-[var(--zoom-blue-primary)] text-white shadow-sm transition-all hover:bg-[var(--zoom-blue-hover)] active:scale-[0.97]"
          aria-label="Join a meeting"
        >
          <JoinTileIcon />
        </button>
        <span className="mt-2 text-[12px] font-medium text-[var(--text-muted)]">Join</span>
      </div>

      {/* Blue Schedule Tile */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onOpenSchedule}
          className="flex h-[56px] w-[56px] items-center justify-center rounded-[16px] bg-[var(--zoom-blue-primary)] text-white shadow-sm transition-all hover:bg-[var(--zoom-blue-hover)] active:scale-[0.97]"
          aria-label="Schedule a meeting"
        >
          <ScheduleTileIcon day={todayDay} />
        </button>
        <span className="mt-2 text-[12px] font-medium text-[var(--text-muted)]">Schedule</span>
      </div>
    </div>
  );
}
