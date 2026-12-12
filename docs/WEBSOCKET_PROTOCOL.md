# WebSocket Event Protocol

**Endpoint:** `ws://<backend-host>/ws/meetings/{meeting_code}` (`wss://` in production)  
**Transport Scope:** Control and signaling JSON messages only (never raw audio/video media).  
**Max Message Size:** `WS_MAX_MESSAGE_BYTES` (default `65536` bytes).  
**Auth Timeout:** `WS_AUTH_TIMEOUT_SECONDS` (default `10` seconds).

---

## 1. Connection & Authentication Rules
1. Client opens a WebSocket to `/ws/meetings/{meeting_code}`. Credentials are **never** passed in the URL or query parameters.
2. Backend checks the `Origin` header (when present) against `CORS_ORIGINS`. Disallowed origins close with `1008`.
3. Client must send an `authenticate` JSON frame as its first message within `10s`:
   - Backend verifies `meeting_code` exists and has `status == "active"`.
   - Backend hashes `session_token` with `APP_SECRET_KEY` and verifies it belongs to an active `Participant` (`left_at IS NULL`) in that exact `meeting_code`.
   - Sender identity (`participant_id`, `display_name`, `role`) is derived strictly on the server from the verified SQLite `Participant` record.
4. No signaling or room control message is processed before authentication succeeds.

---

## 2. Client-to-Server Events

| Event `type` | Payload Fields | Auth / Role | Purpose |
| :--- | :--- | :--- | :--- |
| `authenticate` | `session_token`, `audio_on?`, `video_on?` | Required first frame | Authenticate participant session into room |
| `ping` | `ts?` | Authenticated | Keepalive heartbeat |
| `media_state` | `audio_on`, `video_on` | Authenticated | Broadcast mic/camera state change |
| `screen_share_state` | `screen_sharing` | Authenticated | Broadcast screen-share start/stop |
| `chat_message` | `text` (`1..1000` chars) | Authenticated | Send transient room chat message |
| `reaction` | `emoji` (`1..16` chars) | Authenticated | Send floating reaction |
| `mute_all` | *(none)* | **Host only** | Request all non-host participants to mute |
| `remove_participant` | `target_participant_id` | **Host only** | Eject participant and invalidate their session |

---

## 3. Participant-to-Participant Signaling (Relayed via Server)

All three events require `target_participant_id` to belong to the **same active `meeting_code` room** (cross-room targets return `target_not_in_room`). The server always overwrites `from_participant_id` with the authenticated sender's ID.

| Event `type` | Client -> Server Fields | Relayed Server -> Target Fields |
| :--- | :--- | :--- |
| `offer` | `target_participant_id`, `sdp` | `type`, `from_participant_id`, `target_participant_id`, `sdp` |
| `answer` | `target_participant_id`, `sdp` | `type`, `from_participant_id`, `target_participant_id`, `sdp` |
| `ice_candidate` | `target_participant_id`, `candidate` | `type`, `from_participant_id`, `target_participant_id`, `candidate` |

---

## 4. Server-to-Client Events

| Event `type` | Recipient | Payload Fields | Meaning |
| :--- | :--- | :--- | :--- |
| `authenticated` | Connecting client | `meeting_code`, `participant_id`, `display_name`, `role`, `ice_servers` | Confirms auth & delivers STUN/TURN config |
| `room_state` | Connecting client | `meeting_code`, `meeting_status`, `participants[]` | Full list of active peers + media states |
| `participant_joined` | Other room peers | `participant` (`participant_id`, `display_name`, `role`, `audio_on`, `video_on`, `screen_sharing`) | New peer connected |
| `participant_left` | Remaining peers | `participant_id`, `reason` (`left` \| `disconnected` \| `removed`) | Peer departed; close its `RTCPeerConnection` |
| `media_state` | All room peers | `participant_id`, `audio_on`, `video_on` | Update UI mute/camera badges |
| `screen_share_state` | All room peers | `participant_id`, `screen_sharing` | Toggle spotlight screen-share layout |
| `force_mute` | Non-host peers | `issued_by`, `reason` | Client disables local audio track |
| `participant_removed` | Target guest | `reason` | Guest ejected; close media and redirect |
| `meeting_ended` | All room peers | `meeting_code`, `reason` | Host ended meeting; close all media & exit |
| `chat_message` | All room peers | `id`, `sender_id`, `sender_name`, `sender_role`, `text`, `timestamp` | Live room chat entry |
| `reaction` | All room peers | `participant_id`, `display_name`, `emoji` | Live room emoji burst |
| `pong` | Sender | `ts` | Heartbeat reply |
| `error` | Sender | `code`, `message` | Validation, auth, or permission error |

---

## 5. Custom Close Codes
- `1008`: Disallowed `Origin` header
- `4001`: Replaced by newer WebSocket connection for same `participant_id` (e.g., page refresh)
- `4400`: Invalid `meeting_code` format
- `4401`: Auth timeout, invalid JSON, or invalid `session_token`
- `4403`: Meeting not active / ended / session closed or removed
- `4404`: Meeting not found
