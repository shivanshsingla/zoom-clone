"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Hand,
  Mic,
  MicOff,
  MoreHorizontal,
  Pin,
  PinOff,
  Search,
  UserMinus,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { getInitials } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

const ROW_AVATAR_TONES = [
  "bg-[#3B6692]",
  "bg-[#2D7A6E]",
  "bg-[#6C528E]",
  "bg-[#9A5B32]",
  "bg-[#4A5568]",
];

function getRowTone(idOrName) {
  const s = String(idOrName || "");
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return ROW_AVATAR_TONES[Math.abs(h) % ROW_AVATAR_TONES.length];
}

export function ParticipantsSidebar({
  isOpen,
  participants,
  waitingParticipants = [],
  localParticipantId,
  isHostViewer,
  pinnedParticipantId = null,
  permissions = {},
  onClose,
  onOpenInvite,
  onCopyInvite,
  onCopyMeetingId,
  onMuteAll,
  onMuteParticipant,
  onStopParticipantVideo,
  onRemoveParticipant,
  onAdmitParticipant,
  onAdmitAll,
  onRenameParticipant,
  onTogglePin,
  onToggleLocalAudio,
  onToggleRaiseHand,
  onOpenHostTools,
}) {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [waitingExpanded, setWaitingExpanded] = useState(true);
  const containerRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!rowMenuId && !moreMenuOpen) return;
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setRowMenuId(null);
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [rowMenuId, moreMenuOpen]);

  if (!isOpen) return null;

  const filtered = participants.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const allowSelfRename = isHostViewer || permissions.allow_participant_rename !== false;
  const localParticipant = participants.find(
    (p) => p.id === localParticipantId || p.isLocal
  );

  const submitRename = (target) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    onRenameParticipant?.(target, trimmed);
    setRenamingId(null);
    setRenameDraft("");
  };

  return (
    <aside
      ref={containerRef}
      aria-label="Participants"
      className="fixed bottom-[58px] right-2 top-[40px] z-40 flex w-[310px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[10px] border border-[#2C2E31] bg-[#202123] text-[#F5F5F5] shadow-2xl lg:static lg:inset-auto lg:h-full lg:w-[29.5vw] lg:min-w-[290px] lg:max-w-[385px]"
    >
      {/* Header matching Screenshot 2 */}
      <div className="flex h-[44px] shrink-0 items-center justify-between px-3.5">
        <span className="w-[52px]" />

        <h2 className="text-[13.5px] font-semibold text-[#F5F5F5]">
          Participants ({participants.length})
        </h2>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            title="Search participants"
            aria-label="Search participants"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              showToast("Floating panel pop-out is unavailable in web browsers.", {
                type: "info",
              })
            }
            title="Pop out (unavailable in web browser)"
            aria-label="Pop out unavailable"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close participants panel"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Optional collapsible Search Input */}
      {searchOpen && (
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#999CA1]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a participant"
              autoFocus
              className="h-[30px] w-full rounded-[6px] border border-[#35373A] bg-[#161719] pl-8 pr-3 text-[12px] text-[#F5F5F5] outline-none placeholder:text-[#7D8086] focus:border-[#0B6FE8]"
            />
          </div>
        </div>
      )}

      {/* Participant List + Waiting Room */}
      <div className="flex-1 overflow-y-auto px-2 py-1">
        {isHostViewer && waitingParticipants.length > 0 && (
          <div className="mb-2 rounded-[8px] border border-[#2E3033] bg-[#18191B] p-2">
            <div className="flex items-center justify-between gap-2 pb-1.5">
              <button
                type="button"
                onClick={() => setWaitingExpanded((v) => !v)}
                className="flex items-center gap-1 text-[11.5px] font-semibold text-[#E5E7EB]"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    waitingExpanded ? "" : "-rotate-90"
                  }`}
                />
                <span>Waiting Room ({waitingParticipants.length})</span>
              </button>
              <button
                type="button"
                onClick={onAdmitAll}
                className="rounded-[5px] bg-[#0B6FE8] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#0A62CE]"
              >
                Admit all
              </button>
            </div>

            {waitingExpanded && (
              <div className="space-y-1.5">
                {waitingParticipants.map((wp) => (
                  <div
                    key={wp.participant_id}
                    className="flex items-center justify-between gap-2 rounded-[6px] px-1.5 py-1 hover:bg-white/[0.04]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className={`flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[5px] text-[10px] font-semibold text-white ${getRowTone(
                          wp.participant_id
                        )}`}
                      >
                        {getInitials(wp.display_name)}
                      </div>
                      <span className="truncate text-[12px] text-[#F5F5F5]">
                        {wp.display_name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onAdmitParticipant?.(wp.participant_id)}
                        className="rounded-[5px] bg-[#0B6FE8] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#0A62CE]"
                      >
                        Admit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveParticipant?.({
                            id: wp.participant_id,
                            name: wp.display_name,
                          })
                        }
                        title="Remove from waiting room"
                        aria-label={`Remove ${wp.display_name}`}
                        className="rounded-[5px] p-1 text-[#999CA1] hover:bg-[#E5485D]/20 hover:text-[#E5485D]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-0.5">
          {filtered.map((p) => {
            const isSelf = p.id === localParticipantId || p.isLocal;
            const roleTag =
              p.isHost && isSelf
                ? " (Host, me)"
                : isSelf
                ? " (me)"
                : p.isHost
                ? " (Host)"
                : "";
            const isRenaming = renamingId === p.id;
            const canRenameRow = (isSelf && allowSelfRename) || isHostViewer;

            return (
              <div
                key={p.id}
                className="relative flex items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 hover:bg-white/[0.05]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div
                    className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[5px] text-[10.5px] font-semibold text-white ${getRowTone(
                      p.id
                    )}`}
                  >
                    {getInitials(p.name)}
                  </div>

                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitRename(p);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-1"
                    >
                      <input
                        type="text"
                        maxLength={120}
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                        autoFocus
                        className="h-[24px] min-w-0 flex-1 rounded border border-[#0B6FE8] bg-[#141517] px-1.5 text-[12px] text-white outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save name"
                        className="rounded bg-[#0B6FE8] p-1 text-white"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </form>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[12.5px] font-normal text-[#F5F5F5]">
                        <span className="truncate">
                          {p.name}
                          <span className="text-[#999CA1]">{roleTag}</span>
                        </span>
                        {p.handRaised && (
                          <span title="Hand raised" className="shrink-0 text-[12px]">
                            ✋
                          </span>
                        )}
                        {p.statusBadge === "brb" && (
                          <span title="Be right back" className="shrink-0 text-[11px]">
                            ⏳
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Mic, Camera, 3-dot Menu matching Screenshot 2 */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {isSelf ? (
                    <button
                      type="button"
                      onClick={onToggleLocalAudio}
                      title={p.audioOn ? "Mute" : "Unmute"}
                      aria-label={p.audioOn ? "Mute microphone" : "Unmute microphone"}
                      className="rounded p-1 hover:bg-white/10"
                    >
                      {p.audioOn ? (
                        <Mic className="h-[14px] w-[14px] text-[#CBD0D6]" strokeWidth={1.8} />
                      ) : (
                        <MicOff className="h-[14px] w-[14px] text-[#E5485D]" strokeWidth={1.9} />
                      )}
                    </button>
                  ) : p.audioOn ? (
                    <Mic className="mx-1 h-[14px] w-[14px] text-[#CBD0D6]" strokeWidth={1.8} />
                  ) : (
                    <MicOff className="mx-1 h-[14px] w-[14px] text-[#E5485D]" strokeWidth={1.9} />
                  )}

                  {p.videoOn ? (
                    <Video className="h-[14px] w-[14px] text-[#CBD0D6]" strokeWidth={1.8} />
                  ) : (
                    <VideoOff className="h-[14px] w-[14px] text-[#E5485D]" strokeWidth={1.9} />
                  )}

                  <button
                    type="button"
                    onClick={() => setRowMenuId((cur) => (cur === p.id ? null : p.id))}
                    aria-label={`Actions for ${p.name}`}
                    className="rounded p-1 text-[#CBD0D6] hover:bg-white/10 hover:text-white"
                  >
                    <MoreHorizontal className="h-[14px] w-[14px]" />
                  </button>
                </div>

                {rowMenuId === p.id && (
                  <div className="absolute right-2 top-[34px] z-50 w-[176px] rounded-[8px] border border-[#2F3134] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
                    {isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleLocalAudio?.();
                          setRowMenuId(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                      >
                        {p.audioOn ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        <span>{p.audioOn ? "Mute" : "Unmute"}</span>
                      </button>
                    )}

                    {isHostViewer && !isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onMuteParticipant?.(p);
                            setRowMenuId(null);
                          }}
                          className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                        >
                          <MicOff className="h-3.5 w-3.5" />
                          <span>Mute</span>
                        </button>
                        {p.videoOn && (
                          <button
                            type="button"
                            onClick={() => {
                              onStopParticipantVideo?.(p);
                              setRowMenuId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                          >
                            <VideoOff className="h-3.5 w-3.5" />
                            <span>Stop Video</span>
                          </button>
                        )}
                      </>
                    )}

                    {canRenameRow && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(p.name);
                          setRenamingId(p.id);
                          setRowMenuId(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                      >
                        <span>Rename</span>
                      </button>
                    )}

                    {participants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onTogglePin?.(p.id);
                          setRowMenuId(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                      >
                        {pinnedParticipantId === p.id ? (
                          <PinOff className="h-3.5 w-3.5" />
                        ) : (
                          <Pin className="h-3.5 w-3.5" />
                        )}
                        <span>{pinnedParticipantId === p.id ? "Unpin" : "Pin"}</span>
                      </button>
                    )}

                    {isHostViewer && !isSelf && (
                      <>
                        <div className="my-1 border-t border-[#2A2C2F]" />
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveParticipant?.(p);
                            setRowMenuId(null);
                          }}
                          className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-[#E5485D] hover:bg-[#E5485D]/15"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Sticky 3 Compact Rounded Buttons matching Screenshot 2 */}
      <div className="relative flex shrink-0 items-center justify-between gap-2 px-3 py-3">
        <button
          type="button"
          onClick={onOpenInvite}
          className="flex h-[28px] flex-1 items-center justify-center rounded-[7px] bg-[#2C2D30] px-2 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#383A3E]"
        >
          Invite
        </button>

        {isHostViewer ? (
          <button
            type="button"
            onClick={onMuteAll}
            title="Mute all other participants"
            className="flex h-[28px] flex-1 items-center justify-center rounded-[7px] bg-[#2C2D30] px-2 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#383A3E]"
          >
            Mute All
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleRaiseHand}
            className="flex h-[28px] flex-1 items-center justify-center gap-1 rounded-[7px] bg-[#2C2D30] px-2 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#383A3E]"
          >
            <Hand className="h-3.5 w-3.5" />
            <span>{localParticipant?.handRaised ? "Lower Hand" : "Raise Hand"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMoreMenuOpen((v) => !v)}
          className="flex h-[28px] flex-1 items-center justify-center rounded-[7px] bg-[#2C2D30] px-2 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#383A3E]"
        >
          More
        </button>

        {moreMenuOpen && (
          <div className="absolute bottom-[50px] right-3 z-50 w-[210px] rounded-[9px] border border-[#2F3134] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
            <button
              type="button"
              onClick={() => {
                onCopyInvite?.();
                setMoreMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
            >
              <Copy className="h-3.5 w-3.5 text-[#999CA1]" />
              <span>Copy Invite Link</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCopyMeetingId?.();
                setMoreMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
            >
              <Copy className="h-3.5 w-3.5 text-[#999CA1]" />
              <span>Copy Meeting ID</span>
            </button>
            {isHostViewer && (
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenHostTools?.();
                }}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
              >
                <span>Open Host tools...</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
