"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  SendHorizontal,
  Smile,
  Type,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

const QUICK_CHAT_EMOJIS = ["👍", "👏", "❤️", "😂", "🎉", "🔥", "💯", "👋", "🙌", "😮"];

export function MeetingChatPanel({
  isOpen,
  meetingTitle,
  messages,
  participants,
  localParticipantId,
  isHost,
  chatAllowed = true,
  onClose,
  onSendMessage,
  onClearLocalMessages,
}) {
  const [draft, setDraft] = useState("");
  const [recipientId, setRecipientId] = useState("all"); // "all" | participantId
  const [recipientOpen, setRecipientOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const listRef = useRef(null);
  const textareaRef = useRef(null);
  const panelRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!isOpen) return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (!recipientOpen && !emojiOpen && !moreOpen) return;
    const onPointerDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setRecipientOpen(false);
        setEmojiOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [recipientOpen, emojiOpen, moreOpen]);

  if (!isOpen) return null;

  const canSend = isHost || chatAllowed;
  const peers = participants.filter((p) => p.id !== localParticipantId && !p.isLocal);
  const selectedPeer =
    recipientId === "all" ? null : peers.find((p) => p.id === recipientId) || null;
  const activeRecipientId = selectedPeer ? selectedPeer.id : null;
  const recipientLabel = selectedPeer ? selectedPeer.name : "Meeting Group Chat";

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (!canSend || !draft.trim()) return;
    const ok = onSendMessage?.({
      text: draft.trim(),
      targetParticipantId: activeRecipientId,
    });
    if (ok) {
      setDraft("");
      setEmojiOpen(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const insertEmoji = (emoji) => {
    const input = textareaRef.current;
    if (!input) {
      setDraft((prev) => `${prev}${emoji}`);
      setEmojiOpen(false);
      return;
    }
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    setDraft(next);
    setEmojiOpen(false);
    setTimeout(() => {
      input.focus();
      const pos = start + emoji.length;
      input.setSelectionRange?.(pos, pos);
    }, 0);
  };

  return (
    <aside
      ref={panelRef}
      aria-label="In-meeting chat"
      className="fixed bottom-[58px] right-2 top-[40px] z-40 flex w-[310px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[10px] border border-[#2C2E31] bg-[#202123] text-[#F5F5F5] shadow-2xl lg:static lg:inset-auto lg:h-full lg:w-[29.5vw] lg:min-w-[290px] lg:max-w-[385px]"
    >
      {/* Header matching Screenshot 3 */}
      <div className="flex h-[44px] shrink-0 items-center justify-between gap-2 px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <MessageSquare className="h-[15px] w-[15px] shrink-0 text-[#999CA1]" />
          <h2 className="truncate text-[13px] font-semibold text-[#F5F5F5]">
            {meetingTitle || "Zoom Meeting"}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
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
            aria-label="Close chat panel"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Honest Session Notice (matching top text area of Screenshot 3 without claiming Team Chat sync) */}
      <div className="px-6 pt-2 text-center text-[11px] leading-snug text-[#7D8086]">
        Messages sent in &ldquo;Meeting Group Chat&rdquo; appear live only for participants in this meeting session.
      </div>

      {/* Scrollable Clean Message Feed */}
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-[12.5px]">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[12px] text-[#7D8086]">
            No messages in this session yet.
          </div>
        ) : (
          messages.map((msg) => {
            const isSelf = msg.senderId === localParticipantId;
            return (
              <div key={msg.id} className="space-y-0.5">
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-[#F5F5F5]">
                      {isSelf ? "You" : msg.sender}
                    </span>
                    <span className="text-[#999CA1]"> to </span>
                    <span
                      className={
                        msg.isPrivate ? "font-medium text-[#E5485D]" : "font-medium text-[#60A5FA]"
                      }
                    >
                      {msg.isPrivate
                        ? msg.targetId === localParticipantId
                          ? "You (Direct Message)"
                          : `${msg.targetName || "Participant"} (Direct Message)`
                        : "Everyone"}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10.5px] text-[#7D8086]">{msg.time}</span>
                </div>
                <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[#E5E7EB]">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Composer Matching Screenshot 3 */}
      <div className="relative shrink-0 bg-[#202123]">
        {/* Who can see your messages strip */}
        <div className="flex items-center justify-center gap-1.5 bg-[#2A2B2E] px-3 py-1.5 text-[11px] text-[#999CA1]">
          <Lock className="h-3 w-3 text-[#60A5FA]" />
          <span>Who can see your messages?</span>
        </div>

        {!canSend && (
          <div className="border-b border-[#2C2E31] bg-[#E5485D]/10 px-3 py-1.5 text-center text-[11px] text-[#F87171]">
            Chat has been disabled by the host.
          </div>
        )}

        <form onSubmit={handleSubmit} className="px-3 pt-2.5 pb-2.5">
          {/* Recipient Selector Row */}
          <div className="relative flex items-center gap-1.5 text-[11.5px]">
            <span className="text-[#999CA1]">to:</span>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => setRecipientOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-[#0B6FE8] px-2.5 py-[2px] text-[11.5px] font-medium text-white transition-colors hover:bg-[#0A62CE] disabled:opacity-50"
            >
              <span className="max-w-[180px] truncate">{recipientLabel}</span>
              {peers.length > 0 && <ChevronDown className="h-3 w-3" />}
            </button>

            {recipientOpen && (
              <div className="absolute bottom-[28px] left-5 z-50 w-[220px] rounded-[8px] border border-[#2F3134] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setRecipientId("all");
                    setRecipientOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C] ${
                    recipientId === "all" ? "font-semibold text-[#60A5FA]" : ""
                  }`}
                >
                  <span>Meeting Group Chat</span>
                </button>
                {peers.map((peer) => (
                  <button
                    key={peer.id}
                    type="button"
                    onClick={() => {
                      setRecipientId(peer.id);
                      setRecipientOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C] ${
                      recipientId === peer.id ? "font-semibold text-[#60A5FA]" : ""
                    }`}
                  >
                    <span className="truncate">{peer.name} (Direct Message)</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Multiline Input */}
          <textarea
            ref={textareaRef}
            rows={2}
            maxLength={1000}
            disabled={!canSend}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={canSend ? "Type message here ..." : "Chat disabled by host"}
            className="mt-2 w-full resize-none bg-transparent text-[12.5px] text-[#F5F5F5] outline-none placeholder:text-[#7D8086] disabled:cursor-not-allowed disabled:opacity-50"
          />

          {/* Composer Action Icons & Send Button */}
          <div className="relative mt-1 flex items-center justify-between pt-1">
            <div className="flex items-center gap-1 text-[#999CA1]">
              <button
                type="button"
                onClick={() =>
                  showToast("Rich text formatting is unavailable in this prototype.", {
                    type: "info",
                  })
                }
                title="Formatting (unavailable in prototype)"
                aria-label="Formatting unavailable"
                className="rounded p-1 hover:bg-white/10 hover:text-[#F5F5F5]"
              >
                <Type className="h-[15px] w-[15px]" />
              </button>
              <button
                type="button"
                onClick={() =>
                  showToast("File attachments are unavailable in this prototype.", {
                    type: "info",
                  })
                }
                title="Attach file (unavailable in prototype)"
                aria-label="Attachment unavailable"
                className="rounded p-1 hover:bg-white/10 hover:text-[#F5F5F5]"
              >
                <Paperclip className="h-[15px] w-[15px]" />
              </button>
              <button
                type="button"
                disabled={!canSend}
                onClick={() => setEmojiOpen((v) => !v)}
                title="Insert emoji"
                aria-label="Insert emoji"
                className="rounded p-1 hover:bg-white/10 hover:text-[#F5F5F5] disabled:opacity-40"
              >
                <Smile className="h-[15px] w-[15px]" />
              </button>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                title="More chat options"
                aria-label="More chat options"
                className="rounded p-1 hover:bg-white/10 hover:text-[#F5F5F5]"
              >
                <MoreHorizontal className="h-[15px] w-[15px]" />
              </button>

              {emojiOpen && (
                <div className="absolute bottom-[34px] left-0 z-50 flex flex-wrap gap-1 rounded-[8px] border border-[#2F3134] bg-[#161719] p-2 shadow-2xl">
                  {QUICK_CHAT_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => insertEmoji(em)}
                      className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#26282C] text-[15px]"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {moreOpen && (
                <div className="absolute bottom-[34px] left-12 z-50 w-[160px] rounded-[8px] border border-[#2F3134] bg-[#161719] p-1 text-[12px] text-[#F5F5F5] shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      onClearLocalMessages?.();
                      setMoreOpen(false);
                    }}
                    className="w-full rounded-[5px] px-2.5 py-1.5 text-left hover:bg-[#26282C]"
                  >
                    Clear local messages
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSend || !draft.trim()}
              aria-label="Send message"
              className={`flex h-[28px] w-[28px] items-center justify-center rounded-[7px] transition-colors ${
                canSend && draft.trim()
                  ? "bg-[#0B6FE8] text-white hover:bg-[#0A62CE]"
                  : "bg-[#2C2D30] text-[#5F6268] cursor-not-allowed"
              }`}
            >
              <SendHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
