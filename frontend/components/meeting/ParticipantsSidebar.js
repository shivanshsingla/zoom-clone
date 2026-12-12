"use client";

import { useState } from "react";
import {
  ChevronDown,
  Mic,
  MicOff,
  MonitorUp,
  Search,
  Settings,
  Shield,
  UserMinus,
  UserPlus,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { getInitials } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

export function ParticipantsSidebar({
  isOpen,
  participants,
  localParticipantId,
  isHostViewer,
  onClose,
  onOpenInvite,
  onMuteAll,
  onRemoveParticipant,
  onToggleLocalAudio,
}) {
  const [search, setSearch] = useState("");
  const [joinedExpanded, setJoinedExpanded] = useState(true);
  const { showToast } = useToast();

  if (!isOpen) return null;

  const filtered = participants.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <aside
      aria-label="Participants"
      className="fixed bottom-[64px] right-0 top-[40px] z-30 flex w-[296px] max-w-[85vw] flex-col rounded-l-[12px] border-l border-[#2c2e31] bg-[#1e1f21] text-white shadow-2xl lg:static lg:inset-auto lg:h-full lg:max-w-none lg:rounded-[12px] lg:border"
    >
      {/* Header */}
      <div className="flex h-[44px] items-center justify-between px-4">
        <span className="w-6" />
        <h2 className="text-[14px] font-semibold text-white">Participants</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close participants panel"
          className="rounded p-1 text-[#939ba4] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search Input */}
      <div className="px-3 pb-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#939ba4]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="h-[32px] w-full rounded-[8px] border border-[#35373a] bg-[#28292b] pl-8 pr-3 text-[12px] text-white outline-none placeholder:text-[#939ba4] focus:border-[#0f71eb]"
          />
        </div>
      </div>

      {/* Real-time Joined List */}
      <div className="flex-1 overflow-y-auto px-3 py-1">
        <button
          type="button"
          onClick={() => setJoinedExpanded((v) => !v)}
          className="flex w-full items-center gap-1 py-1.5 text-[12px] font-semibold text-[#e5e7eb]"
        >
          <span>Joined ({filtered.length})</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${
              joinedExpanded ? "" : "-rotate-90"
            }`}
          />
        </button>

        {joinedExpanded && (
          <div className="mt-1 space-y-1">
            {filtered.map((p) => {
              const isSelf = p.id === localParticipantId || p.isLocal;
              const labelSuffix =
                p.isHost && isSelf
                  ? " (Host, you)"
                  : isSelf
                  ? " (you)"
                  : p.isHost
                  ? " (Host)"
                  : "";

              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] px-2 py-2 hover:bg-white/[0.05]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ${
                        p.isHost ? "bg-[#3a6ea5]" : "bg-[#525866]"
                      }`}
                    >
                      {getInitials(p.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[12px] font-medium text-white">
                        <span className="truncate">
                          {p.name}
                          {labelSuffix}
                        </span>
                        {p.isHost && (
                          <Shield className="h-3 w-3 shrink-0 text-[#4d9cff]" />
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#939ba4]">
                        <span>{isSelf ? "Local" : "Connected"}</span>
                        {p.screenSharing && (
                          <span className="inline-flex items-center gap-0.5 text-[#46B358]">
                            • <MonitorUp className="h-2.5 w-2.5" /> Sharing
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 text-[#939ba4]">
                    {isSelf ? (
                      <button
                        type="button"
                        onClick={onToggleLocalAudio}
                        title={p.audioOn ? "Mute" : "Unmute"}
                        className="rounded p-1 hover:bg-white/10"
                      >
                        {p.audioOn ? (
                          <Mic className="h-3.5 w-3.5 text-[#cbd5e1]" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5 text-[#ef4444]" />
                        )}
                      </button>
                    ) : p.audioOn ? (
                      <Mic className="h-3.5 w-3.5 text-[#cbd5e1]" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5 text-[#ef4444]" />
                    )}

                    {p.videoOn ? (
                      <Video className="h-3.5 w-3.5 text-[#cbd5e1]" />
                    ) : (
                      <VideoOff className="h-3.5 w-3.5 text-[#939ba4]" />
                    )}

                    {isHostViewer && !isSelf && (
                      <button
                        type="button"
                        onClick={() => onRemoveParticipant?.(p)}
                        aria-label={`Remove ${p.name}`}
                        title={`Remove ${p.name} from meeting`}
                        className="rounded p-1 text-[#939ba4] hover:bg-[#d9383a]/20 hover:text-[#f87171]"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Sticky Action Pills */}
      <div className="flex items-center justify-between gap-1.5 border-t border-[#2c2e31] p-3">
        <button
          type="button"
          onClick={onOpenInvite}
          className="inline-flex h-[30px] flex-1 items-center justify-center gap-1 rounded-full bg-[#28292b] px-2.5 text-[11px] font-medium text-white hover:bg-[#323335]"
        >
          <UserPlus className="h-3 w-3" />
          <span>Invite</span>
        </button>

        {isHostViewer && (
          <button
            type="button"
            onClick={onMuteAll}
            title="Request all participants to mute their microphones"
            className="inline-flex h-[30px] flex-1 items-center justify-center gap-1 rounded-full bg-[#28292b] px-2.5 text-[11px] font-medium text-white hover:bg-[#323335]"
          >
            <MicOff className="h-3 w-3" />
            <span>Mute all</span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            showToast("In-meeting settings placeholder.", { type: "info" })
          }
          className="inline-flex h-[30px] items-center justify-center gap-1 rounded-full bg-[#28292b] px-2.5 text-[11px] font-medium text-white hover:bg-[#323335]"
        >
          <Settings className="h-3 w-3" />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
