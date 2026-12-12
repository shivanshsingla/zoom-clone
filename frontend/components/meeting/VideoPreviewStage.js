"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronUp,
  Image as ImageIcon,
  Mic,
  MicOff,
  User,
  Video,
  VideoOff,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

export function VideoPreviewStage({
  stream,
  audioOn,
  videoOn,
  permissionState,
  permissionError,
  audioDevices,
  videoDevices,
  selectedAudioId,
  selectedVideoId,
  onToggleAudio,
  onToggleVideo,
  onSelectAudio,
  onSelectVideo,
}) {
  const videoRef = useRef(null);
  const { showToast } = useToast();
  const [deviceMenu, setDeviceMenu] = useState(null); // "audio" | "video" | null

  const hasVideoTrack = Boolean(stream && stream.getVideoTracks().length > 0 && videoOn);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream && hasVideoTrack) {
      el.srcObject = stream;
    } else {
      el.srcObject = null;
    }
  }, [stream, hasVideoTrack]);

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[12px] bg-[#252525] shadow-sm">
      {/* Live Mirrored Local Video */}
      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover"
        />
      ) : (
        /* Centered Silhouette Fallback (#4B4B4B) matching prejoin.png */
        <div className="flex h-full w-full items-center justify-center">
          <div className="flex h-[128px] w-[128px] items-center justify-center rounded-[18px] bg-[#4b4b4b]">
            <User className="h-16 w-16 text-[#252525]" strokeWidth={1.8} />
          </div>
        </div>
      )}

      {/* Top Permission Warning Pill matching prejoin.png */}
      {permissionState === "denied" && (
        <div className="absolute left-3 right-3 top-3 flex items-center justify-center">
          <div className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#0a0a0a]/90 px-3.5 py-2.5 text-[12px] text-white">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#f59e0b]" />
            <span>
              {permissionError ||
                "Enable camera access in your browser's address bar and refresh the page."}
            </span>
            <button
              type="button"
              onClick={() =>
                showToast(
                  "Click the camera icon in your browser address bar to allow camera & microphone, or click Join to continue without camera.",
                  { type: "info", duration: 4500 }
                )
              }
              className="shrink-0 font-medium text-[#3b82f6] hover:underline"
            >
              Learn more
            </button>
          </div>
        </div>
      )}

      {/* Bottom-Center Floating Media Controls (#0A0A0A) matching prejoin.png */}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[10px] bg-[#0a0a0a]/90 px-2.5 py-1.5 text-white">
        {/* Audio Toggle + Device Picker */}
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={onToggleAudio}
            className="flex min-w-[54px] flex-col items-center gap-0.5 rounded-[8px] px-2 py-1 hover:bg-white/10"
          >
            {audioOn ? (
              <Mic className="h-[18px] w-[18px] text-white" />
            ) : (
              <MicOff className="h-[18px] w-[18px] text-[#f15b5b]" />
            )}
            <span className="text-[11px] font-medium text-white">
              {audioOn ? "Mute" : "Unmute"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDeviceMenu((m) => (m === "audio" ? null : "audio"))}
            aria-label="Select microphone"
            className="self-start rounded p-0.5 text-[#939ba4] hover:bg-white/10 hover:text-white"
          >
            <ChevronUp className="h-3 w-3" />
          </button>

          {deviceMenu === "audio" && (
            <div className="absolute bottom-full left-0 z-20 mb-2 w-[230px] rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] text-white shadow-lg">
              <div className="px-2 py-1 text-[11px] font-semibold text-[#939ba4]">
                Select a Microphone
              </div>
              {audioDevices.length === 0 ? (
                <div className="px-2 py-1.5 text-[#939ba4]">Default microphone</div>
              ) : (
                audioDevices.map((d, idx) => (
                  <button
                    key={d.deviceId || idx}
                    type="button"
                    onClick={() => {
                      onSelectAudio(d.deviceId);
                      setDeviceMenu(null);
                    }}
                    className={`block w-full truncate rounded-[6px] px-2 py-1.5 text-left hover:bg-white/10 ${
                      selectedAudioId === d.deviceId ? "font-semibold text-[#4d9cff]" : ""
                    }`}
                  >
                    {d.label || `Microphone ${idx + 1}`}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="mx-1 h-7 w-[1px] bg-white/15" />

        {/* Video Toggle + Device Picker */}
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={onToggleVideo}
            className="relative flex min-w-[64px] flex-col items-center gap-0.5 rounded-[8px] px-2 py-1 hover:bg-white/10"
          >
            <div className="relative">
              {hasVideoTrack ? (
                <Video className="h-[18px] w-[18px] text-white" />
              ) : (
                <VideoOff className="h-[18px] w-[18px] text-white" />
              )}
              {permissionState === "denied" && (
                <AlertTriangle className="absolute -right-2.5 -top-1 h-3 w-3 text-[#f15b5b]" />
              )}
            </div>
            <span className="text-[11px] font-medium text-white">
              {hasVideoTrack ? "Stop Video" : "Start Video"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDeviceMenu((m) => (m === "video" ? null : "video"))}
            aria-label="Select camera"
            className="self-start rounded p-0.5 text-[#939ba4] hover:bg-white/10 hover:text-white"
          >
            <ChevronUp className="h-3 w-3" />
          </button>

          {deviceMenu === "video" && (
            <div className="absolute bottom-full left-0 z-20 mb-2 w-[230px] rounded-[10px] border border-[#35373a] bg-[#1e1f21] p-1.5 text-[12px] text-white shadow-lg">
              <div className="px-2 py-1 text-[11px] font-semibold text-[#939ba4]">
                Select a Camera
              </div>
              {videoDevices.length === 0 ? (
                <div className="px-2 py-1.5 text-[#939ba4]">Default camera</div>
              ) : (
                videoDevices.map((d, idx) => (
                  <button
                    key={d.deviceId || idx}
                    type="button"
                    onClick={() => {
                      onSelectVideo(d.deviceId);
                      setDeviceMenu(null);
                    }}
                    className={`block w-full truncate rounded-[6px] px-2 py-1.5 text-left hover:bg-white/10 ${
                      selectedVideoId === d.deviceId ? "font-semibold text-[#4d9cff]" : ""
                    }`}
                  >
                    {d.label || `Camera ${idx + 1}`}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Backgrounds Pill (#0A0A0A) matching prejoin.png */}
      <button
        type="button"
        onClick={() =>
          showToast("Virtual Backgrounds placeholder — real camera video is active.", {
            type: "info",
          })
        }
        className="absolute bottom-3 right-3 inline-flex h-[32px] items-center gap-1.5 rounded-[8px] bg-[#0a0a0a]/90 px-3 text-[12px] font-medium text-white hover:bg-black"
      >
        <ImageIcon className="h-3.5 w-3.5" />
        <span>Backgrounds</span>
      </button>
    </div>
  );
}
