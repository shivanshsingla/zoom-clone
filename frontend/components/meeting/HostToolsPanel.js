"use client";

import { useState } from "react";
import {
  Captions,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  MessageSquare,
  Mic,
  MonitorUp,
  Sparkles,
  UserPen,
  Video,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

function ZoomSwitch({ checked, disabled = false, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full transition-colors ${
        disabled
          ? "cursor-not-allowed bg-[#333538] opacity-55"
          : checked
          ? "bg-[#0B6FE8]"
          : "bg-[#4B4D52]"
      }`}
    >
      <span
        className={`inline-block h-[14px] w-[14px] transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-[16px]" : "translate-x-[2px]"
        }`}
      />
    </button>
  );
}

export function HostToolsPanel({
  isOpen,
  permissions = {},
  waitingCount = 0,
  onClose,
  onUpdatePermissions,
  onTurnAllOff,
  onMuteAll,
  onAdmitAll,
  onOpenShareDialog,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sharePermsOpen, setSharePermsOpen] = useState(false);
  const { showToast } = useToast();

  if (!isOpen) return null;

  const notifyUnavailable = (feature) => {
    showToast(`${feature} is unavailable in this web prototype.`, { type: "info" });
  };

  return (
    <aside
      aria-label="Host tools"
      className="fixed bottom-[58px] right-2 top-[40px] z-40 flex w-[310px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[10px] border border-[#2C2E31] bg-[#202123] text-[#F5F5F5] shadow-2xl lg:static lg:inset-auto lg:h-full lg:w-[29.5vw] lg:min-w-[290px] lg:max-w-[385px]"
    >
      {/* Header matching Screenshot 5 */}
      <div className="flex h-[44px] shrink-0 items-center justify-between px-3.5">
        <span className="w-12" />
        <h2 className="text-[13.5px] font-semibold text-[#F5F5F5]">Host tools</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => notifyUnavailable("Floating panel pop-out")}
            title="Pop out (unavailable in web browser)"
            aria-label="Pop out unavailable"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close host tools panel"
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#999CA1] hover:bg-white/10 hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 pb-4 pt-1 text-[12.5px]">
        {/* Section 1: Meeting controls */}
        <div className="pb-3">
          <div className="mb-2 text-[11.5px] font-medium text-[#999CA1]">
            Meeting controls
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2">
              <span className="text-[#F5F5F5]">Waiting room</span>
              {waitingCount > 0 && (
                <span className="rounded-full bg-[#0B6FE8] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {waitingCount}
                </span>
              )}
            </div>
            <ZoomSwitch
              label="Waiting room"
              checked={permissions.waiting_room_enabled}
              onChange={(val) => onUpdatePermissions?.({ waiting_room_enabled: val })}
            />
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-[#F5F5F5]">Lock meeting</span>
            <ZoomSwitch
              label="Lock meeting"
              checked={permissions.is_locked}
              onChange={(val) => onUpdatePermissions?.({ is_locked: val })}
            />
          </div>

          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-[6px] py-2 text-left text-[#F5F5F5] hover:bg-white/[0.04]"
          >
            <span>Advanced</span>
            <ChevronRight
              className={`h-4 w-4 text-[#999CA1] transition-transform ${
                advancedOpen ? "rotate-90" : ""
              }`}
            />
          </button>

          {advancedOpen && (
            <div className="mt-1 space-y-1.5 rounded-[7px] border border-[#2E3033] bg-[#18191B] p-2.5 text-[12px]">
              <button
                type="button"
                onClick={onMuteAll}
                className="flex w-full items-center justify-between rounded-[5px] bg-[#26282B] px-2.5 py-1.5 text-left hover:bg-[#323438]"
              >
                <span>Mute all active participants</span>
              </button>
              {waitingCount > 0 && (
                <button
                  type="button"
                  onClick={onAdmitAll}
                  className="flex w-full items-center justify-between rounded-[5px] bg-[#0B6FE8] px-2.5 py-1.5 text-left text-white hover:bg-[#0A62CE]"
                >
                  <span>Admit all waiting ({waitingCount})</span>
                </button>
              )}
              <p className="text-[11px] leading-snug text-[#7D8086]">
                Note: In this browser-mesh architecture, mic/video restrictions are coordinated via server signaling and honored by the official client.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-[#2E3033] py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-[#999CA1]">
              Participant permissions
            </span>
            <button
              type="button"
              onClick={onTurnAllOff}
              className="rounded-[6px] border border-[#44464A] px-2.5 py-0.5 text-[11px] font-medium text-[#E5E7EB] transition-colors hover:bg-white/10"
            >
              Turn all off
            </button>
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2.5 text-[#F5F5F5]">
              <Mic className="h-[15px] w-[15px] text-[#B8BBC0]" />
              <span>Unmute self</span>
            </div>
            <ZoomSwitch
              label="Allow participants to unmute self"
              checked={permissions.allow_participant_unmute !== false}
              onChange={(val) => onUpdatePermissions?.({ allow_participant_unmute: val })}
            />
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2.5 text-[#F5F5F5]">
              <Video className="h-[15px] w-[15px] text-[#B8BBC0]" />
              <span>Start video</span>
            </div>
            <ZoomSwitch
              label="Allow participants to start video"
              checked={permissions.allow_participant_video !== false}
              onChange={(val) => onUpdatePermissions?.({ allow_participant_video: val })}
            />
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2.5 text-[#F5F5F5]">
              <MessageSquare className="h-[15px] w-[15px] text-[#B8BBC0]" />
              <span>Chat</span>
            </div>
            <ZoomSwitch
              label="Allow participants to chat"
              checked={permissions.allow_participant_chat !== false}
              onChange={(val) => onUpdatePermissions?.({ allow_participant_chat: val })}
            />
          </div>

          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2.5 text-[#F5F5F5]">
              <UserPen className="h-[15px] w-[15px] text-[#B8BBC0]" />
              <span>Rename self</span>
            </div>
            <ZoomSwitch
              label="Allow participants to rename self"
              checked={permissions.allow_participant_rename !== false}
              onChange={(val) => onUpdatePermissions?.({ allow_participant_rename: val })}
            />
          </div>

          {/* Clearly marked unavailable feature (no fake working toggle) */}
          <div
            className="flex items-center justify-between py-2 opacity-60"
            title="Unavailable in this web prototype"
          >
            <div className="flex items-center gap-2 text-[#B8BBC0]">
              <Globe className="h-[15px] w-[15px]" />
              <span>Update meeting language</span>
            </div>
            <ZoomSwitch
              label="Update meeting language unavailable"
              checked={false}
              disabled
            />
          </div>
        </div>

        {/* Section 3: AI / Share / My Notes / Captions */}
        <div className="space-y-0.5 border-t border-[#2E3033] pt-2">
          <button
            type="button"
            onClick={() => notifyUnavailable("Zoom AI Companion")}
            className="flex w-full items-center justify-between rounded-[6px] py-2 text-left text-[#999CA1] hover:bg-white/[0.04]"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles className="h-[15px] w-[15px]" />
              <span>Zoom AI</span>
            </span>
            <span className="flex items-center gap-1 text-[10.5px] text-[#7D8086]">
              <span>Unavailable</span>
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>

          <div>
            <button
              type="button"
              onClick={() => setSharePermsOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-[6px] py-2 text-left text-[#F5F5F5] hover:bg-white/[0.04]"
            >
              <span className="flex items-center gap-2.5">
                <MonitorUp className="h-[15px] w-[15px] text-[#B8BBC0]" />
                <span>Share</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-[#999CA1] transition-transform ${
                  sharePermsOpen ? "rotate-90" : ""
                }`}
              />
            </button>

            {sharePermsOpen && (
              <div className="mt-1 space-y-2 rounded-[7px] border border-[#2E3033] bg-[#18191B] p-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#E5E7EB]">Participants can share</span>
                  <ZoomSwitch
                    label="Allow participants to share screen"
                    checked={permissions.allow_participant_share !== false}
                    onChange={(val) =>
                      onUpdatePermissions?.({ allow_participant_share: val })
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenShareDialog}
                  className="w-full rounded-[5px] bg-[#26282B] px-2.5 py-1.5 text-left text-[#F5F5F5] hover:bg-[#323438]"
                >
                  Open Share Screen dialog...
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => notifyUnavailable("My Notes")}
            className="flex w-full items-center justify-between rounded-[6px] py-2 text-left text-[#999CA1] hover:bg-white/[0.04]"
          >
            <span className="flex items-center gap-2.5">
              <FileText className="h-[15px] w-[15px]" />
              <span>My Notes</span>
            </span>
            <span className="flex items-center gap-1 text-[10.5px] text-[#7D8086]">
              <span>Unavailable</span>
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => notifyUnavailable("Automated Captions")}
            className="flex w-full items-center justify-between rounded-[6px] py-2 text-left text-[#999CA1] hover:bg-white/[0.04]"
          >
            <span className="flex items-center gap-2.5">
              <Captions className="h-[15px] w-[15px]" />
              <span>Captions</span>
            </span>
            <span className="flex items-center gap-1 text-[10.5px] text-[#7D8086]">
              <span>Unavailable</span>
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
