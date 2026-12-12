"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WS_BASE_URL } from "@/lib/api";

const TERMINAL_CLOSE_CODES = new Set([1000, 1008, 4001, 4400, 4401, 4403, 4404]);

/**
 * Reusable WebSocket hook for FastAPI /ws/meetings/{meeting_code}.
 *
 * Handles:
 * - Initial 'authenticate' message using opaque session_token (never in URL)
 * - Heartbeat ping/pong
 * - Bounded exponential backoff reconnect on transient network drops
 * - React Strict Mode double-mount safety via generation counters
 */
export function useMeetingSocket({
  meetingCode,
  sessionToken,
  initialAudioOn = true,
  initialVideoOn = true,
  enabled = true,
  onMessage,
}) {
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [connectionError, setConnectionError] = useState("");

  const wsRef = useRef(null);
  const onMessageRef = useRef(onMessage);
  const reconnectTimerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const generationRef = useRef(0);
  const attemptRef = useRef(0);
  const terminalRef = useRef(false);
  const audioRef = useRef(initialAudioOn);
  const videoRef = useRef(initialVideoOn);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    audioRef.current = initialAudioOn;
  }, [initialAudioOn]);

  useEffect(() => {
    videoRef.current = initialVideoOn;
  }, [initialVideoOn]);

  const sendMessage = useCallback((payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const closeSocket = useCallback((code = 1000, reason = "Client closed") => {
    terminalRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close(code, reason);
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    setConnectionStatus("disconnected");
  }, []);

  useEffect(() => {
    if (!enabled || !meetingCode || !sessionToken) {
      return;
    }

    terminalRef.current = false;
    const myGen = ++generationRef.current;

    const connect = () => {
      if (terminalRef.current || myGen !== generationRef.current) return;

      const url = `${WS_BASE_URL}/ws/meetings/${meetingCode}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (myGen !== generationRef.current) {
          ws.close(1000, "Stale connection");
          return;
        }
        attemptRef.current = 0;
        setConnectionError("");
        ws.send(
          JSON.stringify({
            type: "authenticate",
            session_token: sessionToken,
            audio_on: audioRef.current,
            video_on: videoRef.current,
          })
        );

        if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping", ts: Date.now() }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (myGen !== generationRef.current) return;
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.type === "authenticated") {
          setConnectionStatus("connected");
          setConnectionError("");
        } else if (data.type === "meeting_ended" || data.type === "participant_removed") {
          terminalRef.current = true;
        } else if (data.type === "error") {
          if (
            data.code === "unauthorized" ||
            data.code === "meeting_ended" ||
            data.code === "session_closed" ||
            data.code === "not_found"
          ) {
            terminalRef.current = true;
            setConnectionError(data.message || "Session unauthorized.");
            setConnectionStatus("error");
          }
        }

        onMessageRef.current?.(data);
      };

      ws.onerror = () => {
        if (myGen !== generationRef.current) return;
        setConnectionError("WebSocket connection interrupted.");
      };

      ws.onclose = (evt) => {
        if (myGen !== generationRef.current) return;
        if (heartbeatTimerRef.current) {
          clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = null;
        }
        if (wsRef.current === ws) {
          wsRef.current = null;
        }

        if (terminalRef.current || TERMINAL_CLOSE_CODES.has(evt.code)) {
          setConnectionStatus((prev) => (prev === "error" ? "error" : "disconnected"));
          return;
        }

        // Exponential backoff bounded to 10s, max 6 retries
        const attempt = attemptRef.current;
        if (attempt >= 6) {
          setConnectionStatus("error");
          setConnectionError("Unable to reconnect to the meeting server.");
          return;
        }

        attemptRef.current += 1;
        const delayMs = Math.min(10000, 1000 * Math.pow(2, attempt));
        setConnectionStatus("reconnecting");
        reconnectTimerRef.current = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      generationRef.current += 1;
      terminalRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, "Component unmounted");
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
    };
  }, [enabled, meetingCode, sessionToken]);

  return {
    connectionStatus,
    connectionError,
    sendMessage,
    closeSocket,
  };
}
