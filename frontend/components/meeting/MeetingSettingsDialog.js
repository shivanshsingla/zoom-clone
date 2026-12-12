"use client";

import { useState } from "react";
import { Mic, Video } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export function MeetingSettingsDialog({
  isOpen,
  initialTab = "audio",
  onClose,
  audioDevices = [],
  speakerDevices = [],
  videoDevices = [],
  selectedAudioId = "",
  selectedSpeakerId = "",
  selectedVideoId = "",
  audioOn = false,
  videoOn = false,
  stopIncomingVideo = false,
  onSelectAudio,
  onSelectSpeaker,
  onSelectVideo,
  onToggleAudio,
  onToggleVideo,
  onToggleStopIncomingVideo,
}) {
  const [tab, setTab] = useState(initialTab);
  const sinkSupported =
    typeof HTMLMediaElement !== "undefined" &&
    typeof HTMLMediaElement.prototype.setSinkId === "function";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Meeting Settings"
      maxWidth="max-w-[500px]"
      dark
    >
      <div className="flex gap-2 border-b border-[#2F3134] pb-3 text-[12.5px]">
        <button
          type="button"
          onClick={() => setTab("audio")}
          className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 font-medium transition-colors ${
            tab === "audio"
              ? "bg-[#0B6FE8] text-white"
              : "bg-[#26282B] text-[#CBD0D6] hover:bg-[#323438]"
          }`}
        >
          <Mic className="h-3.5 w-3.5" />
          <span>Audio</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("video")}
          className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 font-medium transition-colors ${
            tab === "video"
              ? "bg-[#0B6FE8] text-white"
              : "bg-[#26282B] text-[#CBD0D6] hover:bg-[#323438]"
          }`}
        >
          <Video className="h-3.5 w-3.5" />
          <span>Video</span>
        </button>
      </div>

      {tab === "audio" ? (
        <div className="mt-4 space-y-4 text-[12.5px]">
          <div>
            <label className="block text-[11.5px] font-medium text-[#999CA1]">
              Microphone
            </label>
            <select
              value={selectedAudioId}
              onChange={(e) => onSelectAudio?.(e.target.value)}
              className="mt-1.5 h-[36px] w-full rounded-[7px] border border-[#35373A] bg-[#141517] px-2.5 text-[#F5F5F5] outline-none focus:border-[#0B6FE8]"
            >
              {audioDevices.length === 0 ? (
                <option value="">System Default Microphone</option>
              ) : (
                audioDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microphone ${idx + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[#999CA1]">
              Speaker
            </label>
            <select
              value={selectedSpeakerId}
              disabled={!sinkSupported || speakerDevices.length === 0}
              onChange={(e) => onSelectSpeaker?.(e.target.value)}
              className="mt-1.5 h-[36px] w-full rounded-[7px] border border-[#35373A] bg-[#141517] px-2.5 text-[#F5F5F5] outline-none focus:border-[#0B6FE8] disabled:opacity-60"
            >
              {!sinkSupported || speakerDevices.length === 0 ? (
                <option value="">Browser Default Speaker Output</option>
              ) : (
                speakerDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Speaker ${idx + 1}`}
                  </option>
                ))
              )}
            </select>
            {!sinkSupported && (
              <p className="mt-1 text-[11px] text-[#7D8086]">
                Speaker selection is controlled by your OS/browser output in this browser.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-[#2E3033] bg-[#18191B] px-3 py-2.5">
            <div>
              <div className="font-medium text-[#F5F5F5]">Microphone Status</div>
              <div className="text-[11px] text-[#999CA1]">
                {audioOn ? "Transmitting microphone audio" : "Microphone muted"}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAudio}
              className="rounded-[7px] bg-[#282A2E] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F5] hover:bg-[#34373C]"
            >
              {audioOn ? "Mute" : "Unmute"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4 text-[12.5px]">
          <div>
            <label className="block text-[11.5px] font-medium text-[#999CA1]">
              Camera
            </label>
            <select
              value={selectedVideoId}
              onChange={(e) => onSelectVideo?.(e.target.value)}
              className="mt-1.5 h-[36px] w-full rounded-[7px] border border-[#35373A] bg-[#141517] px-2.5 text-[#F5F5F5] outline-none focus:border-[#0B6FE8]"
            >
              {videoDevices.length === 0 ? (
                <option value="">System Default Camera</option>
              ) : (
                videoDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-[#2E3033] bg-[#18191B] px-3 py-2.5">
            <div>
              <div className="font-medium text-[#F5F5F5]">Camera Hardware</div>
              <div className="text-[11px] text-[#999CA1]">
                {videoOn
                  ? "Camera active and streaming"
                  : "Camera stopped (physical hardware released)"}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleVideo}
              className="rounded-[7px] bg-[#282A2E] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F5] hover:bg-[#34373C]"
            >
              {videoOn ? "Stop Video" : "Start Video"}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-[#2E3033] bg-[#18191B] px-3 py-2.5">
            <div>
              <div className="font-medium text-[#F5F5F5]">Stop Incoming Video</div>
              <div className="text-[11px] text-[#999CA1]">
                Hides incoming remote video locally without stopping audio.
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleStopIncomingVideo}
              className={`rounded-[7px] px-3 py-1.5 text-[12px] font-medium ${
                stopIncomingVideo
                  ? "bg-[#0B6FE8] text-white"
                  : "bg-[#282A2E] text-[#F5F5F5] hover:bg-[#34373C]"
              }`}
            >
              {stopIncomingVideo ? "Resume" : "Stop"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
