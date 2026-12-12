"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  RefreshCw,
  Users,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { MeetingHeader } from "@/components/meeting/MeetingHeader";
import { VideoGrid } from "@/components/meeting/VideoGrid";
import { MeetingToolbar } from "@/components/meeting/MeetingToolbar";
import { ParticipantsSidebar } from "@/components/meeting/ParticipantsSidebar";
import { MeetingChatPanel } from "@/components/meeting/MeetingChatPanel";
import { HostToolsPanel } from "@/components/meeting/HostToolsPanel";
import { MeetingSettingsDialog } from "@/components/meeting/MeetingSettingsDialog";
import { InviteDialog } from "@/components/meeting/InviteDialog";
import { EndMeetingDialog } from "@/components/meeting/EndMeetingDialog";
import { ShareScreenDialog } from "@/components/meeting/ShareScreenDialog";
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
  saveParticipantSession,
} from "@/lib/credentials";

const DEFAULT_PERMISSIONS = {
  waiting_room_enabled: false,
  is_locked: false,
  allow_participant_unmute: true,
  allow_participant_video: true,
  allow_participant_chat: true,
  allow_participant_rename: true,
  allow_participant_share: true,
};

export default function LiveMeetingRoomPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();

  const rawCode = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [session, setSession] = useState(() => getParticipantSession(rawCode));
  const [admitted, setAdmitted] = useState(() =>
    session ? session.admitted !== false : false
  );
  const [meeting, setMeeting] = useState(null);
  const [permissions, setPermissions] = useState(DEFAULT_PERMISSIONS);
  const [iceServers, setIceServers] = useState([{ urls: "stun:stun.l.google.com:19302" }]);
  const [roomPeers, setRoomPeers] = useState([]);
  const [waitingParticipants, setWaitingParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Layout & panel state (Default: all docked panels closed matching Zoom Screenshot 1)
  const [activePanel, setActivePanel] = useState(null); // null | "participants" | "chat" | "host_tools"
  const [layoutMode, setLayoutMode] = useState("gallery"); // "gallery" | "speaker"
  const [pinnedParticipantId, setPinnedParticipantId] = useState(null);
  const [stopIncomingVideo, setStopIncomingVideo] = useState(false);

  // Dialog & toolbar overlay states
  const [inviteOpen, setInviteOpen] = useState(false);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [settingsDialog, setSettingsDialog] = useState({ open: false, tab: "audio" });
  const [shareBarCollapsed, setShareBarCollapsed] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Real-time status, reactions & chat
  const [localHandRaised, setLocalHandRaised] = useState(false);
  const [localStatusBadge, setLocalStatusBadge] = useState(null);
  const [participantReactions, setParticipantReactions] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const activePanelRef = useRef(activePanel);
  const sendMessageRef = useRef(null);
  const webrtcRef = useRef(null);
  const closeSocketRef = useRef(null);
  const reactionTimersRef = useRef({});
  const sessionRef = useRef(session);

  useEffect(() => {
    activePanelRef.current = activePanel;
  }, [activePanel]);

  const togglePanel = useCallback((panelName) => {
    setActivePanel((cur) => {
      const next = cur === panelName ? null : panelName;
      if (next === "chat") {
        setUnreadChatCount(0);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const media = useMediaDevices({
    initialAudioOn: session ? session.audioOn : false,
    initialVideoOn: session ? session.videoOn : false,
    autoRequest: Boolean(session && admitted),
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
      session.admitted !== false
        ? getIceServers(rawCode, { signal: controller.signal }).catch(() => null)
        : Promise.resolve(null),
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
        setPermissions({
          waiting_room_enabled: Boolean(m.waiting_room_enabled),
          is_locked: Boolean(m.is_locked),
          allow_participant_unmute: m.allow_participant_unmute !== false,
          allow_participant_video: m.allow_participant_video !== false,
          allow_participant_chat: m.allow_participant_chat !== false,
          allow_participant_rename: m.allow_participant_rename !== false,
          allow_participant_share: m.allow_participant_share !== false,
        });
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

  useEffect(() => {
    const timersMap = reactionTimersRef.current;
    return () => {
      Object.values(timersMap).forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleSocketMessage = useCallback(
    (msg) => {
      if (!msg?.type) return;

      if (msg.type === "authenticated") {
        if (typeof msg.admitted === "boolean") {
          setAdmitted(msg.admitted);
        }
        if (Array.isArray(msg.ice_servers) && msg.ice_servers.length > 0) {
          setIceServers(msg.ice_servers);
        }
        if (msg.permissions) {
          setPermissions((prev) => ({ ...prev, ...msg.permissions }));
        }
        return;
      }

      if (msg.type === "waiting_room_state") {
        setAdmitted(false);
        return;
      }

      if (msg.type === "admitted") {
        setAdmitted(true);
        if (Array.isArray(msg.ice_servers) && msg.ice_servers.length > 0) {
          setIceServers(msg.ice_servers);
        }
        if (msg.permissions) {
          setPermissions((prev) => ({ ...prev, ...msg.permissions }));
        }
        if (sessionRef.current) {
          const updatedSession = { ...sessionRef.current, admitted: true };
          setSession(updatedSession);
          saveParticipantSession(rawCode, updatedSession);
        }
        showToast("The host admitted you to the meeting.", { type: "success" });
        return;
      }

      if (msg.type === "waiting_room_list") {
        const list = Array.isArray(msg.participants) ? msg.participants : [];
        setWaitingParticipants(list);
        return;
      }

      if (msg.type === "permissions_updated" && msg.permissions) {
        const nextPerms = msg.permissions;
        setPermissions((prev) => ({ ...prev, ...nextPerms }));
        const isHostViewer =
          sessionRef.current?.role === "host" && Boolean(getHostToken(rawCode));
        if (!isHostViewer) {
          if (nextPerms.allow_participant_video === false && media.videoOn) {
            media.forceStopVideo();
            sendMessageRef.current?.({
              type: "media_state",
              audio_on: media.audioOn,
              video_on: false,
            });
            showToast("Host disabled participant video.", { type: "info" });
          }
          if (nextPerms.allow_participant_unmute === false && media.audioOn) {
            media.forceMuteAudio();
            sendMessageRef.current?.({
              type: "media_state",
              audio_on: false,
              video_on: media.videoOn,
            });
            showToast("Host disabled participant unmuting.", { type: "info" });
          }
        }
        return;
      }

      if (msg.type === "room_state") {
        const list = Array.isArray(msg.participants) ? msg.participants : [];
        if (msg.permissions) {
          setPermissions((prev) => ({ ...prev, ...msg.permissions }));
        }
        const selfInRoom = list.find(
          (p) => p.participant_id === sessionRef.current?.participant_id
        );
        if (selfInRoom) {
          setLocalHandRaised(Boolean(selfInRoom.hand_raised));
          setLocalStatusBadge(selfInRoom.status_badge || null);
        }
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
        setPinnedParticipantId((cur) => (cur === pid ? null : cur));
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

      if (msg.type === "hand_state") {
        if (msg.participant_id === sessionRef.current?.participant_id) {
          setLocalHandRaised(Boolean(msg.hand_raised));
        }
        setRoomPeers((prev) =>
          prev.map((p) =>
            p.participant_id === msg.participant_id
              ? { ...p, hand_raised: Boolean(msg.hand_raised) }
              : p
          )
        );
        return;
      }

      if (msg.type === "status_state") {
        if (msg.participant_id === sessionRef.current?.participant_id) {
          setLocalStatusBadge(msg.status_badge || null);
        }
        setRoomPeers((prev) =>
          prev.map((p) =>
            p.participant_id === msg.participant_id
              ? { ...p, status_badge: msg.status_badge || null }
              : p
          )
        );
        return;
      }

      if (msg.type === "participant_renamed") {
        if (msg.participant_id === sessionRef.current?.participant_id && sessionRef.current) {
          const updatedSession = {
            ...sessionRef.current,
            display_name: msg.display_name,
          };
          setSession(updatedSession);
          saveParticipantSession(rawCode, updatedSession);
        }
        setRoomPeers((prev) =>
          prev.map((p) =>
            p.participant_id === msg.participant_id
              ? { ...p, display_name: msg.display_name }
              : p
          )
        );
        return;
      }

      if (msg.type === "force_mute") {
        media.forceMuteAudio();
        showToast(msg.reason || "Host muted your microphone.", { type: "info" });
        return;
      }

      if (msg.type === "force_video_off") {
        media.forceStopVideo();
        showToast(msg.reason || "Host stopped your video.", { type: "info" });
        return;
      }

      if (msg.type === "force_stop_share") {
        media.stopScreenShare();
        showToast(msg.reason || "Host disabled participant screen sharing.", {
          type: "info",
        });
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
            senderId: msg.sender_id,
            sender: msg.sender_name,
            role: msg.sender_role,
            targetId: msg.target_participant_id ?? null,
            targetName: msg.target_name ?? null,
            isPrivate: Boolean(msg.is_private),
            text: msg.text,
            time: msg.timestamp
              ? new Date(msg.timestamp).toLocaleTimeString("en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : "",
          },
        ]);
        if (activePanelRef.current !== "chat") {
          setUnreadChatCount((c) => c + 1);
        }
        return;
      }

      if (msg.type === "reaction") {
        const pid = msg.participant_id;
        setParticipantReactions((prev) => ({ ...prev, [pid]: msg.emoji }));
        if (reactionTimersRef.current[pid]) {
          clearTimeout(reactionTimersRef.current[pid]);
        }
        reactionTimersRef.current[pid] = setTimeout(() => {
          setParticipantReactions((prev) => {
            const copy = { ...prev };
            delete copy[pid];
            return copy;
          });
        }, 3500);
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
    localStream: admitted ? media.stream : null,
    screenStream: admitted ? media.screenStream : null,
    outgoingAudioTrack: admitted ? media.outgoingAudioTrack : null,
    sendSignal: socket.sendMessage,
  });

  useEffect(() => {
    webrtcRef.current = webrtc;
  }, [webrtc]);

  // Expose read-only WebRTC stats & local track state collector for automated diagnostics
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__WEBRTC_DIAGNOSTICS__ = {
      collectStats: webrtc.collectStats,
      getPeerStates: () => webrtc.peerStates,
      getLocalTrackStates: () => ({
        cameraVideoTracks: (media.stream?.getVideoTracks() || []).map((t) => ({
          id: t.id,
          readyState: t.readyState,
          enabled: t.enabled,
        })),
        micAudioTracks: (media.stream?.getAudioTracks() || []).map((t) => ({
          id: t.id,
          readyState: t.readyState,
          enabled: t.enabled,
        })),
        screenVideoTracks: (media.screenStream?.getVideoTracks() || []).map((t) => ({
          id: t.id,
          readyState: t.readyState,
          enabled: t.enabled,
        })),
        screenAudioTracks: (media.screenStream?.getAudioTracks() || []).map((t) => ({
          id: t.id,
          readyState: t.readyState,
          enabled: t.enabled,
        })),
        outgoingAudioTrackState: media.outgoingAudioTrack
          ? {
              id: media.outgoingAudioTrack.id,
              readyState: media.outgoingAudioTrack.readyState,
              enabled: media.outgoingAudioTrack.enabled,
            }
          : null,
        videoOn: media.videoOn,
        audioOn: media.audioOn,
        isSharing: media.isSharing,
        shareAudioActive: media.shareAudioActive,
        admitted,
        permissions,
      }),
    };
    return () => {
      delete window.__WEBRTC_DIAGNOSTICS__;
    };
  }, [
    webrtc.collectStats,
    webrtc.peerStates,
    media.stream,
    media.screenStream,
    media.outgoingAudioTrack,
    media.videoOn,
    media.audioOn,
    media.isSharing,
    media.shareAudioActive,
    admitted,
    permissions,
  ]);

  // Synchronize screen sharing state when toggled or stopped via browser native Stop button
  const { connectionStatus: wsStatus, sendMessage: wsSendMessage } = socket;
  useEffect(() => {
    if (wsStatus !== "connected" || !admitted) return;
    wsSendMessage({
      type: "screen_share_state",
      screen_sharing: media.isSharing,
    });
  }, [media.isSharing, wsStatus, admitted, wsSendMessage]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#080808] text-[13px] text-[#999CA1]">
        Connecting to meeting room...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#080808] text-[13px] text-[#999CA1]">
        Redirecting to pre-join...
      </div>
    );
  }

  const isHost = session.role === "host" && Boolean(getHostToken(rawCode));

  if (errorMsg) {
    return (
      <div className="flex h-screen flex-col bg-[#080808] p-6 text-[#F5F5F5]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2D8CFF] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <h1 className="text-[19px] font-bold text-[#F5F5F5]">{errorMsg}</h1>
          <Link
            href="/"
            className="mt-5 inline-flex h-[36px] items-center rounded-[8px] bg-[#0B6FE8] px-5 text-[13px] font-semibold text-white hover:bg-[#0A62CE]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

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

  // Dedicated Waiting Room Screen (guest stays isolated outside active meeting until host admits)
  if (!admitted) {
    return (
      <div className="flex h-dvh w-full flex-col bg-[#080808] text-[#F5F5F5]">
        <header className="flex h-[42px] items-center justify-between border-b border-[#202123] px-4">
          <span className="truncate text-[13px] font-medium text-[#F5F5F5]">
            {meeting?.title || "Zoom Meeting"}
          </span>
          <button
            type="button"
            disabled={actionBusy}
            onClick={handleLeave}
            className="rounded-[6px] bg-[#E5485D] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#CC394D]"
          >
            Leave
          </button>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center bg-[#1A1A1A] px-6 text-center">
          <div className="w-full max-w-[440px] rounded-[12px] border border-[#2E3033] bg-[#202123] p-7 shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0B6FE8]/15 text-[#60A5FA]">
              <Clock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-[18px] font-semibold text-[#F5F5F5]">
              Please wait, the meeting host will let you in soon.
            </h1>
            <p className="mt-2 text-[13px] text-[#999CA1]">
              {meeting?.title || "Zoom Meeting"}
            </p>
            <div className="mt-4 rounded-[8px] border border-[#2C2E31] bg-[#161719] px-3 py-2 text-[12px] text-[#CBD0D6]">
              Waiting as <span className="font-semibold text-white">{session.display_name}</span>
            </div>
            <p className="mt-4 text-[11.5px] text-[#7D8086]">
              Your camera and microphone remain inactive until the host admits you.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const localParticipant = {
    id: session.participant_id,
    name: session.display_name,
    isLocal: true,
    isHost,
    audioOn: media.audioOn,
    videoOn: media.videoOn,
    screenSharing: media.isSharing,
    handRaised: localHandRaised,
    statusBadge: localStatusBadge,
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
      handRaised: Boolean(p.hand_raised),
      statusBadge: p.status_badge || null,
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
    if (!media.audioOn && !isHost && permissions.allow_participant_unmute === false) {
      showToast("Host has disabled participant unmuting.", { type: "info" });
      return;
    }
    const nextAudio = await media.toggleAudio();
    socket.sendMessage({
      type: "media_state",
      audio_on: nextAudio,
      video_on: media.videoOn,
    });
  };

  const handleToggleVideo = async () => {
    if (!media.videoOn && !isHost && permissions.allow_participant_video === false) {
      showToast("Host has disabled starting participant video.", { type: "info" });
      return;
    }
    const nextVideo = await media.toggleVideo();
    socket.sendMessage({
      type: "media_state",
      audio_on: media.audioOn,
      video_on: nextVideo,
    });
  };

  const handleToggleShare = async () => {
    if (media.isSharing) {
      media.stopScreenShare();
      showToast("Screen sharing stopped", { type: "info" });
      return;
    }
    if (!isHost && permissions.allow_participant_share === false) {
      showToast("Host has restricted screen sharing to the host.", { type: "info" });
      return;
    }
    setShareDialogOpen(true);
  };

  const handleConfirmStartShare = async ({ shareAudio, optimizeVideo }) => {
    setShareDialogOpen(false);
    const res = await media.startScreenShare({ shareAudio, optimizeVideo });
    if (res.status === "started") {
      setShareBarCollapsed(false);
      if (shareAudio && !res.hasAudio) {
        showToast(
          "Screen sharing started (audio unavailable for the selected source — sharing video only).",
          { type: "info", duration: 4500 }
        );
      } else {
        showToast(
          res.hasAudio ? "Screen and sound sharing started" : "Screen sharing started",
          { type: "success" }
        );
      }
    } else if (res.status === "unsupported") {
      showToast("Screen sharing is not supported in this browser.", { type: "error" });
    } else if (res.status === "cancelled") {
      showToast("Screen sharing cancelled.", { type: "info" });
    }
  };

  const handleMuteAll = () => {
    socket.sendMessage({ type: "mute_all" });
    showToast("Muted all other participants", { type: "info" });
  };

  const handleMuteParticipant = (target) => {
    socket.sendMessage({
      type: "mute_participant",
      target_participant_id: target.id,
    });
  };

  const handleStopParticipantVideo = (target) => {
    socket.sendMessage({
      type: "stop_participant_video",
      target_participant_id: target.id,
    });
  };

  const handleRemoveParticipant = (target) => {
    socket.sendMessage({
      type: "remove_participant",
      target_participant_id: target.id,
    });
    showToast(`Removed ${target.name} from the meeting`, { type: "info" });
  };

  const handleAdmitParticipant = (targetId) => {
    socket.sendMessage({
      type: "admit_participant",
      target_participant_id: targetId,
    });
  };

  const handleAdmitAll = () => {
    socket.sendMessage({ type: "admit_all" });
  };

  const handleRenameParticipant = (target, nextName) => {
    const payload = {
      type: "rename_self",
      display_name: nextName,
    };
    if (!target.isLocal && target.id !== session.participant_id) {
      payload.target_participant_id = target.id;
    }
    socket.sendMessage(payload);
  };

  const handleUpdatePermissions = (partial) => {
    socket.sendMessage({
      type: "update_permissions",
      permissions: partial,
    });
  };

  const handleTurnAllPermissionsOff = () => {
    socket.sendMessage({
      type: "update_permissions",
      permissions: { turn_all_off: true },
    });
    showToast("Disabled participant unmute, video, chat, rename, and share permissions.", {
      type: "info",
    });
  };

  const handleReact = (emoji) => {
    socket.sendMessage({ type: "reaction", emoji });
  };

  const handleToggleRaiseHand = () => {
    const next = !localHandRaised;
    setLocalHandRaised(next);
    socket.sendMessage({ type: "hand_state", hand_raised: next });
  };

  const handleSetStatusBadge = (badge) => {
    const next = badge || null;
    setLocalStatusBadge(next);
    socket.sendMessage({ type: "status_state", status_badge: next });
  };

  const handleSendChat = ({ text, targetParticipantId }) => {
    const sent = socket.sendMessage({
      type: "chat_message",
      text,
      target_participant_id: targetParticipantId ?? null,
    });
    if (!sent) {
      showToast("Wait for connection to send chat messages.", { type: "error" });
    }
    return sent;
  };

  const handleCopyInviteLink = async () => {
    if (!meeting?.invite_url) {
      setInviteOpen(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(meeting.invite_url);
      showToast("Invite link copied to clipboard", { type: "success" });
    } catch {
      setInviteOpen(true);
    }
  };

  const handleCopyMeetingId = async () => {
    if (!meeting?.formatted_code) return;
    try {
      await navigator.clipboard.writeText(meeting.formatted_code);
      showToast("Meeting ID copied to clipboard", { type: "success" });
    } catch {
      setInviteOpen(true);
    }
  };

  const handleResetDefaults = () => {
    setLayoutMode("gallery");
    setPinnedParticipantId(null);
    setStopIncomingVideo(false);
    showToast("Meeting layout preferences reset to default.", { type: "info" });
  };

  const handleEnableBlockedAudio = () => {
    setAutoplayBlocked(false);
    document.querySelectorAll("audio").forEach((el) => {
      el.play?.().catch(() => {});
    });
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

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#080808] text-[#F5F5F5]">
      {/* Left Main Meeting Column: Header + Video Canvas + Bottom Toolbar */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#080808]">
        <MeetingHeader
          meeting={meeting}
          elapsedSeconds={elapsedSeconds}
          layoutMode={layoutMode}
          stopIncomingVideo={stopIncomingVideo}
          permissions={permissions}
          onSetLayoutMode={setLayoutMode}
          onToggleStopIncomingVideo={() => setStopIncomingVideo((v) => !v)}
          onResetLayoutDefaults={handleResetDefaults}
          onOpenInvite={() => setInviteOpen(true)}
        />

        {/* Reconnecting / Autoplay / Waiting Room Host Notice Banner */}
        {(socket.connectionStatus === "reconnecting" ||
          socket.connectionStatus === "error" ||
          autoplayBlocked ||
          (isHost && waitingParticipants.length > 0)) && (
          <div className="flex flex-wrap items-center justify-center gap-3 border-b border-[#202123] bg-[#141517] px-4 py-1.5 text-[12px] text-[#F5F5F5]">
            {socket.connectionStatus === "reconnecting" && (
              <span className="flex items-center gap-1.5 text-[#F59E0B]">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Connection interrupted — reconnecting to signaling server...</span>
              </span>
            )}
            {socket.connectionStatus === "error" && (
              <span className="flex items-center gap-2 text-[#E5485D]">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{socket.connectionError || "Signaling connection lost."}</span>
                <button
                  type="button"
                  onClick={() => {
                    clearParticipantSession(rawCode);
                    router.replace(`/meeting/${rawCode}/prejoin`);
                  }}
                  className="rounded-full bg-[#E5485D]/20 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#E5485D]/35"
                >
                  Rejoin meeting
                </button>
              </span>
            )}
            {autoplayBlocked && (
              <button
                type="button"
                onClick={handleEnableBlockedAudio}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B6FE8] px-3 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0A62CE]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Click to enable remote audio</span>
              </button>
            )}
            {isHost && waitingParticipants.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[#CBD0D6]">
                  {waitingParticipants.length === 1
                    ? `${waitingParticipants[0].display_name} entered the waiting room`
                    : `${waitingParticipants.length} people waiting in the waiting room`}
                </span>
                <button
                  type="button"
                  onClick={() => setActivePanel("participants")}
                  className="rounded bg-[#0B6FE8] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#0A62CE]"
                >
                  View
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main Video Canvas */}
        <main className="relative min-h-0 flex-1 overflow-hidden bg-[#1A1A1A]">
          {/* Presenter Floating / Collapsible Screen Sharing Toolbar */}
          {media.isSharing && (
            <div className="pointer-events-auto absolute left-1/2 top-3 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#35373A] bg-[#0B0C0E]/95 px-3 py-1.5 text-[12px] text-[#F5F5F5] shadow-xl backdrop-blur-sm">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#46B358]" />
                <MonitorUp className="h-3.5 w-3.5 text-[#46B358]" />
                <span className="max-w-[160px] truncate font-medium sm:max-w-[240px]">
                  You are sharing{media.shareSourceLabel ? `: ${media.shareSourceLabel}` : ""}
                </span>
              </span>

              {media.shareAudioActive ? (
                <span className="hidden items-center gap-1 rounded-full bg-[#1FC66B]/20 px-2 py-0.5 text-[10px] font-semibold text-[#46B358] sm:inline-flex">
                  <Volume2 className="h-3 w-3" />
                  <span>Sound on</span>
                </span>
              ) : media.shareAudioWarning ? (
                <span
                  title={media.shareAudioWarning}
                  className="hidden rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-medium text-[#FBBF24] md:inline-block"
                >
                  Video only
                </span>
              ) : null}

              {!shareBarCollapsed && (
                <div className="hidden items-center gap-1 border-l border-[#35373A] pl-2 sm:flex">
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    title={media.audioOn ? "Mute microphone" : "Unmute microphone"}
                    className="rounded-md p-1 hover:bg-white/10"
                  >
                    {media.audioOn ? (
                      <Mic className="h-3.5 w-3.5 text-white" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5 text-[#E5485D]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVideo}
                    title={media.videoOn ? "Stop camera" : "Start camera"}
                    className="rounded-md p-1 hover:bg-white/10"
                  >
                    {media.videoOn ? (
                      <Video className="h-3.5 w-3.5 text-white" />
                    ) : (
                      <VideoOff className="h-3.5 w-3.5 text-[#E5485D]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePanel("participants")}
                    title="Participants"
                    className="rounded-md p-1 hover:bg-white/10"
                  >
                    <Users className="h-3.5 w-3.5 text-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePanel("chat")}
                    title="Chat"
                    className="rounded-md p-1 hover:bg-white/10"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-white" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleToggleShare}
                className="rounded-full bg-[#E5485D] px-3 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#CC394D]"
              >
                Stop Share
              </button>

              <button
                type="button"
                onClick={() => setShareBarCollapsed((v) => !v)}
                aria-label={
                  shareBarCollapsed
                    ? "Expand sharing controls"
                    : "Collapse sharing controls"
                }
                className="hidden rounded p-0.5 text-[#999CA1] hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                {shareBarCollapsed ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}

          <VideoGrid
            participants={allParticipants}
            screenShare={activeScreenShare}
            layoutMode={layoutMode}
            pinnedParticipantId={pinnedParticipantId}
            stopIncomingVideo={stopIncomingVideo}
            selectedSpeakerId={media.selectedSpeakerId}
            participantReactions={participantReactions}
            onTogglePin={(pid) =>
              setPinnedParticipantId((cur) => (cur === pid ? null : pid))
            }
            onAutoplayBlocked={() => setAutoplayBlocked(true)}
          />
        </main>

        {/* Bottom Meeting Toolbar (resizes cleanly with left column) */}
        <MeetingToolbar
          audioOn={media.audioOn}
          videoOn={media.videoOn}
          isSharing={media.isSharing}
          isHost={isHost}
          participantCount={allParticipants.length}
          unreadChatCount={unreadChatCount}
          participantsOpen={activePanel === "participants"}
          chatOpen={activePanel === "chat"}
          hostToolsOpen={activePanel === "host_tools"}
          handRaised={localHandRaised}
          statusBadge={localStatusBadge}
          stopIncomingVideo={stopIncomingVideo}
          permissions={permissions}
          audioDevices={media.audioDevices}
          speakerDevices={media.speakerDevices}
          videoDevices={media.videoDevices}
          selectedAudioId={media.selectedAudioId}
          selectedSpeakerId={media.selectedSpeakerId}
          selectedVideoId={media.selectedVideoId}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSelectAudio={media.switchAudioDevice}
          onSelectSpeaker={media.setSelectedSpeakerId}
          onSelectVideo={media.switchVideoDevice}
          onToggleParticipants={() => togglePanel("participants")}
          onToggleChat={() => togglePanel("chat")}
          onToggleHostTools={() => togglePanel("host_tools")}
          onToggleShare={handleToggleShare}
          onReact={handleReact}
          onToggleRaiseHand={handleToggleRaiseHand}
          onSetStatusBadge={handleSetStatusBadge}
          onUpdatePermissions={handleUpdatePermissions}
          onCopyInvite={handleCopyInviteLink}
          onOpenInvite={() => setInviteOpen(true)}
          onOpenSettings={(tab = "audio") => setSettingsDialog({ open: true, tab })}
          onToggleStopIncomingVideo={() => setStopIncomingVideo((v) => !v)}
          onResetDefaults={handleResetDefaults}
          onOpenEndDialog={() => setEndDialogOpen(true)}
        />
      </div>

      {/* Right Docked Panel Column (1 panel at a time on desktop; drawer overlay < lg) */}
      {activePanel && (
        <div className="shrink-0 lg:h-full lg:bg-[#080808] lg:p-[6px] lg:pl-1.5">
          <ParticipantsSidebar
            isOpen={activePanel === "participants"}
            participants={allParticipants}
            waitingParticipants={waitingParticipants}
            localParticipantId={session.participant_id}
            isHostViewer={isHost}
            pinnedParticipantId={pinnedParticipantId}
            permissions={permissions}
            onClose={() => setActivePanel(null)}
            onOpenInvite={() => setInviteOpen(true)}
            onCopyInvite={handleCopyInviteLink}
            onCopyMeetingId={handleCopyMeetingId}
            onMuteAll={handleMuteAll}
            onMuteParticipant={handleMuteParticipant}
            onStopParticipantVideo={handleStopParticipantVideo}
            onRemoveParticipant={handleRemoveParticipant}
            onAdmitParticipant={handleAdmitParticipant}
            onAdmitAll={handleAdmitAll}
            onRenameParticipant={handleRenameParticipant}
            onTogglePin={(pid) =>
              setPinnedParticipantId((cur) => (cur === pid ? null : pid))
            }
            onToggleLocalAudio={handleToggleAudio}
            onToggleRaiseHand={handleToggleRaiseHand}
            onOpenHostTools={() => setActivePanel("host_tools")}
          />

          <MeetingChatPanel
            isOpen={activePanel === "chat"}
            meetingTitle={meeting?.title}
            messages={chatMessages}
            participants={allParticipants}
            localParticipantId={session.participant_id}
            isHost={isHost}
            chatAllowed={permissions.allow_participant_chat !== false}
            onClose={() => setActivePanel(null)}
            onSendMessage={handleSendChat}
            onClearLocalMessages={() => setChatMessages([])}
          />

          {isHost && (
            <HostToolsPanel
              isOpen={activePanel === "host_tools"}
              permissions={permissions}
              waitingCount={waitingParticipants.length}
              onClose={() => setActivePanel(null)}
              onUpdatePermissions={handleUpdatePermissions}
              onTurnAllOff={handleTurnAllPermissionsOff}
              onMuteAll={handleMuteAll}
              onAdmitAll={handleAdmitAll}
              onOpenShareDialog={() => setShareDialogOpen(true)}
            />
          )}
        </div>
      )}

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

      <ShareScreenDialog
        isOpen={shareDialogOpen}
        onClose={() => setShareDialogOpen(false)}
        onConfirmShare={handleConfirmStartShare}
      />

      <MeetingSettingsDialog
        key={settingsDialog.open ? settingsDialog.tab : "closed"}
        isOpen={settingsDialog.open}
        initialTab={settingsDialog.tab}
        onClose={() => setSettingsDialog((prev) => ({ ...prev, open: false }))}
        audioDevices={media.audioDevices}
        speakerDevices={media.speakerDevices}
        videoDevices={media.videoDevices}
        selectedAudioId={media.selectedAudioId}
        selectedSpeakerId={media.selectedSpeakerId}
        selectedVideoId={media.selectedVideoId}
        audioOn={media.audioOn}
        videoOn={media.videoOn}
        stopIncomingVideo={stopIncomingVideo}
        onSelectAudio={media.switchAudioDevice}
        onSelectSpeaker={media.setSelectedSpeakerId}
        onSelectVideo={media.switchVideoDevice}
        onToggleAudio={handleToggleAudio}
        onToggleVideo={handleToggleVideo}
        onToggleStopIncomingVideo={() => setStopIncomingVideo((v) => !v)}
      />
    </div>
  );
}
