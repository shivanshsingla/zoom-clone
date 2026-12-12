"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, ChevronLeft, RefreshCw, Send, Volume2, X } from "lucide-react";
import { MeetingHeader } from "@/components/meeting/MeetingHeader";
import { VideoGrid } from "@/components/meeting/VideoGrid";
import { MeetingToolbar } from "@/components/meeting/MeetingToolbar";
import { ParticipantsSidebar } from "@/components/meeting/ParticipantsSidebar";
import { InviteDialog } from "@/components/meeting/InviteDialog";
import { EndMeetingDialog } from "@/components/meeting/EndMeetingDialog";
import { useMediaDevices } from "@/hooks/useMediaDevices";
import { useMeetingSocket } from "@/hooks/useMeetingSocket";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useToast } from "@/hooks/useToast";
import {
  endMeetingByCode,
  getIceServers,
  getMeetingByCode,
  leaveMeetingByCode,
} from "@/lib/api";
import {
  clearHostToken,
  clearParticipantSession,
  getHostToken,
  getParticipantSession,
} from "@/lib/credentials";

export default function LiveMeetingRoomPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();

  const rawCode = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [session] = useState(() => getParticipantSession(rawCode));
  const [meeting, setMeeting] = useState(null);
  const [iceServers, setIceServers] = useState([{ urls: "stun:stun.l.google.com:19302" }]);
  const [roomPeers, setRoomPeers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [layoutMode, setLayoutMode] = useState("gallery");
  const [participantsOpen, setParticipantsOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [reactionBurst, setReactionBurst] = useState(null);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const sendMessageRef = useRef(null);
  const webrtcRef = useRef(null);
  const closeSocketRef = useRef(null);
  const reactionTimerRef = useRef(null);

  const media = useMediaDevices({
    initialAudioOn: session ? session.audioOn : false,
    initialVideoOn: session ? session.videoOn : false,
    autoRequest: Boolean(session),
  });

  // Redirect direct unauthenticated room navigation without a session to prejoin
  useEffect(() => {
    if (!session) {
      router.replace(`/meeting/${rawCode}/prejoin`);
    }
  }, [session, rawCode, router]);

  // Load meeting metadata & ICE servers once on mount
  useEffect(() => {
    if (!session || !rawCode) return;
    const controller = new AbortController();

    Promise.all([
      getMeetingByCode(rawCode),
      getIceServers(rawCode, { signal: controller.signal }).catch(() => null),
    ])
      .then(([m, iceRes]) => {
        if (controller.signal.aborted) return;
        if (m.backend_status === "completed" || m.backend_status === "cancelled") {
          media.stopAllTracks();
          clearParticipantSession(rawCode);
          showToast("This meeting has ended.", { type: "info" });
          router.replace("/");
          return;
        }
        if (iceRes?.ice_servers?.length) {
          setIceServers(iceRes.ice_servers);
        }
        setMeeting(m);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
          setParticipantsOpen(false);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setErrorMsg(err?.message || "Unable to load meeting.");
        setLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawCode, Boolean(session)]);

  useEffect(() => {
    if (!meeting) return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [meeting]);

  const handleSocketMessage = useCallback(
    (msg) => {
      if (!msg?.type) return;

      if (msg.type === "authenticated") {
        if (Array.isArray(msg.ice_servers) && msg.ice_servers.length > 0) {
          setIceServers(msg.ice_servers);
        }
        return;
      }

      if (msg.type === "room_state") {
        const list = Array.isArray(msg.participants) ? msg.participants : [];
        setRoomPeers(list);
        webrtcRef.current?.syncPeers(list.map((p) => p.participant_id));
        return;
      }

      if (msg.type === "participant_joined" && msg.participant) {
        const incoming = msg.participant;
        setRoomPeers((prev) => {
          const exists = prev.some((p) => p.participant_id === incoming.participant_id);
          if (exists) {
            return prev.map((p) =>
              p.participant_id === incoming.participant_id ? incoming : p
            );
          }
          return [...prev, incoming];
        });
        webrtcRef.current?.ensurePeer(incoming.participant_id);
        return;
      }

      if (msg.type === "participant_left") {
        const pid = msg.participant_id;
        setRoomPeers((prev) => prev.filter((p) => p.participant_id !== pid));
        webrtcRef.current?.removePeer(pid);
        return;
      }

      if (msg.type === "offer" || msg.type === "answer" || msg.type === "ice_candidate") {
        webrtcRef.current?.handleSignalingMessage(msg);
        return;
      }

      if (msg.type === "media_state") {
        setRoomPeers((prev) =>
          prev.map((p) =>
            p.participant_id === msg.participant_id
              ? { ...p, audio_on: msg.audio_on, video_on: msg.video_on }
              : p
          )
        );
        return;
      }

      if (msg.type === "screen_share_state") {
        setRoomPeers((prev) =>
          prev.map((p) =>
            p.participant_id === msg.participant_id
              ? { ...p, screen_sharing: msg.screen_sharing }
              : p
          )
        );
        return;
      }

      if (msg.type === "force_mute") {
        media.forceMuteAudio();
        showToast(msg.reason || "Host muted all participants.", { type: "info" });
        return;
      }

      if (msg.type === "participant_removed") {
        closeSocketRef.current?.(1000, "Removed by host");
        webrtcRef.current?.closeAllPeers();
        media.stopAllTracks();
        clearParticipantSession(rawCode);
        showToast(msg.reason || "You were removed from the meeting by the host.", {
          type: "error",
          duration: 5000,
        });
        router.replace("/");
        return;
      }

      if (msg.type === "meeting_ended") {
        closeSocketRef.current?.(1000, "Meeting ended");
        webrtcRef.current?.closeAllPeers();
        media.stopAllTracks();
        clearParticipantSession(rawCode);
        clearHostToken(rawCode);
        showToast(msg.reason || "The host ended this meeting.", {
          type: "info",
          duration: 4500,
        });
        router.replace("/meetings?tab=recent");
        return;
      }

      if (msg.type === "chat_message") {
        setChatMessages((prev) => [
          ...prev,
          {
            id: msg.id || `${Date.now()}-${Math.random()}`,
            sender: msg.sender_name,
            role: msg.sender_role,
            text: msg.text,
            time: msg.timestamp
              ? new Date(msg.timestamp).toLocaleTimeString("en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : "",
          },
        ]);
        return;
      }

      if (msg.type === "reaction") {
        setReactionBurst({ emoji: msg.emoji, sender: msg.display_name });
        if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = setTimeout(() => setReactionBurst(null), 2400);
        return;
      }

      if (msg.type === "error") {
        if (
          msg.code === "unauthorized" ||
          msg.code === "session_closed" ||
          msg.code === "meeting_ended"
        ) {
          closeSocketRef.current?.(1000, msg.code);
          webrtcRef.current?.closeAllPeers();
          media.stopAllTracks();
          clearParticipantSession(rawCode);
          showToast(msg.message || "Your meeting session is no longer active.", {
            type: "error",
          });
          router.replace(
            msg.code === "meeting_ended" ? "/" : `/meeting/${rawCode}/prejoin`
          );
        } else {
          showToast(msg.message || "Signaling error occurred.", { type: "error" });
        }
      }
    },
    [media, rawCode, router, showToast]
  );

  const socket = useMeetingSocket({
    meetingCode: rawCode,
    sessionToken: session?.session_token,
    initialAudioOn: media.audioOn,
    initialVideoOn: media.videoOn,
    enabled: Boolean(session && meeting),
    onMessage: handleSocketMessage,
  });

  useEffect(() => {
    sendMessageRef.current = socket.sendMessage;
    closeSocketRef.current = socket.closeSocket;
  }, [socket.sendMessage, socket.closeSocket]);

  const webrtc = useWebRTC({
    selfParticipantId: session?.participant_id,
    iceServers,
    localStream: media.stream,
    screenStream: media.screenStream,
    sendSignal: socket.sendMessage,
  });

  useEffect(() => {
    webrtcRef.current = webrtc;
  }, [webrtc]);

  // Expose read-only WebRTC stats collector for automated diagnostics (no tokens/secrets)
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__WEBRTC_DIAGNOSTICS__ = {
      collectStats: webrtc.collectStats,
      getPeerStates: () => webrtc.peerStates,
    };
    return () => {
      delete window.__WEBRTC_DIAGNOSTICS__;
    };
  }, [webrtc.collectStats, webrtc.peerStates]);

  // Synchronize screen sharing state when toggled or stopped via browser native Stop button
  const { connectionStatus: wsStatus, sendMessage: wsSendMessage } = socket;
  useEffect(() => {
    if (wsStatus !== "connected") return;
    wsSendMessage({
      type: "screen_share_state",
      screen_sharing: media.isSharing,
    });
  }, [media.isSharing, wsStatus, wsSendMessage]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#121619] text-[14px] text-[#939ba4]">
        Connecting to meeting room...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#121619] text-[14px] text-[#939ba4]">
        Redirecting to pre-join...
      </div>
    );
  }

  const isHost = session.role === "host" && Boolean(getHostToken(rawCode));

  const localParticipant = {
    id: session.participant_id,
    name: session.display_name,
    isLocal: true,
    isHost,
    audioOn: media.audioOn,
    videoOn: media.videoOn,
    screenSharing: media.isSharing,
    isSpeaking: media.isSpeaking,
    stream: media.stream,
  };

  const remoteParticipants = roomPeers
    .filter((p) => p.participant_id !== session.participant_id)
    .map((p) => ({
      id: p.participant_id,
      name: p.display_name,
      isLocal: false,
      isHost: p.role === "host",
      audioOn: Boolean(p.audio_on),
      videoOn: Boolean(p.video_on),
      screenSharing: Boolean(p.screen_sharing),
      isSpeaking: Boolean(webrtc.remoteSpeaking[p.participant_id]),
      stream: webrtc.remoteStreams[p.participant_id] || null,
    }));

  const allParticipants = [localParticipant, ...remoteParticipants];

  // Spotlight either local screen share or active remote screen sharer
  let activeScreenShare = null;
  if (media.screenStream) {
    activeScreenShare = { participant: localParticipant, stream: media.screenStream };
  } else {
    const sharingRemote = remoteParticipants.find((p) => p.screenSharing && p.stream);
    if (sharingRemote) {
      activeScreenShare = { participant: sharingRemote, stream: sharingRemote.stream };
    }
  }

  const handleToggleAudio = async () => {
    const nextAudio = await media.toggleAudio();
    socket.sendMessage({
      type: "media_state",
      audio_on: nextAudio,
      video_on: media.videoOn,
    });
  };

  const handleToggleVideo = async () => {
    const nextVideo = await media.toggleVideo();
    socket.sendMessage({
      type: "media_state",
      audio_on: media.audioOn,
      video_on: nextVideo,
    });
  };

  const handleToggleShare = async () => {
    const res = await media.toggleScreenShare();
    if (res === true) {
      showToast("Screen sharing started", { type: "success" });
    } else if (res === null) {
      showToast("Screen sharing is not supported in this browser.", { type: "error" });
    } else if (res === "cancelled") {
      showToast("Screen sharing cancelled.", { type: "info" });
    }
  };

  const handleMuteAll = () => {
    socket.sendMessage({ type: "mute_all" });
    showToast("Muted all other participants", { type: "info" });
  };

  const handleRemoveParticipant = (target) => {
    socket.sendMessage({
      type: "remove_participant",
      target_participant_id: target.id,
    });
    showToast(`Removed ${target.name} from the meeting`, { type: "info" });
  };

  const handleReact = (emoji) => {
    socket.sendMessage({ type: "reaction", emoji });
  };

  const handleEnableBlockedAudio = () => {
    setAutoplayBlocked(false);
    document.querySelectorAll("audio").forEach((el) => {
      el.play?.().catch(() => {});
    });
  };

  const handleLeave = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      socket.closeSocket(1000, "Participant left");
      webrtc.closeAllPeers();
      await leaveMeetingByCode(rawCode);
      media.stopAllTracks();
      setEndDialogOpen(false);
      showToast("You left the meeting", { type: "info" });
      router.push("/");
    } catch (err) {
      showToast(err?.message || "Unable to leave meeting cleanly.", { type: "error" });
      media.stopAllTracks();
      clearParticipantSession(rawCode);
      setActionBusy(false);
      router.push("/");
    }
  };

  const handleEndForAll = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await endMeetingByCode(rawCode);
      socket.closeSocket(1000, "Host ended meeting");
      webrtc.closeAllPeers();
      media.stopAllTracks();
      setEndDialogOpen(false);
      showToast("Meeting ended for all participants", { type: "info" });
      router.push("/meetings?tab=recent");
    } catch (err) {
      showToast(err?.message || "Only the host can end this meeting.", {
        type: "error",
      });
      setActionBusy(false);
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const sent = socket.sendMessage({
      type: "chat_message",
      text: chatInput.trim(),
    });
    if (sent) {
      setChatInput("");
    } else {
      showToast("Wait for connection to send chat messages.", { type: "error" });
    }
  };

  if (errorMsg) {
    return (
      <div className="flex h-screen flex-col bg-white p-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <h1 className="text-[20px] font-bold text-[var(--text-heading-dark)]">
            {errorMsg}
          </h1>
          <Link
            href="/"
            className="mt-5 inline-flex h-[38px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#121619] text-white">
      <MeetingHeader
        meeting={meeting}
        elapsedSeconds={elapsedSeconds}
        layoutMode={layoutMode}
        onToggleLayout={() =>
          setLayoutMode((m) => (m === "gallery" ? "speaker" : "gallery"))
        }
        onOpenInvite={() => setInviteOpen(true)}
      />

      {/* Reconnecting / Autoplay Notice Banner */}
      {(socket.connectionStatus === "reconnecting" ||
        socket.connectionStatus === "error" ||
        autoplayBlocked) && (
        <div className="flex flex-wrap items-center justify-center gap-3 bg-[#1e1f21] px-4 py-1.5 text-[12px] text-white border-b border-[#2c2e31]">
          {socket.connectionStatus === "reconnecting" && (
            <span className="flex items-center gap-1.5 text-[#f59e0b]">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Connection interrupted — reconnecting to signaling server...</span>
            </span>
          )}
          {socket.connectionStatus === "error" && (
            <span className="flex items-center gap-2 text-[#f87171]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{socket.connectionError || "Signaling connection lost."}</span>
              <button
                type="button"
                onClick={() => {
                  clearParticipantSession(rawCode);
                  router.replace(`/meeting/${rawCode}/prejoin`);
                }}
                className="rounded-full bg-[#f87171]/20 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#f87171]/35"
              >
                Rejoin meeting
              </button>
            </span>
          )}
          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleEnableBlockedAudio}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--zoom-blue-primary)] px-3 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Click to enable remote audio</span>
            </button>
          )}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 gap-2.5 bg-[#121619] px-2.5 py-1">
        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-[12px] bg-[#1e1f21] p-2">
          <VideoGrid
            participants={allParticipants}
            screenShare={activeScreenShare}
            layoutMode={layoutMode}
            onAutoplayBlocked={() => setAutoplayBlocked(true)}
          />

          {reactionBurst && (
            <div className="pointer-events-none absolute left-6 top-6 flex items-center gap-2 rounded-full bg-black/75 px-3.5 py-1.5 text-[14px] text-white shadow-lg">
              <span className="text-[20px]">{reactionBurst.emoji}</span>
              <span className="font-medium">{reactionBurst.sender}</span>
            </div>
          )}
        </main>

        <ParticipantsSidebar
          isOpen={participantsOpen}
          participants={allParticipants}
          localParticipantId={session.participant_id}
          isHostViewer={isHost}
          onClose={() => setParticipantsOpen(false)}
          onOpenInvite={() => setInviteOpen(true)}
          onMuteAll={handleMuteAll}
          onRemoveParticipant={handleRemoveParticipant}
          onToggleLocalAudio={handleToggleAudio}
        />

        {chatOpen && (
          <aside className="fixed bottom-[64px] right-0 top-[40px] z-30 flex w-[280px] max-w-[85vw] flex-col rounded-l-[12px] border border-[#2c2e31] bg-[#1e1f21] text-white shadow-2xl lg:static lg:inset-auto lg:h-full lg:max-w-none lg:rounded-[12px]">
            <div className="flex h-[44px] items-center justify-between border-b border-[#2c2e31] px-4">
              <span className="text-[14px] font-semibold">Meeting Chat</span>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="rounded p-1 text-[#939ba4] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-[12px]">
              {chatMessages.length === 0 ? (
                <p className="py-8 text-center text-[#939ba4]">
                  No messages yet. Messages sent here appear live for everyone in this meeting.
                </p>
              ) : (
                chatMessages.map((msg) => (
                  <div key={msg.id} className="rounded-[8px] bg-[#28292b] p-2.5">
                    <div className="flex items-center justify-between text-[11px] text-[#939ba4]">
                      <span className="font-semibold text-[#4d9cff]">
                        {msg.sender}
                        {msg.role === "host" ? " (Host)" : ""}
                      </span>
                      <span>{msg.time}</span>
                    </div>
                    <p className="mt-1 break-words text-white">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-1.5 border-t border-[#2c2e31] p-2.5"
            >
              <input
                type="text"
                maxLength={1000}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message here..."
                className="h-[34px] flex-1 rounded-[8px] border border-[#35373a] bg-[#28292b] px-2.5 text-[12px] text-white outline-none placeholder:text-[#939ba4] focus:border-[#0f71eb]"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] bg-[var(--zoom-blue-primary)] text-white hover:bg-[var(--zoom-blue-hover)]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      <MeetingToolbar
        audioOn={media.audioOn}
        videoOn={media.videoOn}
        isSharing={media.isSharing}
        isHost={isHost}
        participantCount={allParticipants.length}
        participantsOpen={participantsOpen}
        chatOpen={chatOpen}
        audioDevices={media.audioDevices}
        videoDevices={media.videoDevices}
        selectedAudioId={media.selectedAudioId}
        selectedVideoId={media.selectedVideoId}
        onToggleAudio={handleToggleAudio}
        onToggleVideo={handleToggleVideo}
        onSelectAudio={media.switchAudioDevice}
        onSelectVideo={media.switchVideoDevice}
        onToggleParticipants={() => {
          setParticipantsOpen((v) => !v);
          setChatOpen(false);
        }}
        onToggleChat={() => {
          setChatOpen((v) => !v);
          setParticipantsOpen(false);
        }}
        onToggleShare={handleToggleShare}
        onReact={handleReact}
        onMuteAll={handleMuteAll}
        onCopyInvite={() => setInviteOpen(true)}
        onOpenEndDialog={() => setEndDialogOpen(true)}
      />

      <InviteDialog
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        meeting={meeting}
        dark
      />

      <EndMeetingDialog
        isOpen={endDialogOpen}
        onClose={() => setEndDialogOpen(false)}
        isHost={isHost}
        submitting={actionBusy}
        onEndForAll={handleEndForAll}
        onLeaveMeeting={handleLeave}
      />
    </div>
  );
}
