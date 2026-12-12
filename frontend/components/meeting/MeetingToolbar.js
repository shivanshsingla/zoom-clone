"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronUp,
  Copy,
  Heart,
  MessageSquare,
  Mic,
  Share,
  ShieldAlert,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { ReactionsPopover } from "./ReactionsPopover";
import { MoreMenuPopover } from "./MoreMenuPopover";

function ToolbarIconSlashedMic() {
  return (
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="10.5" rx="3" stroke="#E5E7EB" strokeWidth="1.75" />
      <path
        d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7"
        stroke="#E5E7EB"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <line x1="4" y1="20" x2="20" y2="4" stroke="#080808" strokeWidth="3.6" strokeLinecap="round" />
      <line x1="4" y1="20" x2="20" y2="4" stroke="#E5485D" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function ToolbarIconSlashedVideo() {
  return (
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
      <rect x="2.75" y="6.25" width="13.5" height="11.5" rx="2.25" stroke="#E5E7EB" strokeWidth="1.75" />
      <path
        d="M16.25 10.25l5-3v9.5l-5-3"
        stroke="#E5E7EB"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <line x1="3.5" y1="20" x2="20.5" y2="4" stroke="#080808" strokeWidth="3.6" strokeLinecap="round" />
      <line x1="3.5" y1="20" x2="20.5" y2="4" stroke="#E5485D" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function MoreCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="8.25" cy="12" r="1.15" fill="currentColor" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" />
      <circle cx="15.75" cy="12" r="1.15" fill="currentColor" />
    </svg>
  );
}

function EndOctagonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" aria-hidden="true">
      <polygon
        points="8.2,2.75 15.8,2.75 21.25,8.2 21.25,15.8 15.8,21.25 8.2,21.25 2.75,15.8 2.75,8.2"
        stroke="#E5485D"
        strokeWidth="1.85"
        fill="#E5485D"
        fillOpacity="0.18"
      />
      <path
        d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"
        stroke="#F5F5F5"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MeetingToolbar({
  audioOn,
  videoOn,
  isSharing,
  isHost,
  participantCount,
  unreadChatCount = 0,
  participantsOpen,
  chatOpen,
  hostToolsOpen,
  handRaised = false,
  statusBadge = null,
  stopIncomingVideo = false,
  permissions = {},
  audioDevices = [],
  speakerDevices = [],
  videoDevices = [],
  selectedAudioId = "",
  selectedSpeakerId = "",
  selectedVideoId = "",
  onToggleAudio,
  onToggleVideo,
  onSelectAudio,
  onSelectSpeaker,
  onSelectVideo,
  onToggleParticipants,
  onToggleChat,
  onToggleHostTools,
  onToggleShare,
  onReact,
  onToggleRaiseHand,
  onSetStatusBadge,
  onUpdatePermissions,
  onCopyInvite,
  onOpenInvite,
  onOpenSettings,
  onToggleStopIncomingVideo,
  onResetDefaults,
  onOpenEndDialog,
}) {
  const [popover, setPopover] = useState(null); // "audio" | "video" | "participants" | "chat" | "react" | "share" | "more" | null
  const toolbarRef = useRef(null);

  useEffect(() => {
    if (!popover) return;
    const onPointerDown = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setPopover(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setPopover(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popover]);

  const canUnmute = isHost || permissions.allow_participant_unmute !== false;
  const canStartVideo = isHost || permissions.allow_participant_video !== false;
  const canShare = isHost || permissions.allow_participant_share !== false;
  const sinkSupported =
    typeof HTMLMediaElement !== "undefined" &&
    typeof HTMLMediaElement.prototype.setSinkId === "function";

  return (
    <footer
      ref={toolbarRef}
      className="relative z-30 flex h-[56px] w-full shrink-0 items-center justify-between bg-[#080808] px-2 text-[#F5F5F5] select-none sm:px-3"
    >
      {/* Left Group: Mute/Unmute + Video with small device chevrons */}
      <div className="flex items-center gap-0.5 sm:gap-1.5">
        {/* Audio Button + Chevron */}
        <div className="relative flex items-center">
          <div className="flex items-start">
            <button
              type="button"
              onClick={onToggleAudio}
              title={
                !audioOn && !canUnmute
                  ? "Host disabled participant unmuting"
                  : audioOn
                  ? "Mute microphone"
                  : "Unmute microphone"
              }
              className={`flex min-w-[46px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-1.5 py-1 transition-colors hover:bg-[#1D1E21] sm:min-w-[52px] ${
                !audioOn && !canUnmute ? "opacity-55" : ""
              }`}
            >
              {audioOn ? (
                <Mic className="h-[19px] w-[19px] text-[#F5F5F5]" strokeWidth={1.75} />
              ) : (
                <ToolbarIconSlashedMic />
              )}
              <span className="whitespace-nowrap text-[10.5px] font-normal leading-none text-[#E5E7EB] sm:text-[11px]">
                {audioOn ? "Mute" : "Unmute"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "audio" ? null : "audio"))}
              aria-label="Audio device options"
              aria-expanded={popover === "audio"}
              className="mt-0.5 hidden h-5 w-4 items-center justify-center rounded-[4px] text-[#999CA1] hover:bg-[#1D1E21] hover:text-[#F5F5F5] sm:flex"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>

          {popover === "audio" && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-[256px] rounded-[10px] border border-[#2E3033] bg-[#161719] p-1.5 text-[12px] text-[#F5F5F5] shadow-2xl">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#999CA1]">
                Select a Microphone
              </div>
              {audioDevices.length === 0 ? (
                <div className="px-2.5 py-1.5 text-[#7D8086]">Default Microphone</div>
              ) : (
                audioDevices.map((d, i) => (
                  <button
                    key={d.deviceId || i}
                    type="button"
                    onClick={() => {
                      onSelectAudio?.(d.deviceId);
                      setPopover(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                  >
                    <span className="truncate">{d.label || `Microphone ${i + 1}`}</span>
                    {selectedAudioId === d.deviceId && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6FE8]" />
                    )}
                  </button>
                ))
              )}

              <div className="my-1 border-t border-[#2A2C2F]" />
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#999CA1]">
                Select a Speaker
              </div>
              {!sinkSupported || speakerDevices.length === 0 ? (
                <div className="px-2.5 py-1.5 text-[11.5px] text-[#7D8086]">
                  Same as System (Browser Default)
                </div>
              ) : (
                speakerDevices.map((d, i) => (
                  <button
                    key={d.deviceId || i}
                    type="button"
                    onClick={() => {
                      onSelectSpeaker?.(d.deviceId);
                      setPopover(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                  >
                    <span className="truncate">{d.label || `Speaker ${i + 1}`}</span>
                    {selectedSpeakerId === d.deviceId && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6FE8]" />
                    )}
                  </button>
                ))
              )}

              <div className="my-1 border-t border-[#2A2C2F]" />
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onOpenSettings?.("audio");
                }}
                className="block w-full rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                Audio Settings...
              </button>
            </div>
          )}
        </div>

        {/* Video Button + Chevron */}
        <div className="relative flex items-center">
          <div className="flex items-start">
            <button
              type="button"
              onClick={onToggleVideo}
              title={
                !videoOn && !canStartVideo
                  ? "Host disabled participant video"
                  : videoOn
                  ? "Stop video and release camera"
                  : "Start video"
              }
              className={`flex min-w-[46px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-1.5 py-1 transition-colors hover:bg-[#1D1E21] sm:min-w-[54px] ${
                !videoOn && !canStartVideo ? "opacity-55" : ""
              }`}
            >
              {videoOn ? (
                <Video className="h-[19px] w-[19px] text-[#F5F5F5]" strokeWidth={1.75} />
              ) : (
                <ToolbarIconSlashedVideo />
              )}
              <span className="whitespace-nowrap text-[10.5px] font-normal leading-none text-[#E5E7EB] sm:text-[11px]">
                {videoOn ? "Stop Video" : "Video"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "video" ? null : "video"))}
              aria-label="Video device options"
              aria-expanded={popover === "video"}
              className="mt-0.5 hidden h-5 w-4 items-center justify-center rounded-[4px] text-[#999CA1] hover:bg-[#1D1E21] hover:text-[#F5F5F5] sm:flex"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>

          {popover === "video" && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-[256px] rounded-[10px] border border-[#2E3033] bg-[#161719] p-1.5 text-[12px] text-[#F5F5F5] shadow-2xl">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#999CA1]">
                Select a Camera
              </div>
              {videoDevices.length === 0 ? (
                <div className="px-2.5 py-1.5 text-[#7D8086]">Default Camera</div>
              ) : (
                videoDevices.map((d, i) => (
                  <button
                    key={d.deviceId || i}
                    type="button"
                    onClick={() => {
                      onSelectVideo?.(d.deviceId);
                      setPopover(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                  >
                    <span className="truncate">{d.label || `Camera ${i + 1}`}</span>
                    {selectedVideoId === d.deviceId && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6FE8]" />
                    )}
                  </button>
                ))
              )}

              <div className="my-1 border-t border-[#2A2C2F]" />
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onOpenSettings?.("video");
                }}
                className="block w-full rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                Video Settings...
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center Group: Exact order: Participants, Chat, React, Share, Host tools, More */}
      <div className="flex items-center gap-0.5 sm:gap-1.5">
        {/* 1. Participants */}
        <div className="relative flex items-center">
          <div
            className={`flex items-start rounded-[8px] transition-colors ${
              participantsOpen
                ? "bg-[#212326] ring-1 ring-[#62656A]"
                : "hover:bg-[#1D1E21]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setPopover(null);
                onToggleParticipants?.();
              }}
              aria-pressed={participantsOpen}
              className="flex min-w-[54px] flex-col items-center justify-center gap-[3px] px-2 py-1 sm:min-w-[60px]"
            >
              <div className="relative flex items-center">
                <Users className="h-[19px] w-[19px] text-[#F5F5F5]" strokeWidth={1.75} />
                <span className="ml-1 text-[10.5px] font-medium text-[#CBD0D6]">
                  {participantCount}
                </span>
              </div>
              <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">
                Participants
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPopover((p) => (p === "participants" ? null : "participants"))
              }
              aria-label="Participants options"
              className="mt-0.5 hidden h-5 w-4 items-center justify-center rounded-[4px] text-[#999CA1] hover:text-[#F5F5F5] sm:flex"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>

          {popover === "participants" && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-[184px] rounded-[10px] border border-[#2E3033] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onOpenInvite?.();
                }}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#999CA1]" />
                <span>Invite...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onCopyInvite?.();
                }}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <Copy className="h-3.5 w-3.5 text-[#999CA1]" />
                <span>Copy Invite Link</span>
              </button>
            </div>
          )}
        </div>

        {/* 2. Chat */}
        <div className="relative flex items-center">
          <div
            className={`flex items-start rounded-[8px] transition-colors ${
              chatOpen
                ? "bg-[#212326] ring-1 ring-[#62656A]"
                : "hover:bg-[#1D1E21]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setPopover(null);
                onToggleChat?.();
              }}
              aria-pressed={chatOpen}
              className="relative flex min-w-[44px] flex-col items-center justify-center gap-[3px] px-2 py-1 sm:min-w-[48px]"
            >
              <div className="relative">
                <MessageSquare
                  className="h-[19px] w-[19px] text-[#F5F5F5]"
                  strokeWidth={1.75}
                />
                {!chatOpen && unreadChatCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#E5485D] px-1 text-[9.5px] font-bold text-white">
                    {unreadChatCount > 99 ? "99+" : unreadChatCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "chat" ? null : "chat"))}
              aria-label="Chat options"
              className="mt-0.5 hidden h-5 w-4 items-center justify-center rounded-[4px] text-[#999CA1] hover:text-[#F5F5F5] sm:flex"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>

          {popover === "chat" && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-[210px] rounded-[10px] border border-[#2E3033] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  if (!chatOpen) onToggleChat?.();
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>Open In-Meeting Chat</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePermissions?.({
                      allow_participant_chat: permissions.allow_participant_chat === false,
                    });
                    setPopover(null);
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                >
                  <span>
                    {permissions.allow_participant_chat === false
                      ? "Allow Participant Chat"
                      : "Disable Participant Chat"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3. React */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "react" ? null : "react"))}
            aria-expanded={popover === "react"}
            className={`flex min-w-[44px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-2 py-1 transition-colors sm:min-w-[50px] ${
              popover === "react"
                ? "bg-[#24262A] text-white"
                : "text-[#F5F5F5] hover:bg-[#1D1E21]"
            }`}
          >
            <Heart className="h-[19px] w-[19px]" strokeWidth={1.75} />
            <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">React</span>
          </button>

          {popover === "react" && (
            <div className="absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2">
              <ReactionsPopover
                handRaised={handRaised}
                statusBadge={statusBadge}
                onSendReaction={(emoji) => onReact?.(emoji)}
                onToggleRaiseHand={onToggleRaiseHand}
                onSetStatusBadge={onSetStatusBadge}
                onClose={() => setPopover(null)}
              />
            </div>
          )}
        </div>

        {/* 4. Share */}
        <div className="relative hidden items-center sm:flex">
          <div
            className={`flex items-start rounded-[8px] transition-colors ${
              isSharing
                ? "bg-[#1FC66B]/20 text-[#46B358]"
                : !canShare
                ? "opacity-55"
                : "hover:bg-[#1D1E21]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setPopover(null);
                onToggleShare?.();
              }}
              title={
                !canShare && !isSharing
                  ? "Host disabled participant screen sharing"
                  : isSharing
                  ? "Stop screen sharing"
                  : "Share screen"
              }
              className="flex min-w-[48px] flex-col items-center justify-center gap-[3px] px-2 py-1"
            >
              <Share
                className={`h-[19px] w-[19px] ${isSharing ? "text-[#46B358]" : "text-[#F5F5F5]"}`}
                strokeWidth={1.75}
              />
              <span className="text-[11px] font-normal leading-none">
                {isSharing ? "Stop Share" : "Share"}
              </span>
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => setPopover((p) => (p === "share" ? null : "share"))}
                aria-label="Sharing permissions"
                className="mt-0.5 flex h-5 w-4 items-center justify-center rounded-[4px] text-[#999CA1] hover:text-[#F5F5F5]"
              >
                <ChevronUp className="h-3 w-3" />
              </button>
            )}
          </div>

          {popover === "share" && isHost && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-[235px] rounded-[10px] border border-[#2E3033] bg-[#161719] p-1.5 text-[12px] text-[#F5F5F5] shadow-2xl">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#999CA1]">
                Who can share?
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdatePermissions?.({ allow_participant_share: false });
                  setPopover(null);
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>Host Only</span>
                {permissions.allow_participant_share === false && (
                  <Check className="h-3.5 w-3.5 text-[#0B6FE8]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdatePermissions?.({ allow_participant_share: true });
                  setPopover(null);
                }}
                className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>All Participants</span>
                {permissions.allow_participant_share !== false && (
                  <Check className="h-3.5 w-3.5 text-[#0B6FE8]" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* 5. Host tools (Host only, opens docked right panel) */}
        {isHost && (
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              onToggleHostTools?.();
            }}
            aria-pressed={hostToolsOpen}
            className={`hidden min-w-[58px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-2 py-1 transition-colors md:flex ${
              hostToolsOpen
                ? "bg-[#212326] text-white ring-1 ring-[#62656A]"
                : "text-[#F5F5F5] hover:bg-[#1D1E21]"
            }`}
          >
            <ShieldAlert className="h-[19px] w-[19px]" strokeWidth={1.75} />
            <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">
              Host tools
            </span>
          </button>
        )}

        {/* 6. More */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "more" ? null : "more"))}
            aria-expanded={popover === "more"}
            className={`flex min-w-[44px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-2 py-1 transition-colors sm:min-w-[48px] ${
              popover === "more"
                ? "bg-[#24262A] text-white"
                : "text-[#F5F5F5] hover:bg-[#1D1E21]"
            }`}
          >
            <MoreCircleIcon />
            <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">More</span>
          </button>

          {popover === "more" && (
            <div className="absolute bottom-full right-0 z-50 mb-2">
              <MoreMenuPopover
                stopIncomingVideo={stopIncomingVideo}
                isSharing={isSharing}
                isHost={isHost}
                canShare={canShare}
                onToggleStopIncomingVideo={onToggleStopIncomingVideo}
                onOpenSettings={() => onOpenSettings?.("audio")}
                onResetDefaults={onResetDefaults}
                onToggleShare={onToggleShare}
                onToggleHostTools={onToggleHostTools}
                onClose={() => setPopover(null)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Right Group: Red Outlined End / Leave Button */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={onOpenEndDialog}
          className="flex min-w-[44px] flex-col items-center justify-center gap-[3px] rounded-[8px] px-2 py-1 text-[#F5F5F5] transition-colors hover:bg-[#1D1E21]"
        >
          <EndOctagonIcon />
          <span className="text-[11px] font-normal leading-none text-[#E5E7EB]">
            {isHost ? "End" : "Leave"}
          </span>
        </button>
      </div>
    </footer>
  );
}
