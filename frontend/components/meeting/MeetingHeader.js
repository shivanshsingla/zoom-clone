"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Columns2,
  Copy,
  Info,
  LayoutGrid,
  Lock,
  Maximize2,
  PenLine,
  RotateCcw,
  ShieldCheck,
  VideoOff,
} from "lucide-react";
import { buildInviteUrl, formatMeetingCode } from "@/lib/meetingUtils";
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
  stopIncomingVideo,
  permissions,
  onSetLayoutMode,
  onToggleStopIncomingVideo,
  onResetLayoutDefaults,
  onOpenInvite,
}) {
  const [openMenu, setOpenMenu] = useState(null); // "info" | "security" | "view" | "brand" | null
  const headerRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const inviteUrl = meeting?.meeting_code ? buildInviteUrl(meeting.meeting_code) : "";

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showToast("Invitation link copied to clipboard", { type: "success" });
    } catch {
      onOpenInvite?.();
    }
  };

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
    setOpenMenu(null);
  };

  return (
    <header
      ref={headerRef}
      className="relative z-30 flex h-[38px] w-full shrink-0 items-center justify-between bg-[#080808] px-2.5 text-[#F5F5F5] select-none"
    >
      {/* Left: Info + Dynamic Meeting Title */}
      <div className="relative flex min-w-0 items-center">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === "info" ? null : "info"))}
          aria-expanded={openMenu === "info"}
          title="Meeting information"
          className={`flex min-w-0 items-center gap-1.5 rounded-[6px] px-2 py-[3px] text-left transition-colors ${
            openMenu === "info" ? "bg-[#1E2024]" : "bg-[#141517] hover:bg-[#1C1D20]"
          }`}
        >
          <Info className="h-[15px] w-[15px] shrink-0 text-[#B4B7BC]" strokeWidth={1.9} />
          <span className="truncate text-[12.5px] font-medium tracking-[-0.01em] text-[#F5F5F5]">
            {meeting?.title || "Zoom Meeting"}
          </span>
          {permissions?.is_locked && (
            <Lock
              className="ml-0.5 h-3 w-3 shrink-0 text-[#F59E0B]"
              aria-label="Meeting locked"
            />
          )}
        </button>

        {openMenu === "info" && (
          <div className="absolute left-1 top-[36px] z-50 w-[316px] max-w-[90vw] rounded-[10px] border border-[#2F3134] bg-[#18191B] p-4 text-[12px] text-[#F5F5F5] shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-semibold text-[#F5F5F5]">
                  {meeting?.title || "Zoom Meeting"}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#999CA1]">
                  Elapsed: <span className="font-mono text-[#D4D6DA]">{formatElapsed(elapsedSeconds)}</span>
                </p>
              </div>
              {permissions?.is_locked && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
                  <Lock className="h-2.5 w-2.5" />
                  Locked
                </span>
              )}
            </div>

            <div className="mt-3 space-y-2 border-t border-[#2A2C2F] pt-3 text-[12px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#999CA1]">Meeting ID</span>
                <span className="font-mono text-[#F5F5F5]">
                  {formatMeetingCode(meeting?.meeting_code)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#999CA1]">Host</span>
                <span className="truncate text-[#F5F5F5]">{meeting?.host_name || "Host"}</span>
              </div>
              <div className="space-y-1">
                <span className="block text-[#999CA1]">Invite Link</span>
                <div className="truncate rounded-[6px] border border-[#2E3033] bg-[#101113] px-2.5 py-1.5 text-[11px] text-[#CBD0D6]">
                  {inviteUrl}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex h-[32px] flex-1 items-center justify-center gap-1.5 rounded-[7px] bg-[#0B6FE8] text-[12px] font-semibold text-white transition-colors hover:bg-[#0A62CE]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Invite Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenInvite?.();
                }}
                className="h-[32px] rounded-[7px] bg-[#26282B] px-3 text-[12px] font-medium text-[#F5F5F5] hover:bg-[#323438]"
              >
                Details
              </button>
            </div>

            <p className="mt-3 border-t border-[#2A2C2F] pt-2 text-[10.5px] leading-snug text-[#7D8086]">
              Independent Scaler SDE assignment prototype — not an official Zoom service.
            </p>
          </div>
        )}
      </div>

      {/* Right: Security Shield, Notes, Separator, View Selector, App Badge */}
      <div className="relative flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === "security" ? null : "security"))}
          title="Connection security info"
          aria-label="Connection security info"
          className={`flex h-[26px] w-[26px] items-center justify-center rounded-[6px] transition-colors ${
            openMenu === "security" ? "bg-[#1C1D20]" : "hover:bg-[#191A1D]"
          }`}
        >
          {/* Filled green shield with dark checkmark matching Zoom reference */}
          <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]" aria-hidden="true">
            <path
              d="M10 1.75L3.25 4.4V9.45C3.25 13.75 6.13 17.65 10 18.75C13.87 17.65 16.75 13.75 16.75 9.45V4.4L10 1.75Z"
              fill="#1FC66B"
            />
            <path
              d="M7.2 10.2L9.1 12.1L13.1 8.1"
              fill="none"
              stroke="#080808"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {openMenu === "security" && (
          <div className="absolute right-[92px] top-[34px] z-50 w-[264px] rounded-[10px] border border-[#2F3134] bg-[#18191B] p-3 text-[11.5px] text-[#D1D5DB] shadow-2xl">
            <div className="flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
              <ShieldCheck className="h-4 w-4 text-[#1FC66B]" />
              <span>Session Security</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-[#999CA1]">
              WebSocket signaling is authenticated with your participant session token. Browser WebRTC streams use peer-to-peer DTLS/SRTP encryption.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            showToast(
              "Notes & annotation are unavailable in this web prototype.",
              { type: "info" }
            )
          }
          title="Notes (unavailable in prototype)"
          aria-label="Notes unavailable"
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] text-[#D4D6DA] transition-colors hover:bg-[#191A1D]"
        >
          <PenLine className="h-[14px] w-[14px]" strokeWidth={1.8} />
        </button>

        <span className="mx-1 h-[14px] w-[1px] bg-[#2D2F33]" aria-hidden="true" />

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === "view" ? null : "view"))}
            title="View options"
            aria-label="View options"
            aria-expanded={openMenu === "view"}
            className={`flex h-[26px] w-[28px] items-center justify-center rounded-[6px] text-[#E5E7EB] transition-colors ${
              openMenu === "view" ? "bg-[#1C1D20]" : "hover:bg-[#191A1D]"
            }`}
          >
            {layoutMode === "gallery" ? (
              <LayoutGrid className="h-[14px] w-[14px]" strokeWidth={1.8} />
            ) : (
              <Columns2 className="h-[14px] w-[14px]" strokeWidth={1.8} />
            )}
          </button>

          {openMenu === "view" && (
            <div className="absolute right-0 top-[34px] z-50 w-[205px] rounded-[10px] border border-[#2F3134] bg-[#18191B] p-1.5 text-[12px] text-[#F5F5F5] shadow-2xl">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#999CA1]">View</div>
              <button
                type="button"
                onClick={() => {
                  onSetLayoutMode?.("speaker");
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>Speaker</span>
                {layoutMode === "speaker" && <Check className="h-3.5 w-3.5 text-[#0B6FE8]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetLayoutMode?.("gallery");
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>Gallery</span>
                {layoutMode === "gallery" && <Check className="h-3.5 w-3.5 text-[#0B6FE8]" />}
              </button>
              <div className="my-1 border-t border-[#2A2C2F]" />
              <button
                type="button"
                onClick={() => {
                  onToggleStopIncomingVideo?.();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span className="flex items-center gap-1.5">
                  <VideoOff className="h-3.5 w-3.5 text-[#999CA1]" />
                  <span>{stopIncomingVideo ? "Resume Incoming Video" : "Stop Incoming Video"}</span>
                </span>
                {stopIncomingVideo && <Check className="h-3.5 w-3.5 text-[#0B6FE8]" />}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex w-full items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[#999CA1]" />
                <span>Fullscreen</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetLayoutDefaults?.();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-left text-[#999CA1] hover:bg-[#26282C] hover:text-[#F5F5F5]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset View</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === "brand" ? null : "brand"))}
          title="Zoom Workplace Web Prototype"
          aria-label="Zoom Workplace prototype info"
          className="ml-0.5 flex h-[20px] w-[20px] items-center justify-center rounded-[5px] bg-[#F5F5F5] text-[8.5px] font-extrabold tracking-[-0.04em] text-[#080808] transition-opacity hover:opacity-90"
        >
          zm
        </button>

        {openMenu === "brand" && (
          <div className="absolute right-0 top-[34px] z-50 w-[236px] rounded-[10px] border border-[#2F3134] bg-[#18191B] p-3 text-[11.5px] text-[#999CA1] shadow-2xl">
            <div className="font-semibold text-[#F5F5F5]">Zoom Clone Prototype</div>
            <p className="mt-1 leading-relaxed">
              Independent hiring assignment built with Next.js, FastAPI, WebSockets, and native WebRTC.
            </p>
          </div>
        )}
      </div>
    </header>
  );
}
