"use client";

import { useState } from "react";
import {
  ChevronUp,
  Copy,
  Heart,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MoreHorizontal,
  MonitorUp,
  Shield,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";

export function MeetingToolbar({
  audioOn,
  videoOn,
  isSharing,
  isHost,
  participantCount,
  participantsOpen,
  chatOpen,
  audioDevices,
  videoDevices,
  selectedAudioId,
  selectedVideoId,
  onToggleAudio,
  onToggleVideo,
  onSelectAudio,
  onSelectVideo,
  onToggleParticipants,
  onToggleChat,
  onToggleShare,
  onReact,
  onMuteAll,
  onCopyInvite,
  onOpenEndDialog,
}) {
  const [popover, setPopover] = useState(null);

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
    setPopover(null);
  };

  return (
    <footer className="relative z-20 flex h-[64px] w-full shrink-0 items-center justify-between bg-[#121619] px-2 text-white sm:px-5">
      {/* Left: Audio & Video */}
      <div className="flex items-center gap-0.5 sm:gap-2">
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={onToggleAudio}
            className="flex min-w-[44px] flex-col items-center gap-1 rounded-[8px] px-1.5 py-1.5 text-white transition-colors hover:bg-white/10 sm:min-w-[54px] sm:px-2"
          >
            {audioOn ? (
              <Mic className="h-[19px] w-[19px]" />
            ) : (
              <MicOff className="h-[19px] w-[19px] text-[#ef4444]" />
            )}
            <span className="text-[11px] font-medium text-[#e5e7eb]">
              {audioOn ? "Audio" : "Unmute"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "audio" ? null : "audio"))}
            aria-label="Audio device options"
            className="hidden self-start rounded p-1 text-[#939ba4] hover:bg-white/10 hover:text-white sm:block"
          >
            <ChevronUp className="h-3 w-3" />
          </button>

          {popover === "audio" && (
            <div className="absolute bottom-full left-0 z-30 mb-2 w-[230px] rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] shadow-xl">
              <div className="px-2 py-1 text-[11px] font-semibold text-[#939ba4]">
                Microphone
              </div>
              {audioDevices.length === 0 ? (
                <div className="px-2 py-1.5 text-[#939ba4]">Default microphone</div>
              ) : (
                audioDevices.map((d, i) => (
                  <button
                    key={d.deviceId || i}
                    type="button"
                    onClick={() => {
                      onSelectAudio(d.deviceId);
                      setPopover(null);
                    }}
                    className={`block w-full truncate rounded-[6px] px-2 py-1.5 text-left hover:bg-white/10 ${
                      selectedAudioId === d.deviceId ? "font-semibold text-[#4d9cff]" : ""
                    }`}
                  >
                    {d.label || `Microphone ${i + 1}`}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="relative flex items-center">
          <button
            type="button"
            onClick={onToggleVideo}
            className="flex min-w-[44px] flex-col items-center gap-1 rounded-[8px] px-1.5 py-1.5 text-white transition-colors hover:bg-white/10 sm:min-w-[54px] sm:px-2"
          >
            {videoOn ? (
              <Video className="h-[19px] w-[19px]" />
            ) : (
              <VideoOff className="h-[19px] w-[19px] text-[#ef4444]" />
            )}
            <span className="text-[11px] font-medium text-[#e5e7eb]">Video</span>
          </button>
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "video" ? null : "video"))}
            aria-label="Video device options"
            className="hidden self-start rounded p-1 text-[#939ba4] hover:bg-white/10 hover:text-white sm:block"
          >
            <ChevronUp className="h-3 w-3" />
          </button>

          {popover === "video" && (
            <div className="absolute bottom-full left-0 z-30 mb-2 w-[230px] rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] shadow-xl">
              <div className="px-2 py-1 text-[11px] font-semibold text-[#939ba4]">
                Camera
              </div>
              {videoDevices.length === 0 ? (
                <div className="px-2 py-1.5 text-[#939ba4]">Default camera</div>
              ) : (
                videoDevices.map((d, i) => (
                  <button
                    key={d.deviceId || i}
                    type="button"
                    onClick={() => {
                      onSelectVideo(d.deviceId);
                      setPopover(null);
                    }}
                    className={`block w-full truncate rounded-[6px] px-2 py-1.5 text-left hover:bg-white/10 ${
                      selectedVideoId === d.deviceId ? "font-semibold text-[#4d9cff]" : ""
                    }`}
                  >
                    {d.label || `Camera ${i + 1}`}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Center: Participants, Chat, React, Share, Host tools, More */}
      <div className="flex items-center gap-0.5 sm:gap-2.5">
        <button
          type="button"
          onClick={onToggleParticipants}
          className={`flex min-w-[50px] flex-col items-center gap-1 rounded-[8px] px-1.5 py-1.5 transition-colors sm:min-w-[60px] sm:px-2.5 ${
            participantsOpen ? "bg-white/15 text-white" : "text-white hover:bg-white/10"
          }`}
        >
          <div className="relative flex items-center">
            <Users className="h-[19px] w-[19px]" />
            <span className="ml-1 text-[11px] font-semibold text-[#cbd5e1]">
              {participantCount}
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#e5e7eb]">Participants</span>
        </button>

        <button
          type="button"
          onClick={onToggleChat}
          className={`flex min-w-[44px] flex-col items-center gap-1 rounded-[8px] px-1.5 py-1.5 transition-colors sm:min-w-[52px] sm:px-2.5 ${
            chatOpen ? "bg-white/15 text-white" : "text-white hover:bg-white/10"
          }`}
        >
          <MessageSquare className="h-[19px] w-[19px]" />
          <span className="text-[11px] font-medium text-[#e5e7eb]">Chat</span>
        </button>

        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "react" ? null : "react"))}
            className="flex min-w-[52px] flex-col items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-white transition-colors hover:bg-white/10"
          >
            <Heart className="h-[19px] w-[19px]" />
            <span className="text-[11px] font-medium text-[#e5e7eb]">React</span>
          </button>

          {popover === "react" && (
            <div className="absolute bottom-full left-1/2 z-30 mb-2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#35373a] bg-[#1e1f21] px-3 py-1.5 shadow-xl">
              {["👍", "👏", "❤️", "🎉", "😂", "✋"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact?.(emoji);
                    setPopover(null);
                  }}
                  className="rounded-full p-1 text-[18px] transition-transform hover:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleShare}
          className={`hidden min-w-[52px] flex-col items-center gap-1 rounded-[8px] px-2.5 py-1.5 transition-colors sm:flex ${
            isSharing ? "bg-[#23a55a]/20 text-[#46b358]" : "text-white hover:bg-white/10"
          }`}
        >
          <MonitorUp className="h-[19px] w-[19px]" />
          <span className="text-[11px] font-medium">
            {isSharing ? "Stop Share" : "Share"}
          </span>
        </button>

        {isHost && (
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "host" ? null : "host"))}
              className="flex min-w-[60px] flex-col items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-white transition-colors hover:bg-white/10"
            >
              <Shield className="h-[19px] w-[19px]" />
              <span className="text-[11px] font-medium text-[#e5e7eb]">Host tools</span>
            </button>

            {popover === "host" && (
              <div className="absolute bottom-full left-1/2 z-30 mb-2 w-[220px] -translate-x-1/2 rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onMuteAll?.();
                    setPopover(null);
                  }}
                  className="block w-full rounded-[6px] px-2.5 py-2 text-left hover:bg-white/10"
                >
                  Mute All Participants
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCopyInvite?.();
                    setPopover(null);
                  }}
                  className="block w-full rounded-[6px] px-2.5 py-2 text-left hover:bg-white/10"
                >
                  Copy Invite Link
                </button>
              </div>
            )}
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "more" ? null : "more"))}
            className="flex min-w-[44px] flex-col items-center gap-1 rounded-[8px] px-1.5 py-1.5 text-white transition-colors hover:bg-white/10 sm:min-w-[48px] sm:px-2"
          >
            <MoreHorizontal className="h-[19px] w-[19px]" />
            <span className="text-[11px] font-medium text-[#e5e7eb]">More</span>
          </button>

          {popover === "more" && (
            <div className="absolute bottom-full right-0 z-30 mb-2 w-[190px] rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] shadow-xl">
              <button
                type="button"
                onClick={() => {
                  onCopyInvite?.();
                  setPopover(null);
                }}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left hover:bg-white/10"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Invite Link</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left hover:bg-white/10"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Toggle Fullscreen</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right: Red End / Leave Button */}
      <div>
        <button
          type="button"
          onClick={onOpenEndDialog}
          className="flex flex-col items-center gap-1 rounded-[8px] px-1.5 py-1 text-white transition-colors hover:bg-white/10 sm:px-2.5"
        >
          <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full bg-[var(--danger-end-red)] text-white hover:bg-[var(--danger-end-hover)]">
            <X className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
          <span className="text-[11px] font-semibold text-[#f87171]">
            {isHost ? "End" : "Leave"}
          </span>
        </button>
      </div>
    </footer>
  );
}
