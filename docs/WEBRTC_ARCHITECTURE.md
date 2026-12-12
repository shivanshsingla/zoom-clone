# WebRTC & Signaling Architecture Guide

This guide explains how the Zoom clone delivers real-time multi-user audio, video, screen sharing, and host moderation using Next.js, FastAPI WebSockets, SQLite, and WebRTC.

---

## 1. Why WebSockets Are Required
WebRTC allows browsers to stream audio and video **directly between peers**, but two browsers do not initially know each other's IP addresses, ports, or media codecs. They need a **signaling channel** to coordinate:
- **Who is in the room right now?** (`room_state`, `participant_joined`, `participant_left`)
- **How do we exchange media capabilities and network addresses?** (`offer`, `answer`, `ice_candidate`)
- **How do mute indicators, screen-share layout, chat, and host controls sync instantly?** (`media_state`, `force_mute`, `participant_removed`, `meeting_ended`)

HTTP REST polling cannot push instant events (like a host ending the meeting or a peer sending an ICE candidate) with low latency. A persistent **FastAPI WebSocket** (`/ws/meetings/{meeting_code}`) solves this without carrying any raw audio or video bytes.

---

## 2. How WebRTC Works (Offer, Answer & ICE)
1. **Media Capture & Hardware Release:** `useMediaDevices` calls `navigator.mediaDevices.getUserMedia()` (and `getDisplayMedia()` for screen share) to manage audio/video tracks:
   - Turning **Stop Video** stops all application-owned camera tracks (`MediaStreamTrack.stop()`), releases the physical webcam indicator LED, leaves microphone audio active, and swaps outgoing WebRTC video senders to `null` via `RTCRtpSender.replaceTrack(null)` without SDP renegotiation.
   - Turning **Video** back on reacquires the selected camera device (`selectedVideoId`) and restores video across peer connections via `replaceTrack(newVideoTrack)`.
   - Screen sharing with **Share sound** mixes microphone and captured display audio in a Web Audio `AudioContext` -> `MediaStreamAudioDestinationNode` without routing to `ctx.destination` (avoiding local feedback) so muting the microphone (`micGain.gain.value = 0` / track mute) does not mute shared screen/tab audio. If the browser/source returns no audio track, sharing continues as video-only with an explicit notice.
2. **Peer Connection (`RTCPeerConnection`):** For every remote participant in the room, `useWebRTC` creates one `RTCPeerConnection` with pre-allocated `sendrecv` audio and video transceivers.
   - Pre-allocating transceivers means a participant who denies camera/mic permission can **still receive** remote audio/video, and can later turn on their mic/cam via `sender.replaceTrack()` without recreating connections.
3. **SDP Offer & Answer:**
   - **SDP (Session Description Protocol)** describes supported codecs (Opus audio, VP8/H.264 video) and media directions.
   - One peer creates an **SDP Offer** (`setLocalDescription()`), sends it over the WebSocket (`type: "offer"`), and the other peer applies it (`setRemoteDescription()`), generates an **SDP Answer** (`setLocalDescription()`), and sends it back (`type: "answer"`).
4. **Perfect Negotiation (Collision Prevention):**
   - When 2 or 3 participants join simultaneously, both sides may try to send offers at once ("glare").
   - Each pair assigns a deterministic **polite** peer (`selfParticipantId < remoteParticipantId`) and an **impolite** peer. If offers collide, the polite peer rolls back its local offer and accepts the incoming offer, while the impolite peer ignores the colliding offer.
5. **ICE Candidates (Finding a Network Path):**
   - While negotiating SDP, each browser's ICE agent discovers candidate IP:port pairs (`host`, `srflx`, `relay`) and sends them over the WebSocket (`type: "ice_candidate"`).
   - If a candidate arrives before `setRemoteDescription()` completes, `useWebRTC` **buffers it** in memory and flushes it immediately once the remote description is set.

---

## 3. STUN and TURN
- **STUN (`stun:stun.l.google.com:19302`):** Tells a browser its public IP/port behind a standard home NAT so peers can connect directly. STUN works well on local networks and consumer routers, **but fails across symmetric NATs or strict corporate/campus firewalls.**
- **TURN (Traversal Using Relays around NAT):** Acts as a fallback media relay server when direct peer-to-peer UDP/TCP fails.
  - Our backend configures TURN via environment variables (`WEBRTC_TURN_URLS`, `WEBRTC_TURN_SHARED_SECRET` or `WEBRTC_TURN_USERNAME`/`WEBRTC_TURN_CREDENTIAL`) and returns ICE configuration only to authenticated room participants via `GET /api/meetings/{code}/ice-servers` and the WebSocket `authenticated` message.
  - Using `WEBRTC_TURN_SHARED_SECRET` mints **short-lived HMAC-SHA1 TURN credentials** so permanent secrets are never exposed to browsers.

---

## 4. Peer-to-Peer Mesh Architecture & Scalability Limits
Every participant maintains a direct `RTCPeerConnection` to every other participant ($N - 1$ connections per browser, $\frac{N(N-1)}{2}$ total links):
- **2 participants:** 1 peer connection per user
- **3 participants:** 2 peer connections per user (3 total)
- **4 participants:** 3 peer connections per user (6 total)

**Scalability limitation:** Mesh works smoothly for small meetings (**2–6 participants**) and requires zero media server infrastructure. Unlike production Zoom (which uses an **SFU — Selective Forwarding Unit** so each client uploads only 1 stream to a media server), mesh upload bandwidth and CPU encoding scale linearly with participant count and degrade above ~6–8 video participants. Also, the in-memory `MeetingConnectionManager` assumes a **single Uvicorn worker process**.

---

## 5. Participant Lifecycle, Host Authorization & Disconnect Handling
1. **Join (`POST /api/meetings/{code}/join`):** Server checks meeting is `active`, validates `display_name`, assigns `role` (`"host"` only if `X-Host-Token` matches `meetings.host_token_hash`, else `"participant"`), and issues an opaque `session_token` (stored hashed in `participants.session_token_hash`).
2. **WebSocket Auth:** Client sends `{ type: "authenticate", session_token }` inside the first frame; server verifies SQLite state (`left_at IS NULL`, meeting `active`).
3. **Host Controls:** `mute_all`, `remove_participant`, and `POST /end` check server-side `role == "host"` / `X-Host-Token`. Guests receive `403` / `forbidden` if attempted.
   - *Note:* In P2P WebRTC without an SFU, `force_mute` disables the client's local audio track cooperatively and cannot prevent a modified client from re-enabling its own mic; `remove_participant` and `end_meeting` **do** enforce server-side session invalidation in SQLite and close the WebSocket immediately.
4. **Refresh & Unexpected Disconnect Grace Period:**
   - When a user refreshes the page, `sessionStorage` keeps their `session_token`, and the new WebSocket replaces the old `connection_id` within `WS_RECONNECT_GRACE_SECONDS` (`2.5s` default), cancelling disconnect cleanup so no duplicate participant row is created.
   - If a user closes the tab without clicking Leave, the grace timer expires after `2.5s`, marks `Participant.left_at` in SQLite, removes the peer from memory, and broadcasts `participant_left` to everyone else.
