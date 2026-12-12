"use client";

import { useEffect, useRef, useState } from "react";
import {
  Maximize2,
  MicOff,
  Minimize2,
  MonitorUp,
  Pin,
  PinOff,
  VideoOff,
} from "lucide-react";
import { getInitials } from "@/lib/meetingUtils";

const AVATAR_TONES = [
  "bg-[#3B6692]",
  "bg-[#2D7A6E]",
  "bg-[#6C528E]",
  "bg-[#9A5B32]",
  "bg-[#4A5568]",
];

function getAvatarTone(idOrName) {
  const str = String(idOrName || "");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

const STATUS_BADGE_META = {
  yes: { label: "Yes", badge: "✓", cls: "bg-[#1FC66B]/20 text-[#4ADE80]" },
  no: { label: "No", badge: "✕", cls: "bg-[#E5485D]/20 text-[#F87171]" },
  slow_down: { label: "Slow down", badge: "«", cls: "bg-[#374151]/80 text-[#E5E7EB]" },
  speed_up: { label: "Speed up", badge: "»", cls: "bg-[#0B6FE8]/25 text-[#60A5FA]" },
  coffee: { label: "Away", badge: "☕", cls: "bg-[#4B3F2F]/80 text-[#FCD34D]" },
  brb: { label: "Be right back", badge: "⏳", cls: "bg-[#3F3F46]/85 text-[#FDE68A]" },
};

export function VideoTile({
  participant,
  isSoloCanvas = false,
  isScreenShare = false,
  hideVideoInTile = false,
  stopIncomingVideo = false,
  isPinned = false,
  canPin = false,
  selectedSpeakerId = "",
  activeReaction = null,
  onTogglePin,
  onAutoplayBlocked,
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const [fillMode, setFillMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const {
    id,
    name,
    isLocal,
    audioOn,
    videoOn,
    screenSharing,
    handRaised,
    statusBadge,
    stream,
    isSpeaking,
  } = participant;

  const incomingPaused = Boolean(!isLocal && !isScreenShare && stopIncomingVideo);

  const hasVideoTrack = Boolean(
    !hideVideoInTile &&
      !incomingPaused &&
      stream &&
      (isScreenShare || videoOn) &&
      stream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const hasRemoteAudio = Boolean(
    !isLocal && !isScreenShare && stream && stream.getAudioTracks().length > 0
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream && hasVideoTrack) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play?.().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream, hasVideoTrack]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (hasRemoteAudio && stream) {
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      if (selectedSpeakerId && typeof audioEl.setSinkId === "function") {
        audioEl.setSinkId(selectedSpeakerId).catch(() => {});
      }
      const playPromise = audioEl.play?.();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (err?.name === "NotAllowedError") {
            onAutoplayBlocked?.();
          }
        });
      }
    } else {
      audioEl.srcObject = null;
    }
  }, [stream, hasRemoteAudio, selectedSpeakerId, onAutoplayBlocked]);

  useEffect(() => {
    if (!isScreenShare || typeof document === "undefined") return;
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [isScreenShare]);

  const toggleTileFullscreen = () => {
    const el = containerRef.current;
    if (!el || typeof document === "undefined") return;
    if (document.fullscreenElement === el) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const statusMeta = statusBadge ? STATUS_BADGE_META[statusBadge] : null;
  const avatarTone = getAvatarTone(id || name);

  return (
    <div
      ref={containerRef}
      className={`group relative flex h-full w-full items-center justify-center overflow-hidden transition-colors ${
        isSoloCanvas
          ? "bg-[#1A1A1A]"
          : "rounded-[6px] bg-[#1F2022]"
      } ${
        isSpeaking && audioOn && !isScreenShare
          ? "ring-2 ring-[#46B358]"
          : isSoloCanvas
          ? ""
          : "ring-1 ring-white/[0.06]"
      }`}
    >
      {/* Dedicated remote audio element so remote audio plays even when camera/video is off */}
      {!isLocal && !isScreenShare && (
        <audio ref={audioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Top-Left Statuses (Hand Raise / BRB / Status Icon / Screen Share / Temporary Reaction) */}
      {(handRaised || statusMeta || activeReaction || (!isScreenShare && screenSharing && !isLocal)) && !isScreenShare && (
        <div className="pointer-events-none absolute left-2 top-2 z-20 flex flex-wrap items-center gap-1.5">
          {screenSharing && !isLocal && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#1FC66B]/20 px-2 py-0.5 text-[10.5px] font-medium text-[#4ADE80] ring-1 ring-[#1FC66B]/30">
              <MonitorUp className="h-3 w-3" />
              <span>Sharing screen</span>
            </span>
          )}
          {handRaised && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#121315]/85 px-2 py-0.5 text-[11px] font-medium text-[#FBBF24] ring-1 ring-[#FBBF24]/30">
              <span aria-hidden="true">✋</span>
              <span>Hand Raised</span>
            </span>
          )}
          {statusMeta && (
            <span
              className={`inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[11px] font-medium ring-1 ring-white/10 ${statusMeta.cls}`}
            >
              <span aria-hidden="true">{statusMeta.badge}</span>
              <span>{statusMeta.label}</span>
            </span>
          )}
          {activeReaction && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-black/80 px-2 py-0.5 text-[15px] text-white ring-1 ring-white/15">
              <span>{activeReaction}</span>
            </span>
          )}
        </div>
      )}

      {/* Pin Action for multi-participant view */}
      {canPin && !isScreenShare && (
        <button
          type="button"
          onClick={() => onTogglePin?.(id)}
          title={isPinned ? "Unpin participant" : "Pin participant"}
          aria-label={isPinned ? `Unpin ${name}` : `Pin ${name}`}
          className={`absolute right-2.5 top-2.5 z-20 flex h-7 items-center gap-1 rounded-[6px] bg-black/70 px-2 text-[11px] font-medium text-[#F5F5F5] transition-opacity ${
            isPinned ? "opacity-100 ring-1 ring-[#0B6FE8]" : "opacity-0 group-hover:opacity-100"
          }`}
        >
          {isPinned ? (
            <>
              <PinOff className="h-3 w-3 text-[#60A5FA]" />
              <span>Unpin</span>
            </>
          ) : (
            <>
              <Pin className="h-3 w-3" />
              <span>Pin</span>
            </>
          )}
        </button>
      )}

      {/* Fit / Fill & Fullscreen for shared screen */}
      {isScreenShare && (
        <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFillMode((v) => !v)}
            className="rounded-[6px] bg-black/70 px-2.5 py-1 text-[11px] font-medium text-[#F5F5F5] hover:bg-black/90"
          >
            {fillMode ? "Fit to screen" : "Fill"}
          </button>
          <button
            type="button"
            onClick={toggleTileFullscreen}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen presentation"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen presentation"}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-black/70 text-[#F5F5F5] hover:bg-black/90"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full ${
            isScreenShare
              ? fillMode
                ? "bg-black object-cover"
                : "bg-black object-contain"
              : "object-cover"
          } ${isLocal && !isScreenShare ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2">
          {/* Compact square profile/initials box matching Zoom reference */}
          <div
            className={`flex select-none items-center justify-center rounded-[4px] font-semibold tracking-tight text-[#F5F5F5] ${avatarTone} ${
              isSoloCanvas
                ? "h-[78px] w-[78px] text-[26px]"
                : "h-[60px] w-[60px] text-[20px]"
            }`}
          >
            {getInitials(name)}
          </div>
          {incomingPaused && (
            <span className="inline-flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 text-[10px] text-[#999CA1]">
              <VideoOff className="h-3 w-3" />
              <span>Incoming video stopped</span>
            </span>
          )}
        </div>
      )}

      {/* Bottom-left Name Pill matching Zoom Screenshot 1 */}
      <div className="absolute bottom-2 left-2 z-20 flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-[4px] bg-[#0B0B0B]/85 px-2 py-[3px] text-[11.5px] font-normal text-[#F5F5F5]">
        {!audioOn && !isScreenShare && (
          <MicOff className="h-[13px] w-[13px] shrink-0 text-[#E5485D]" strokeWidth={2.1} />
        )}
        <span className="truncate">
          {isScreenShare ? `${name}'s screen` : name}
        </span>
      </div>
    </div>
  );
}
