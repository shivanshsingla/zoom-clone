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
   - Sender identity (`participant_id`, `display_name`, `role`, `admitted`) is derived strictly on the server from the verified SQLite `Participant` record.
4. **Waiting Room Isolation:** If `participant.admitted` is `False`, the socket is registered in `ws_manager.waiting_rooms[code]` (separate from `ws_manager.rooms[code]`). While waiting:
   - The client receives `authenticated` (`admitted: false`, `ice_servers: []`) and `waiting_room_state`.
   - Only `ping` is accepted; media signaling, chat, and reactions are blocked (`waiting_room_unadmitted`) and never broadcast to waiting clients.
   - Authenticated hosts in `ws_manager.rooms[code]` receive `waiting_room_list`.

---

## 2. Client-to-Server Events

| Event `type` | Payload Fields | Auth / Role | Purpose |
| :--- | :--- | :--- | :--- |
| `authenticate` | `session_token`, `audio_on?`, `video_on?` | Required first frame | Authenticate participant session into room or waiting room |
| `ping` | `ts?` | Authenticated | Keepalive heartbeat |
| `media_state` | `audio_on`, `video_on` | Admitted | Broadcast mic/camera state (enforces `allow_participant_unmute` / `allow_participant_video` for guests) |
| `screen_share_state` | `screen_sharing` | Admitted | Broadcast screen-share state (enforces `allow_participant_share` for guests) |
| `chat_message` | `text` (`1..1000`), `target_participant_id?` | Admitted | Send group chat or private DM (enforces `allow_participant_chat` for guests) |
| `reaction` | `emoji` (`1..16` chars) | Admitted | Send temporary emoji reaction |
| `hand_state` | `hand_raised` (bool) | Admitted | Persistent Raise Hand / Lower Hand status |
| `status_state` | `status_badge` (`yes`\|`no`\|`slow_down`\|`speed_up`\|`coffee`\|`brb`\|`null`) | Admitted | Persistent status badge (synced in `room_state`) |
| `rename_self` | `display_name`, `target_participant_id?` | Admitted (Host for target; respects `allow_participant_rename` for self) | Rename participant in SQLite and broadcast |
| `update_permissions` | `permissions` (`waiting_room_enabled`, `is_locked`, `allow_participant_*`, `turn_all_off`) | **Host only** | Persist meeting controls/permissions in SQLite and broadcast `permissions_updated` |
| `admit_participant` | `target_participant_id` | **Host only** | Admit waiting participant into active room & deliver `ice_servers` + `room_state` |
| `admit_all` | *(none)* | **Host only** | Admit all waiting participants |
| `mute_all` | *(none)* | **Host only** | Request all non-host participants to mute |
| `mute_participant` | `target_participant_id` | **Host only** | Request a specific guest to mute |
| `stop_participant_video` | `target_participant_id` | **Host only** | Request a specific guest to stop camera |
| `remove_participant` | `target_participant_id` | **Host only** | Remove participant (active or waiting) and invalidate SQLite session |

---

## 3. Participant-to-Participant Signaling (Relayed via Server)

All three events require both sender and `target_participant_id` to be admitted inside the **same active `meeting_code` room** (cross-room or unadmitted targets return `target_not_in_room`). The server always sets `from_participant_id` from the authenticated socket.

| Event `type` | Client -> Server Fields | Relayed Server -> Target Fields |
| :--- | :--- | :--- |
| `offer` | `target_participant_id`, `sdp` | `type`, `from_participant_id`, `target_participant_id`, `sdp` |
| `answer` | `target_participant_id`, `sdp` | `type`, `from_participant_id`, `target_participant_id`, `sdp` |
| `ice_candidate` | `target_participant_id`, `candidate` | `type`, `from_participant_id`, `target_participant_id`, `candidate` |

---

## 4. Server-to-Client Events

| Event `type` | Recipient | Payload Fields | Meaning |
| :--- | :--- | :--- | :--- |
| `authenticated` | Connecting client | `meeting_code`, `participant_id`, `display_name`, `role`, `admitted`, `permissions`, `ice_servers` | Confirms auth & delivers permissions/STUN/TURN config |
| `waiting_room_state` | Unadmitted guest | `meeting_code`, `meeting_title`, `admitted` (`false`) | Holds guest in Waiting Room UI |
| `waiting_room_list` | Hosts in room | `participants[]` | Current waiting room queue |
| `admitted` | Admitted guest | `meeting_code`, `participant_id`, `permissions`, `ice_servers` | Signals admission into active room |
| `room_state` | Admitted client | `meeting_code`, `meeting_status`, `permissions`, `participants[]` | Active peers + media, share, hand & status states |
| `participant_joined` | Other room peers | `participant` (`participant_id`, `display_name`, `role`, `audio_on`, `video_on`, `screen_sharing`, `hand_raised`, `status_badge`) | New peer connected/admitted |
| `participant_left` | Remaining peers | `participant_id`, `reason` (`left` \| `disconnected` \| `removed`) | Peer departed; close its `RTCPeerConnection` |
| `permissions_updated` | All room peers | `permissions` | Live host-tool settings update |
| `media_state` | All room peers | `participant_id`, `audio_on`, `video_on` | Update UI mute/camera indicators |
| `screen_share_state` | All room peers | `participant_id`, `screen_sharing` | Toggle spotlight screen-share layout |
| `hand_state` | All room peers | `participant_id`, `display_name`, `hand_raised` | Sync Raise/Lower Hand |
| `status_state` | All room peers | `participant_id`, `display_name`, `status_badge` | Sync status badge (`BRB`, `Yes`, etc.) |
| `participant_renamed` | All room peers | `participant_id`, `display_name` | Update participant display name |
| `force_mute` | Target / Non-host peers | `issued_by`, `reason` | Client disables local audio track |
| `force_video_off` | Target / Non-host peers | `issued_by`, `reason` | Client stops & releases local video track |
| `force_stop_share` | Non-host sharers | `reason` | Client stops outgoing screen share |
| `participant_removed` | Target guest | `reason` | Guest removed; close media and redirect |
| `meeting_ended` | Room + Waiting peers | `meeting_code`, `reason` | Host ended meeting; close all media & exit |
| `chat_message` | Room or DM pair | `id`, `sender_id`, `sender_name`, `sender_role`, `target_participant_id`, `target_name`, `is_private`, `text`, `timestamp` | Live room chat / DM entry |
| `reaction` | All room peers | `participant_id`, `display_name`, `emoji` | Temporary room emoji reaction |
| `pong` | Sender | `ts` | Heartbeat reply |
| `error` | Sender | `code`, `message` | Validation, auth, or permission error |

---

## 5. Lifecycle Timers & Custom Close Codes
- **Reconnect Grace (`WS_RECONNECT_GRACE_SECONDS = 2.5`):** Brief page refreshes replace `connection_id` without removing the participant.
- **Abandoned Empty Meeting Grace (`WS_EMPTY_MEETING_GRACE_SECONDS = 30`):** Once a previously occupied active meeting reaches 0 connected participants (all tabs closed), the server waits 30 seconds (cancelling if anyone reconnects/rejoins) and then completes the meeting in SQLite (`status="completed"`, `ended_at=now`) so abandoned meetings do not stay active forever.
- **Close Codes:** `1008` (Disallowed `Origin`), `4001` (Replaced connection), `4400` (Invalid `meeting_code`), `4401` (Auth failure/timeout), `4403` (Inactive/ended/removed session), `4404` (Not found).
