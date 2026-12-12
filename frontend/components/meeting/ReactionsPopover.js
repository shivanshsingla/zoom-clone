"use client";

import { useState } from "react";

const PRIMARY_REACTIONS = [
  { emoji: "👏", label: "Clapping" },
  { emoji: "👍", label: "Thumbs up" },
  { emoji: "😂", label: "Laughing" },
  { emoji: "😮", label: "Surprised" },
  { emoji: "❤️", label: "Heart" },
  { emoji: "🎉", label: "Celebration" },
];

const EXTRA_REACTIONS = [
  { emoji: "🙌", label: "Raising hands" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "💯", label: "100" },
  { emoji: "🥳", label: "Partying" },
  { emoji: "🙏", label: "Thank you" },
  { emoji: "👋", label: "Wave" },
];

const STATUS_ACTIONS = [
  { id: "yes", label: "Yes", render: () => <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1FC66B] text-[10px] font-bold text-[#080808]">✓</span> },
  { id: "no", label: "No", render: () => <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#E5485D] text-[10px] font-bold text-white">✕</span> },
  { id: "slow_down", label: "Slow down", render: () => <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#686C73] text-[10px] font-bold text-white">«</span> },
  { id: "speed_up", label: "Speed up", render: () => <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0B6FE8] text-[10px] font-bold text-white">»</span> },
  { id: "coffee", label: "Coffee break", render: () => <span className="text-[14px]">☕</span> },
];

export function ReactionsPopover({
  handRaised = false,
  statusBadge = null,
  onSendReaction,
  onToggleRaiseHand,
  onSetStatusBadge,
  onClose,
}) {
  const [showMore, setShowMore] = useState(false);

  return (
    <div
      role="dialog"
      aria-label="Reactions menu"
      className="w-[264px] rounded-[12px] border border-[#2E3033] bg-[#141517] p-2.5 text-[#F5F5F5] shadow-2xl"
    >
      {/* Row 1: Quick Emojis + More */}
      <div className="flex items-center justify-between gap-1 px-0.5">
        {PRIMARY_REACTIONS.map((item) => (
          <button
            key={item.emoji}
            type="button"
            title={item.label}
            aria-label={item.label}
            onClick={() => {
              onSendReaction?.(item.emoji);
              onClose?.();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-[7px] text-[19px] transition-colors hover:bg-[#26282C]"
          >
            {item.emoji}
          </button>
        ))}
        <button
          type="button"
          title="More reactions"
          aria-label="More reactions"
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
          className={`flex h-8 w-8 items-center justify-center rounded-[7px] text-[14px] text-[#CBD0D6] transition-colors ${
            showMore ? "bg-[#2C2E32] text-white" : "hover:bg-[#26282C]"
          }`}
        >
          •••
        </button>
      </div>

      {showMore && (
        <div className="mt-1.5 flex items-center justify-between gap-1 rounded-[8px] bg-[#1C1D20] px-1 py-1">
          {EXTRA_REACTIONS.map((item) => (
            <button
              key={item.emoji}
              type="button"
              title={item.label}
              aria-label={item.label}
              onClick={() => {
                onSendReaction?.(item.emoji);
                onClose?.();
              }}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[16px] hover:bg-[#2B2D31]"
            >
              {item.emoji}
            </button>
          ))}
        </div>
      )}

      {/* Row 2: Persistent Status Icons (Yes / No / Slow down / Speed up / Coffee break) */}
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {STATUS_ACTIONS.map((item) => {
          const active = statusBadge === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={active}
              onClick={() => {
                onSetStatusBadge?.(active ? null : item.id);
                onClose?.();
              }}
              className={`flex h-[32px] items-center justify-center rounded-[6px] transition-colors ${
                active
                  ? "bg-[#0B6FE8]/25 ring-1 ring-[#0B6FE8]"
                  : "bg-[#242629] hover:bg-[#303236]"
              }`}
            >
              {item.render()}
            </button>
          );
        })}
      </div>

      {/* Row 3: Raise Hand / Lower Hand */}
      <button
        type="button"
        onClick={() => {
          onToggleRaiseHand?.();
          onClose?.();
        }}
        className={`mt-2 flex h-[32px] w-full items-center justify-center gap-1.5 rounded-[6px] text-[12px] font-medium transition-colors ${
          handRaised
            ? "bg-[#0B6FE8] text-white hover:bg-[#0A62CE]"
            : "bg-[#242629] text-[#F5F5F5] hover:bg-[#303236]"
        }`}
      >
        <span aria-hidden="true">✋</span>
        <span>{handRaised ? "Lower Hand" : "Raise Hand"}</span>
      </button>

      {/* Row 4: Be right back */}
      <button
        type="button"
        onClick={() => {
          onSetStatusBadge?.(statusBadge === "brb" ? null : "brb");
          onClose?.();
        }}
        className={`mt-1.5 flex h-[32px] w-full items-center justify-center gap-1.5 rounded-[6px] text-[12px] font-medium transition-colors ${
          statusBadge === "brb"
            ? "bg-[#0B6FE8] text-white hover:bg-[#0A62CE]"
            : "bg-[#242629] text-[#F5F5F5] hover:bg-[#303236]"
        }`}
      >
        <span aria-hidden="true">⏳</span>
        <span>{statusBadge === "brb" ? "I'm Back" : "Be right back"}</span>
      </button>
    </div>
  );
}
