"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

/**
 * WebRTC peer-to-peer mesh manager using W3C Perfect Negotiation.
 *
 * Key design choices:
 * - Deterministic politeness: polite = selfParticipantId < remoteParticipantId
 *   prevents offer glare when multiple peers join simultaneously.
 * - Pre-allocated sendrecv audio & video transceivers allow trackless joiners
 *   to receive remote audio/video immediately and later enable mic/camera/screen
 *   via RTCRtpSender.replaceTrack() without recreating peer connections.
 * - ICE candidates arriving before setRemoteDescription are buffered and flushed
 *   as soon as the remote description is applied.
 */
export function useWebRTC({
  selfParticipantId,
  iceServers = DEFAULT_ICE_SERVERS,
  localStream,
  screenStream,
  outgoingAudioTrack = null,
  sendSignal,
}) {
  const [remoteStreams, setRemoteStreams] = useState({});
  const [remoteSpeaking, setRemoteSpeaking] = useState({});
  const [peerStates, setPeerStates] = useState({});

  const peersRef = useRef(new Map());
  const analyzersRef = useRef(new Map());
  const iceServersRef = useRef(iceServers);
  const sendSignalRef = useRef(sendSignal);
  const localAudioTrackRef = useRef(null);
  const localVideoTrackRef = useRef(null);

  useEffect(() => {
    iceServersRef.current =
      Array.isArray(iceServers) && iceServers.length > 0
        ? iceServers
        : DEFAULT_ICE_SERVERS;
  }, [iceServers]);

  useEffect(() => {
    sendSignalRef.current = sendSignal;
  }, [sendSignal]);

  const activeAudioTrack =
    outgoingAudioTrack || localStream?.getAudioTracks?.()[0] || null;
  const activeVideoTrack =
    screenStream?.getVideoTracks?.()[0] || localStream?.getVideoTracks?.()[0] || null;

  // Replace tracks cleanly on all existing peer connections when devices or screen share change
  useEffect(() => {
    localAudioTrackRef.current = activeAudioTrack;
    localVideoTrackRef.current = activeVideoTrack;
    peersRef.current.forEach((entry) => {
      if (entry.audioSender) {
        entry.audioSender.replaceTrack(activeAudioTrack).catch(() => {});
      }
      if (entry.videoSender) {
        entry.videoSender.replaceTrack(activeVideoTrack).catch(() => {});
      }
    });
  }, [activeAudioTrack, activeVideoTrack]);

  const stopRemoteAnalyzer = useCallback((remoteId) => {
    const existing = analyzersRef.current.get(remoteId);
    if (existing) {
      if (existing.rafId) cancelAnimationFrame(existing.rafId);
      if (existing.ctx && existing.ctx.state !== "closed") {
        existing.ctx.close().catch(() => {});
      }
      analyzersRef.current.delete(remoteId);
    }
    setRemoteSpeaking((prev) => {
      if (!(remoteId in prev)) return prev;
      const next = { ...prev };
      delete next[remoteId];
      return next;
    });
  }, []);

  const attachRemoteAudioAnalyzer = useCallback(
    (remoteId, stream) => {
      stopRemoteAnalyzer(remoteId);
      if (!stream || stream.getAudioTracks().length === 0) return;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastSpeaking = false;

        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const speaking = sum / data.length > 14;
          if (speaking !== lastSpeaking) {
            lastSpeaking = speaking;
            setRemoteSpeaking((prev) => ({ ...prev, [remoteId]: speaking }));
          }
          const entry = analyzersRef.current.get(remoteId);
          if (entry) {
            entry.rafId = requestAnimationFrame(tick);
          }
        };

        const rafId = requestAnimationFrame(tick);
        analyzersRef.current.set(remoteId, { ctx, rafId });
      } catch {
        // Ignore AudioContext restriction errors
      }
    },
    [stopRemoteAnalyzer]
  );

  const removePeer = useCallback(
    (remoteId) => {
      const entry = peersRef.current.get(remoteId);
      if (entry) {
        try {
          entry.pc.onnegotiationneeded = null;
          entry.pc.onicecandidate = null;
          entry.pc.ontrack = null;
          entry.pc.onconnectionstatechange = null;
          entry.pc.close();
        } catch {
          // Ignore close errors
        }
        peersRef.current.delete(remoteId);
      }
      stopRemoteAnalyzer(remoteId);
      setRemoteStreams((prev) => {
        if (!(remoteId in prev)) return prev;
        const next = { ...prev };
        delete next[remoteId];
        return next;
      });
      setPeerStates((prev) => {
        if (!(remoteId in prev)) return prev;
        const next = { ...prev };
        delete next[remoteId];
        return next;
      });
    },
    [stopRemoteAnalyzer]
  );

  const closeAllPeers = useCallback(() => {
    for (const remoteId of Array.from(peersRef.current.keys())) {
      removePeer(remoteId);
    }
  }, [removePeer]);

  const ensurePeer = useCallback(
    (remoteId) => {
      if (!selfParticipantId || remoteId === selfParticipantId) return null;
      const existing = peersRef.current.get(remoteId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const remoteStream = new MediaStream();
      const polite = selfParticipantId < remoteId;

      // Pre-create sendrecv transceivers so media can always be received or replaced later
      const audioTransceiver = pc.addTransceiver("audio", { direction: "sendrecv" });
      const videoTransceiver = pc.addTransceiver("video", { direction: "sendrecv" });

      if (localAudioTrackRef.current) {
        audioTransceiver.sender.replaceTrack(localAudioTrackRef.current).catch(() => {});
      }
      if (localVideoTrackRef.current) {
        videoTransceiver.sender.replaceTrack(localVideoTrackRef.current).catch(() => {});
      }

      const entry = {
        pc,
        polite,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        pendingCandidates: [],
        audioSender: audioTransceiver.sender,
        videoSender: videoTransceiver.sender,
        remoteStream,
      };
      peersRef.current.set(remoteId, entry);

      pc.onicecandidate = ({ candidate }) => {
        if (!candidate) return;
        sendSignalRef.current?.({
          type: "ice_candidate",
          target_participant_id: remoteId,
          candidate: candidate.toJSON(),
        });
      };

      pc.ontrack = ({ track }) => {
        const alreadyHas = entry.remoteStream
          .getTracks()
          .some((t) => t.id === track.id);
        if (!alreadyHas) {
          entry.remoteStream.addTrack(track);
        }

        // Create a cloned MediaStream reference so React video/audio elements re-bind cleanly
        const updatedStream = new MediaStream(entry.remoteStream.getTracks());
        setRemoteStreams((prev) => ({
          ...prev,
          [remoteId]: updatedStream,
        }));

        if (track.kind === "audio") {
          attachRemoteAudioAnalyzer(remoteId, updatedStream);
        }

        track.onended = () => {
          entry.remoteStream.removeTrack(track);
          const remaining = new MediaStream(entry.remoteStream.getTracks());
          setRemoteStreams((prev) => ({ ...prev, [remoteId]: remaining }));
        };
      };

      pc.onconnectionstatechange = () => {
        setPeerStates((prev) => ({
          ...prev,
          [remoteId]: pc.connectionState,
        }));
      };

      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendSignalRef.current?.({
              type: "offer",
              target_participant_id: remoteId,
              sdp: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
          }
        } catch {
          // Handled safely by Perfect Negotiation collision recovery
        } finally {
          entry.makingOffer = false;
        }
      };

      return entry;
    },
    [selfParticipantId, attachRemoteAudioAnalyzer]
  );

  const syncPeers = useCallback(
    (participantIds) => {
      if (!selfParticipantId) return;
      const desired = new Set(participantIds.filter((id) => id !== selfParticipantId));

      // Remove stale peers
      for (const existingId of Array.from(peersRef.current.keys())) {
        if (!desired.has(existingId)) {
          removePeer(existingId);
        }
      }

      // Ensure connections for active peers
      for (const remoteId of desired) {
        ensurePeer(remoteId);
      }
    },
    [selfParticipantId, ensurePeer, removePeer]
  );

  const handleSignalingMessage = useCallback(
    async (msg) => {
      const fromId = msg?.from_participant_id;
      if (!fromId || fromId === selfParticipantId) return;

      const entry = ensurePeer(fromId);
      if (!entry) return;
      const { pc } = entry;

      if (msg.type === "offer" || msg.type === "answer") {
        const description = msg.sdp;
        if (!description) return;

        const readyForOffer =
          !entry.makingOffer &&
          (pc.signalingState === "stable" || entry.isSettingRemoteAnswerPending);
        const offerCollision = description.type === "offer" && !readyForOffer;

        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;

        try {
          entry.isSettingRemoteAnswerPending = description.type === "answer";
          await pc.setRemoteDescription(description);
          entry.isSettingRemoteAnswerPending = false;

          // Flush any buffered ICE candidates now that remoteDescription is set
          while (entry.pendingCandidates.length > 0) {
            const candidate = entry.pendingCandidates.shift();
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // Ignore invalid/obsolete ICE candidates
            }
          }

          if (description.type === "offer") {
            await pc.setLocalDescription();
            if (pc.localDescription) {
              sendSignalRef.current?.({
                type: "answer",
                target_participant_id: fromId,
                sdp: {
                  type: pc.localDescription.type,
                  sdp: pc.localDescription.sdp,
                },
              });
            }
          }
        } catch {
          entry.isSettingRemoteAnswerPending = false;
        }
        return;
      }

      if (msg.type === "ice_candidate" && msg.candidate) {
        try {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(msg.candidate);
          } else {
            entry.pendingCandidates.push(msg.candidate);
          }
        } catch {
          if (!entry.ignoreOffer) {
            // Ignore late ICE errors safely
          }
        }
      }
    },
    [selfParticipantId, ensurePeer]
  );

  /**
   * Collect live RTCPeerConnection.getStats() summary across all active peers.
   */
  const collectStats = useCallback(async () => {
    const summary = {};
    for (const [remoteId, entry] of peersRef.current.entries()) {
      try {
        const report = await entry.pc.getStats();
        let inboundAudioBytes = 0;
        let inboundVideoBytes = 0;
        let outboundAudioBytes = 0;
        let outboundVideoBytes = 0;
        report.forEach((stat) => {
          if (stat.type === "inbound-rtp" && stat.kind === "audio") {
            inboundAudioBytes += stat.bytesReceived || 0;
          } else if (stat.type === "inbound-rtp" && stat.kind === "video") {
            inboundVideoBytes += stat.bytesReceived || 0;
          } else if (stat.type === "outbound-rtp" && stat.kind === "audio") {
            outboundAudioBytes += stat.bytesSent || 0;
          } else if (stat.type === "outbound-rtp" && stat.kind === "video") {
            outboundVideoBytes += stat.bytesSent || 0;
          }
        });
        summary[remoteId] = {
          connectionState: entry.pc.connectionState,
          iceConnectionState: entry.pc.iceConnectionState,
          inboundAudioBytes,
          inboundVideoBytes,
          outboundAudioBytes,
          outboundVideoBytes,
        };
      } catch {
        // Ignore closed peer stats
      }
    }
    return summary;
  }, []);

  useEffect(() => {
    return () => {
      closeAllPeers();
    };
  }, [closeAllPeers]);

  return {
    remoteStreams,
    remoteSpeaking,
    peerStates,
    syncPeers,
    ensurePeer,
    removePeer,
    closeAllPeers,
    handleSignalingMessage,
    collectStats,
  };
}
