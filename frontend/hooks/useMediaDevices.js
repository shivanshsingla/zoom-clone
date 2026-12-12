"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Manages real local camera/microphone MediaStreams, explicit hardware track release
 * when Video is turned off, Web Audio mixing for optional system/tab screen audio,
 * device switching, active-speaker detection, and safe screen sharing lifecycle.
 */
export function useMediaDevices({
  initialAudioOn = true,
  initialVideoOn = true,
  autoRequest = true,
} = {}) {
  const [stream, setStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [mixedAudioTrack, setMixedAudioTrack] = useState(null);

  const [audioOn, setAudioOn] = useState(initialAudioOn);
  const [videoOn, setVideoOn] = useState(initialVideoOn);
  const [permissionState, setPermissionState] = useState("pending"); // pending | granted | denied | unavailable
  const [permissionError, setPermissionError] = useState("");
  const [audioDevices, setAudioDevices] = useState([]);
  const [speakerDevices, setSpeakerDevices] = useState([]);
  const [videoDevices, setVideoDevices] = useState([]);
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState("");
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [shareAudioActive, setShareAudioActive] = useState(false);
  const [shareSourceLabel, setShareSourceLabel] = useState("");
  const [shareAudioWarning, setShareAudioWarning] = useState("");

  const mountedRef = useRef(true);
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const audioOnRef = useRef(initialAudioOn);
  const videoOnRef = useRef(initialVideoOn);
  const selectedAudioIdRef = useRef("");
  const selectedSpeakerIdRef = useRef("");
  const selectedVideoIdRef = useRef("");

  // Async operation sequence counters prevent race conditions on rapid toggles / unmounts
  const videoOpSeqRef = useRef(0);
  const audioOpSeqRef = useRef(0);
  const shareOpSeqRef = useRef(0);

  // Web Audio mixer state (mixes mic + screen audio without local speaker playback)
  const mixerRef = useRef(null);

  useEffect(() => {
    audioOnRef.current = audioOn;
  }, [audioOn]);

  useEffect(() => {
    videoOnRef.current = videoOn;
  }, [videoOn]);

  useEffect(() => {
    selectedAudioIdRef.current = selectedAudioId;
  }, [selectedAudioId]);

  useEffect(() => {
    selectedVideoIdRef.current = selectedVideoId;
  }, [selectedVideoId]);

  const enumerate = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!mountedRef.current) return;
      const mics = devices.filter((d) => d.kind === "audioinput");
      const speakers = devices.filter((d) => d.kind === "audiooutput");
      const cams = devices.filter((d) => d.kind === "videoinput");
      setAudioDevices(mics);
      setSpeakerDevices(speakers);
      setVideoDevices(cams);
      if (!selectedAudioIdRef.current && mics[0]?.deviceId) {
        selectedAudioIdRef.current = mics[0].deviceId;
        setSelectedAudioId(mics[0].deviceId);
      }
      if (!selectedSpeakerIdRef.current && speakers[0]?.deviceId) {
        selectedSpeakerIdRef.current = speakers[0].deviceId;
        setSelectedSpeakerId(speakers[0].deviceId);
      }
      if (!selectedVideoIdRef.current && cams[0]?.deviceId) {
        selectedVideoIdRef.current = cams[0].deviceId;
        setSelectedVideoId(cams[0].deviceId);
      }
    } catch {
      // Ignore enumeration errors
    }
  }, []);

  const cleanupAudioMixer = useCallback(() => {
    const existing = mixerRef.current;
    mixerRef.current = null;
    if (existing) {
      try {
        existing.micSource?.disconnect();
        existing.displaySource?.disconnect();
        existing.micGain?.disconnect();
        existing.displayGain?.disconnect();
      } catch {
        // Ignore disconnect failures
      }
      try {
        existing.destStream?.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
      if (existing.ctx && existing.ctx.state !== "closed") {
        existing.ctx.close().catch(() => {});
      }
    }
    if (mountedRef.current) {
      setMixedAudioTrack(null);
    }
  }, []);

  const rebuildStreamFromTracks = useCallback((audioTracks, videoTracks) => {
    const combined = [...audioTracks, ...videoTracks].filter(
      (t) => t && t.readyState === "live"
    );
    const nextStream = combined.length > 0 ? new MediaStream(combined) : null;
    streamRef.current = nextStream;
    if (mountedRef.current) {
      setStream(nextStream);
    }
    return nextStream;
  }, []);

  /**
   * Synchronize Web Audio mixer when sharing display audio so microphone mute
   * does not silence shared screen audio, while never playing screen audio locally.
   */
  const syncScreenAudioMixer = useCallback(() => {
    const displayAudio = screenStreamRef.current?.getAudioTracks?.()?.[0] || null;
    if (!displayAudio || displayAudio.readyState !== "live") {
      cleanupAudioMixer();
      return null;
    }

    const micAudio = streamRef.current?.getAudioTracks?.()?.[0] || null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      // Fallback if Web Audio API unavailable: transmit display audio directly
      if (mountedRef.current) setMixedAudioTrack(displayAudio);
      return displayAudio;
    }

    // If mixer already exists with same mic track and display track, just update mic gain
    const current = mixerRef.current;
    if (
      current &&
      current.displayTrackId === displayAudio.id &&
      current.micTrackId === (micAudio?.id || null) &&
      current.ctx.state !== "closed"
    ) {
      if (current.micGain) {
        current.micGain.gain.value = audioOnRef.current ? 1 : 0;
      }
      return current.outputTrack;
    }

    cleanupAudioMixer();

    try {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const dest = ctx.createMediaStreamDestination();

      const displaySource = ctx.createMediaStreamSource(new MediaStream([displayAudio]));
      const displayGain = ctx.createGain();
      displayGain.gain.value = 1;
      displaySource.connect(displayGain);
      displayGain.connect(dest);

      let micSource = null;
      let micGain = null;
      if (micAudio && micAudio.readyState === "live") {
        micSource = ctx.createMediaStreamSource(new MediaStream([micAudio]));
        micGain = ctx.createGain();
        micGain.gain.value = audioOnRef.current ? 1 : 0;
        micSource.connect(micGain);
        micGain.connect(dest);
      }

      const outputTrack = dest.stream.getAudioTracks()[0] || null;
      mixerRef.current = {
        ctx,
        destStream: dest.stream,
        outputTrack,
        displaySource,
        displayGain,
        micSource,
        micGain,
        displayTrackId: displayAudio.id,
        micTrackId: micAudio?.id || null,
      };
      if (mountedRef.current) {
        setMixedAudioTrack(outputTrack);
      }
      return outputTrack;
    } catch {
      if (mountedRef.current) setMixedAudioTrack(displayAudio);
      return displayAudio;
    }
  }, [cleanupAudioMixer]);

  const stopVideoTracksOnly = useCallback(() => {
    const existing = streamRef.current;
    const preservedAudio = [];
    if (existing) {
      existing.getVideoTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      existing.getAudioTracks().forEach((t) => {
        if (t.readyState === "live") preservedAudio.push(t);
      });
    }
    rebuildStreamFromTracks(preservedAudio, []);
  }, [rebuildStreamFromTracks]);

  const stopAudioTracksOnly = useCallback(() => {
    const existing = streamRef.current;
    const preservedVideo = [];
    if (existing) {
      existing.getAudioTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      existing.getVideoTracks().forEach((t) => {
        if (t.readyState === "live") preservedVideo.push(t);
      });
    }
    rebuildStreamFromTracks([], preservedVideo);
  }, [rebuildStreamFromTracks]);

  const stopScreenShare = useCallback(() => {
    shareOpSeqRef.current += 1;
    const currentScreen = screenStreamRef.current;
    screenStreamRef.current = null;
    if (currentScreen) {
      currentScreen.getTracks().forEach((t) => {
        t.onended = null;
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
    }
    cleanupAudioMixer();
    if (mountedRef.current) {
      setScreenStream(null);
      setShareAudioActive(false);
      setShareSourceLabel("");
      setShareAudioWarning("");
    }
  }, [cleanupAudioMixer]);

  const stopAllTracks = useCallback(() => {
    videoOpSeqRef.current += 1;
    audioOpSeqRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }
    if (mountedRef.current) {
      setStream(null);
    }
    stopScreenShare();
  }, [stopScreenShare]);

  const acquireVideoOnly = useCallback(
    async ({ videoDeviceId } = {}) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (mountedRef.current) {
          setPermissionState("unavailable");
          setPermissionError("Media devices are unavailable in this browser context.");
          setVideoOn(false);
        }
        videoOnRef.current = false;
        return null;
      }

      const opSeq = ++videoOpSeqRef.current;
      const targetDevice = videoDeviceId || selectedVideoIdRef.current;
      const videoConstraint = targetDevice
        ? { deviceId: { exact: targetDevice }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { width: { ideal: 1280 }, height: { ideal: 720 } };

      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraint,
        });

        // If user toggled camera off or unmounted while getUserMedia was pending, release immediately
        if (!mountedRef.current || opSeq !== videoOpSeqRef.current || !videoOnRef.current) {
          camStream.getTracks().forEach((t) => t.stop());
          return null;
        }

        const newVideoTrack = camStream.getVideoTracks()[0];
        if (!newVideoTrack) {
          return null;
        }

        const existingAudio =
          streamRef.current?.getAudioTracks().filter((t) => t.readyState === "live") || [];
        // Stop any stale older video tracks before attaching the new track
        streamRef.current?.getVideoTracks().forEach((t) => {
          if (t.id !== newVideoTrack.id) {
            try {
              t.stop();
            } catch {
              // Ignore
            }
          }
        });

        const updated = rebuildStreamFromTracks(existingAudio, [newVideoTrack]);
        setPermissionState("granted");
        setPermissionError("");
        await enumerate();
        return updated;
      } catch (err) {
        if (!mountedRef.current || opSeq !== videoOpSeqRef.current) return null;
        videoOnRef.current = false;
        setVideoOn(false);
        setPermissionState("denied");
        setPermissionError(
          err?.name === "NotFoundError"
            ? "No camera was detected on this device."
            : "Enable camera access in your browser's address bar and retry."
        );
        await enumerate();
        return null;
      }
    },
    [enumerate, rebuildStreamFromTracks]
  );

  const acquireAudioOnly = useCallback(
    async ({ audioDeviceId } = {}) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (mountedRef.current) {
          setPermissionState("unavailable");
          setPermissionError("Media devices are unavailable in this browser context.");
          setAudioOn(false);
        }
        audioOnRef.current = false;
        return null;
      }

      const opSeq = ++audioOpSeqRef.current;
      const targetDevice = audioDeviceId || selectedAudioIdRef.current;
      const audioConstraint = targetDevice ? { deviceId: { exact: targetDevice } } : true;

      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: false,
        });

        if (!mountedRef.current || opSeq !== audioOpSeqRef.current) {
          micStream.getTracks().forEach((t) => t.stop());
          return null;
        }

        const newAudioTrack = micStream.getAudioTracks()[0];
        if (!newAudioTrack) return null;
        newAudioTrack.enabled = audioOnRef.current;

        const existingVideo =
          streamRef.current?.getVideoTracks().filter((t) => t.readyState === "live") || [];
        streamRef.current?.getAudioTracks().forEach((t) => {
          if (t.id !== newAudioTrack.id) {
            try {
              t.stop();
            } catch {
              // Ignore
            }
          }
        });

        const updated = rebuildStreamFromTracks([newAudioTrack], existingVideo);
        if (screenStreamRef.current) {
          syncScreenAudioMixer();
        }
        setPermissionState("granted");
        setPermissionError("");
        await enumerate();
        return updated;
      } catch (err) {
        if (!mountedRef.current || opSeq !== audioOpSeqRef.current) return null;
        audioOnRef.current = false;
        setAudioOn(false);
        if (!streamRef.current || streamRef.current.getVideoTracks().length === 0) {
          setPermissionState("denied");
        }
        setPermissionError(
          err?.name === "NotFoundError"
            ? "No microphone was detected on this device."
            : "Enable microphone access in your browser's address bar and retry."
        );
        await enumerate();
        return null;
      }
    },
    [enumerate, rebuildStreamFromTracks, syncScreenAudioMixer]
  );

  const requestMedia = useCallback(
    async ({
      audioDeviceId,
      videoDeviceId,
      wantAudio = true,
      wantVideo = videoOnRef.current,
    } = {}) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (mountedRef.current) {
          setPermissionState("unavailable");
          setPermissionError("Media devices are unavailable in this browser context.");
          setVideoOn(false);
        }
        videoOnRef.current = false;
        return null;
      }

      const audioOp = ++audioOpSeqRef.current;
      const videoOp = ++videoOpSeqRef.current;

      const audioTarget = audioDeviceId || selectedAudioIdRef.current;
      const videoTarget = videoDeviceId || selectedVideoIdRef.current;

      const audioConstraint = wantAudio
        ? audioTarget
          ? { deviceId: { exact: audioTarget } }
          : true
        : false;
      const videoConstraint = wantVideo
        ? videoTarget
          ? { deviceId: { exact: videoTarget }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } }
        : false;

      if (!audioConstraint && !videoConstraint) {
        stopAllTracks();
        return null;
      }

      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint,
        });

        if (
          !mountedRef.current ||
          audioOp !== audioOpSeqRef.current ||
          videoOp !== videoOpSeqRef.current
        ) {
          media.getTracks().forEach((t) => t.stop());
          return null;
        }

        // If user toggled video off before initial getUserMedia settled, release video immediately
        if (!videoOnRef.current) {
          media.getVideoTracks().forEach((t) => {
            t.stop();
            media.removeTrack(t);
          });
        }

        media.getAudioTracks().forEach((t) => {
          t.enabled = audioOnRef.current;
        });

        // Clean any previously held tracks before replacing streamRef
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // Ignore
            }
          });
        }

        const updated = rebuildStreamFromTracks(
          media.getAudioTracks(),
          media.getVideoTracks()
        );
        setPermissionState("granted");
        setPermissionError("");
        await enumerate();
        return updated;
      } catch (err) {
        if (!mountedRef.current) return null;
        // Fallback: try audio-only if combined audio+video failed (e.g. camera denied/missing)
        if (audioConstraint && videoConstraint) {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraint,
              video: false,
            });
            if (!mountedRef.current) {
              audioOnly.getTracks().forEach((t) => t.stop());
              return null;
            }
            audioOnly.getAudioTracks().forEach((t) => {
              t.enabled = audioOnRef.current;
            });
            videoOnRef.current = false;
            setVideoOn(false);
            const updated = rebuildStreamFromTracks(audioOnly.getAudioTracks(), []);
            setPermissionState("denied");
            setPermissionError(
              "Enable camera access in your browser's address bar and retry."
            );
            await enumerate();
            return updated;
          } catch {
            // Fall through to full denial state
          }
        }

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        streamRef.current = null;
        setStream(null);
        audioOnRef.current = false;
        videoOnRef.current = false;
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
    },
    [enumerate, rebuildStreamFromTracks, stopAllTracks]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (autoRequest) {
      requestMedia({
        wantAudio: true,
        wantVideo: videoOnRef.current,
      });
    }
    return () => {
      mountedRef.current = false;
      stopAllTracks();
    };
    // Run only on mount / unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Extra browser safety net to release hardware tracks on tab close / pagehide
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPageHide = () => {
      stopAllTracks();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [stopAllTracks]);

  // Detect active speaker energy on local microphone track
  useEffect(() => {
    if (!stream || !audioOn) {
      return;
    }
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length || audioTracks[0].readyState !== "live") {
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let ctx;
    let rafId;
    try {
      ctx = new AudioCtx();
      const micOnlyStream = new MediaStream([audioTracks[0]]);
      const source = ctx.createMediaStreamSource(micOnlyStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        if (mountedRef.current) setIsSpeaking(avg > 14);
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
    if (mixerRef.current?.micGain) {
      mixerRef.current.micGain.gain.value = 0;
    }
  }, []);

  const forceStopVideo = useCallback(() => {
    videoOpSeqRef.current += 1;
    videoOnRef.current = false;
    setVideoOn(false);
    stopVideoTracksOnly();
  }, [stopVideoTracksOnly]);

  const toggleAudio = useCallback(async () => {
    const next = !audioOnRef.current;
    audioOnRef.current = next;

    const currentAudioTracks =
      streamRef.current?.getAudioTracks().filter((t) => t.readyState === "live") || [];

    if (currentAudioTracks.length === 0) {
      if (next) {
        setAudioOn(true);
        const media = await acquireAudioOnly({ audioDeviceId: selectedAudioIdRef.current });
        const hasAudio = Boolean(media && media.getAudioTracks().length > 0);
        if (!hasAudio) {
          audioOnRef.current = false;
          setAudioOn(false);
          return false;
        }
        if (mixerRef.current?.micGain) {
          mixerRef.current.micGain.gain.value = 1;
        }
        return true;
      }
      setAudioOn(false);
      return false;
    }

    currentAudioTracks.forEach((t) => {
      t.enabled = next;
    });
    if (mixerRef.current?.micGain) {
      mixerRef.current.micGain.gain.value = next ? 1 : 0;
    }
    setAudioOn(next);
    return next;
  }, [acquireAudioOnly]);

  /**
   * Turning camera OFF stops & releases the physical camera track cleanly while preserving
   * audio and any active screen sharing. Turning camera ON reacquires the camera via getUserMedia().
   */
  const toggleVideo = useCallback(async () => {
    const next = !videoOnRef.current;
    videoOnRef.current = next;

    if (!next) {
      videoOpSeqRef.current += 1; // Cancel any in-flight camera acquisition
      stopVideoTracksOnly();
      setVideoOn(false);
      return false;
    }

    setVideoOn(true);
    const updated = await acquireVideoOnly({ videoDeviceId: selectedVideoIdRef.current });
    const hasLiveVideo = Boolean(
      updated && updated.getVideoTracks().some((t) => t.readyState === "live")
    );
    if (!hasLiveVideo) {
      videoOnRef.current = false;
      setVideoOn(false);
      return false;
    }
    return true;
  }, [acquireVideoOnly, stopVideoTracksOnly]);

  const switchAudioDevice = useCallback(
    async (deviceId) => {
      selectedAudioIdRef.current = deviceId;
      setSelectedAudioId(deviceId);
      await acquireAudioOnly({ audioDeviceId: deviceId });
    },
    [acquireAudioOnly]
  );

  const switchVideoDevice = useCallback(
    async (deviceId) => {
      selectedVideoIdRef.current = deviceId;
      setSelectedVideoId(deviceId);
      if (videoOnRef.current) {
        await acquireVideoOnly({ videoDeviceId: deviceId });
      }
    },
    [acquireVideoOnly]
  );

  const startScreenShare = useCallback(
    async ({ shareAudio = false, optimizeVideo = false } = {}) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
        return { status: "unsupported", hasAudio: false };
      }

      const opSeq = ++shareOpSeqRef.current;

      const videoConstraints = optimizeVideo
        ? {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            frameRate: { ideal: 30, max: 60 },
          }
        : {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            frameRate: { ideal: 20, max: 30 },
          };

      const audioConstraints = shareAudio
        ? {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          }
        : false;

      let display = null;
      try {
        display = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraints,
          audio: audioConstraints,
        });
      } catch (err) {
        // Fallback if browser rejects specific constraint hints when user didn't cancel
        if (err?.name !== "NotAllowedError" && err?.name !== "AbortError") {
          try {
            display = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: Boolean(shareAudio),
            });
          } catch {
            return { status: "cancelled", hasAudio: false };
          }
        } else {
          return { status: "cancelled", hasAudio: false };
        }
      }

      if (!mountedRef.current || opSeq !== shareOpSeqRef.current) {
        display.getTracks().forEach((t) => t.stop());
        return { status: "cancelled", hasAudio: false };
      }

      // Stop any previous screen stream cleanly before assigning the new one
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      }

      const [videoTrack] = display.getVideoTracks();
      if (videoTrack) {
        try {
          if ("contentHint" in videoTrack) {
            videoTrack.contentHint = optimizeVideo ? "motion" : "detail";
          }
        } catch {
          // Ignore unsupported contentHint assignment
        }
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }

      const [displayAudioTrack] = display.getAudioTracks();
      if (displayAudioTrack) {
        displayAudioTrack.enabled = true;
        displayAudioTrack.onended = () => {
          cleanupAudioMixer();
          if (mountedRef.current) setShareAudioActive(false);
        };
      }

      screenStreamRef.current = display;
      setScreenStream(display);
      setShareSourceLabel(videoTrack?.label || "Shared screen");

      const hasAudio = Boolean(displayAudioTrack && displayAudioTrack.readyState === "live");
      if (hasAudio) {
        syncScreenAudioMixer();
        setShareAudioActive(true);
        setShareAudioWarning("");
      } else {
        cleanupAudioMixer();
        setShareAudioActive(false);
        setShareAudioWarning(
          shareAudio
            ? "Audio sharing was unavailable for the selected source; sharing video only."
            : ""
        );
      }

      return {
        status: "started",
        hasAudio,
        sourceLabel: videoTrack?.label || "Shared screen",
      };
    },
    [cleanupAudioMixer, stopScreenShare, syncScreenAudioMixer]
  );

  const toggleScreenShare = useCallback(
    async (options = {}) => {
      if (screenStreamRef.current) {
        stopScreenShare();
        return false;
      }
      const res = await startScreenShare(options);
      if (res.status === "unsupported") return null;
      if (res.status === "cancelled") return "cancelled";
      return true;
    },
    [startScreenShare, stopScreenShare]
  );

  const micAudioTrack = stream?.getAudioTracks?.()?.[0] || null;
  const outgoingAudioTrack = mixedAudioTrack || micAudioTrack;

  return {
    stream,
    screenStream,
    outgoingAudioTrack,
    audioOn,
    videoOn,
    setAudioOn,
    setVideoOn,
    isSpeaking: Boolean(stream && audioOn && isSpeaking),
    isSharing: Boolean(screenStream),
    shareAudioActive,
    shareSourceLabel,
    shareAudioWarning,
    permissionState,
    permissionError,
    audioDevices,
    speakerDevices,
    videoDevices,
    selectedAudioId,
    selectedSpeakerId,
    setSelectedSpeakerId: (id) => {
      selectedSpeakerIdRef.current = id;
      setSelectedSpeakerId(id);
    },
    selectedVideoId,
    forceMuteAudio,
    forceStopVideo,
    toggleAudio,
    toggleVideo,
    switchAudioDevice,
    switchVideoDevice,
    startScreenShare,
    stopScreenShare,
    toggleScreenShare,
    requestMedia,
    stopAllTracks,
  };
}
