"use client";

import { useEffect, useRef } from "react";
import { MicOff, MonitorUp, Shield, User } from "lucide-react";

export function VideoTile({
  participant,
  isScreenShare = false,
  onAutoplayBlocked,
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const {
    name,
    isLocal,
    isHost,
    audioOn,
    videoOn,
    screenSharing,
    stream,
    isSpeaking,
  } = participant;

  const hasVideoTrack = Boolean(
    stream &&
      (isScreenShare || videoOn || screenSharing) &&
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
  }, [stream, hasRemoteAudio, onAutoplayBlocked]);

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-[10px] bg-[#252525] transition-all ${
        isSpeaking && audioOn && !isScreenShare
          ? "ring-2 ring-[#46B358]"
          : "ring-1 ring-white/[0.06]"
      }`}
    >
      {/* Dedicated remote audio element so remote audio plays even when camera is off */}
      {!isLocal && !isScreenShare && (
        <audio ref={audioRef} autoPlay playsInline className="hidden" />
      )}

      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full ${
            isScreenShare ? "bg-black object-contain" : "object-cover"
          } ${isLocal && !isScreenShare ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="flex h-20 w-20 items-center justify-center rounded-[18px] bg-[#4b4b4b] sm:h-24 sm:w-24">
            <User className="h-11 w-11 text-[#252525] sm:h-12 sm:w-12" />
          </div>
          <span className="text-[13px] font-medium text-[#cbd5e1]">{name}</span>
        </div>
      )}

      {/* Bottom-left Name Pill matching meeting-room.png */}
      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-[6px] bg-black/65 px-2 py-1 text-[12px] font-medium text-white backdrop-blur-sm">
        {!audioOn && !isScreenShare && (
          <MicOff className="h-3.5 w-3.5 text-[#ef4444]" />
        )}
        {isScreenShare && <MonitorUp className="h-3.5 w-3.5 text-[#46B358]" />}
        <span>
          {isScreenShare ? `${name}'s screen` : isLocal ? `${name} (You)` : name}
        </span>
        {isHost && !isScreenShare && (
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1454bf]">
            <Shield className="h-2.5 w-2.5 text-white" />
          </span>
        )}
      </div>
    </div>
  );
}
