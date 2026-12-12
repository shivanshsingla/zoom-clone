"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Manages real local camera/microphone MediaStream, device enumeration,
 * permission fallback states, audio-level active-speaker detection, and screen share.
 */
export function useMediaDevices({
  initialAudioOn = true,
  initialVideoOn = true,
  autoRequest = true,
} = {}) {
  const [stream, setStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [audioOn, setAudioOn] = useState(initialAudioOn);
  const [videoOn, setVideoOn] = useState(initialVideoOn);
  const [permissionState, setPermissionState] = useState("pending"); // pending | granted | denied | unavailable
  const [permissionError, setPermissionError] = useState("");
  const [audioDevices, setAudioDevices] = useState([]);
  const [videoDevices, setVideoDevices] = useState([]);
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);

  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const audioOnRef = useRef(initialAudioOn);
  const videoOnRef = useRef(initialVideoOn);

  useEffect(() => {
    audioOnRef.current = audioOn;
  }, [audioOn]);

  useEffect(() => {
    videoOnRef.current = videoOn;
  }, [videoOn]);

  const enumerate = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      const cams = devices.filter((d) => d.kind === "videoinput");
      setAudioDevices(mics);
      setVideoDevices(cams);
      if (!selectedAudioId && mics[0]?.deviceId) setSelectedAudioId(mics[0].deviceId);
      if (!selectedVideoId && cams[0]?.deviceId) setSelectedVideoId(cams[0].deviceId);
    } catch {
      // Ignore enumeration errors
    }
  }, [selectedAudioId, selectedVideoId]);

  const stopAllTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setStream(null);
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
  }, []);

  const requestMedia = useCallback(
    async ({ audioDeviceId, videoDeviceId } = {}) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPermissionState("unavailable");
        setPermissionError("Media devices are unavailable in this browser context.");
        setVideoOn(false);
        return null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const audioConstraint = audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true;
      const videoConstraint = videoDeviceId
        ? { deviceId: { exact: videoDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { width: { ideal: 1280 }, height: { ideal: 720 } };

      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint,
        });
        media.getAudioTracks().forEach((t) => {
          t.enabled = audioOnRef.current;
        });
        media.getVideoTracks().forEach((t) => {
          t.enabled = videoOnRef.current;
        });
        streamRef.current = media;
        setStream(media);
        setPermissionState("granted");
        setPermissionError("");
        await enumerate();
        return media;
      } catch (err) {
        // Fallback: try audio-only if camera failed or is missing
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
          audioOnly.getAudioTracks().forEach((t) => {
            t.enabled = audioOnRef.current;
          });
          streamRef.current = audioOnly;
          setStream(audioOnly);
          setVideoOn(false);
          setPermissionState("denied");
          setPermissionError(
            "Enable camera access in your browser's address bar and refresh the page."
          );
          await enumerate();
          return audioOnly;
        } catch {
          setStream(null);
          setAudioOn(false);
          setVideoOn(false);
          setPermissionState("denied");
          setPermissionError(
            err?.name === "NotFoundError"
              ? "No camera or microphone was detected on this device."
              : "Enable camera access in your browser's address bar and refresh the page."
          );
          await enumerate();
          return null;
        }
      }
    },
    [enumerate]
  );

  useEffect(() => {
    if (!autoRequest) return;
    let active = true;
    (async () => {
      if (!active) return;
      await requestMedia();
    })();
    return () => {
      active = false;
      stopAllTracks();
    };
    // Run only on mount / unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Detect active speaker energy on local microphone track
  useEffect(() => {
    if (!stream || !audioOn) {
      return;
    }
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) {
      return;
    }

    let AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let ctx;
    let rafId;
    try {
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setIsSpeaking(avg > 14);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      // Ignore Web Audio failures
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {});
      }
    };
  }, [stream, audioOn]);

  const forceMuteAudio = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    audioOnRef.current = false;
    setAudioOn(false);
  }, []);

  const toggleAudio = useCallback(async () => {
    const next = !audioOn;
    audioOnRef.current = next;
    if (!streamRef.current || streamRef.current.getAudioTracks().length === 0) {
      setAudioOn(next);
      if (next) {
        const media = await requestMedia({
          audioDeviceId: selectedAudioId,
          videoDeviceId: selectedVideoId,
        });
        const hasAudio = Boolean(media && media.getAudioTracks().length > 0);
        if (!hasAudio) {
          audioOnRef.current = false;
          setAudioOn(false);
          return false;
        }
      }
      return next;
    }
    streamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setAudioOn(next);
    return next;
  }, [audioOn, requestMedia, selectedAudioId, selectedVideoId]);

  const toggleVideo = useCallback(async () => {
    const next = !videoOn;
    videoOnRef.current = next;
    if (!streamRef.current || streamRef.current.getVideoTracks().length === 0) {
      setVideoOn(next);
      if (next) {
        const media = await requestMedia({
          audioDeviceId: selectedAudioId,
          videoDeviceId: selectedVideoId,
        });
        const hasVideo = Boolean(media && media.getVideoTracks().length > 0);
        if (!hasVideo) {
          videoOnRef.current = false;
          setVideoOn(false);
          return false;
        }
      }
      return next;
    }
    streamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setVideoOn(next);
    return next;
  }, [videoOn, requestMedia, selectedAudioId, selectedVideoId]);

  const switchAudioDevice = useCallback(
    async (deviceId) => {
      setSelectedAudioId(deviceId);
      await requestMedia({ audioDeviceId: deviceId, videoDeviceId: selectedVideoId });
    },
    [requestMedia, selectedVideoId]
  );

  const switchVideoDevice = useCallback(
    async (deviceId) => {
      setSelectedVideoId(deviceId);
      await requestMedia({ audioDeviceId: selectedAudioId, videoDeviceId: deviceId });
    },
    [requestMedia, selectedAudioId]
  );

  const toggleScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
      return false;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      return null;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const [track] = display.getVideoTracks();
      if (track) {
        track.onended = () => {
          screenStreamRef.current = null;
          setScreenStream(null);
        };
      }
      screenStreamRef.current = display;
      setScreenStream(display);
      return true;
    } catch {
      return "cancelled";
    }
  }, []);

  return {
    stream,
    screenStream,
    audioOn,
    videoOn,
    setAudioOn,
    setVideoOn,
    isSpeaking: Boolean(stream && audioOn && isSpeaking),
    isSharing: Boolean(screenStream),
    permissionState,
    permissionError,
    audioDevices,
    videoDevices,
    selectedAudioId,
    selectedVideoId,
    forceMuteAudio,
    toggleAudio,
    toggleVideo,
    switchAudioDevice,
    switchVideoDevice,
    toggleScreenShare,
    requestMedia,
    stopAllTracks,
  };
}
