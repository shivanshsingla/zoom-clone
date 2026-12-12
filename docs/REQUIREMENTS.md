# Requirements Traceability Matrix

This document maps every Scaler assignment requirement to the inspected Zoom screens, frontend components, backend FastAPI/SQLite/WebSocket/WebRTC architecture, and deployment targets.

---

## 1. Functional & UI Requirement Mapping

| Assignment Requirement | Target Screens | Frontend Components | Backend / Persistence / Realtime | Reference Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Zoom-like dashboard** | Screen 1: Home Dashboard | `AppTopBar`, `WorkspaceRail`, `ClockHero`, `QuickActionGrid`, `WorkspaceFeatureChips`, `AgendaCard` | `GET /api/meetings?date=...` | [dashboard.png](references/dashboard.png) |
| **Profile and settings placeholders** | Dashboard Header, Rail (`Settings`), Profile Popover, `/settings` | `ProfileMenuPopover`, `SettingsPlaceholderView`, `WorkspaceRail` | Local storage / `GET /api/profile` placeholder | [dashboard.png](references/dashboard.png) |
| **Instant meeting creation** | Screen 2: New Meeting (`New meeting v`), Screen 5: Pre-Join, Screen 9: Meeting Room | `QuickActionGrid`, `PreJoinStage`, `MeetingRoomShell` | `POST /api/meetings` (`is_instant=true`) | [dashboard.png](references/dashboard.png), [meeting-room.png](references/meeting-room.png) |
| **Unique meeting ID** | Screen 2, Screen 6, Screen 7, Screen 11 | `ScheduleMeetingForm`, `MeetingListItem`, `InviteLinkDialog` | Backend crypto-random unique 10-digit `meeting_code` indexed `UNIQUE` in SQLite | [schedule-meeting.png](references/schedule-meeting.png), [join-meeting.png](references/join-meeting.png) |
| **Shareable invitation link** | Screen 7, Screen 10 (`+ Invite`), Screen 11: Invite Dialog | `InviteLinkDialog`, `MeetingListItem`, `ParticipantsSidebar` | Canonical route `/join/{meeting_code}` + clipboard copy + invite summary | [meeting-room.png](references/meeting-room.png) |
| **Join using ID or link** | Screen 3 & 4: Join Meeting Modal & `/join` | `JoinMeetingModal`, `JoinMeetingStandalone` | Input parser normalizes digits (`000 000 0000`) & URL paths (`/join/1234567890`) | [join-meeting.png](references/join-meeting.png), [zoom-us-join.png](references/zoom-us-join.png) |
| **Display name before joining** | Screen 5: Pre-Join (`Enter Meeting Info`) | `PreJoinStage`, `EnterMeetingInfoForm` | Required `display_name` validation + optional `Remember my name` (`localStorage`) | [prejoin.png](references/prejoin.png) |
| **Meeting existence validation** | Screen 3 & 4, `/join/[id]`, Pre-Join | `JoinMeetingModal`, `JoinMeetingStandalone`, `PreJoinStage` | `GET /api/meetings/{meeting_code}/validate` returns `404` (not found) or `410` (ended) | REA error capture (`This meeting link is invalid (3,001)`) |
| **Schedule meeting (title, description, date, time, duration)** | Screen 6: Schedule Meeting Form | `ScheduleMeetingForm` | `POST /api/meetings`, `PUT /api/meetings/{id}` persisting `title`, `description`, `scheduled_start`, `duration_minutes`, `timezone`, `passcode` | [schedule-meeting.png](references/schedule-meeting.png) |
| **Upcoming meetings** | Screen 1 (Agenda Card) & Screen 7 (`/meetings?tab=upcoming`) | `AgendaCard`, `MeetingsListView`, `MeetingListItem` | `GET /api/meetings?status=upcoming` ordered by `scheduled_start ASC` | [dashboard.png](references/dashboard.png), [schedule-meeting.png](references/schedule-meeting.png) |
| **Recent meetings** | Screen 1 (History icon) & Screen 8 (`/meetings?tab=recent`) | `MeetingsListView`, `MeetingListItem` | `GET /api/meetings?status=recent` (`ended` or past meetings) ordered newest-first | [dashboard.png](references/dashboard.png) |
| **SQLite persistence** | All data-backed screens | API client layer | SQLAlchemy models (`Meeting`, `MeetingParticipantLog`) stored in SQLite (`zoom_clone.db`) | Stack requirement |
| **Seeded sample data** | Screen 1, Screen 7, Screen 8 | `AgendaCard`, `MeetingsListView` | Idempotent startup seed populating realistic upcoming + recent meetings on empty DB | Stack requirement |
| **Live audio and video conferencing** | Screen 5 (Preview) & Screen 9 (Live Room) | `VideoPreviewCard`, `MeetingRoomShell`, `VideoGrid`, `VideoTile`, `MeetingControlBar` | WebRTC `RTCPeerConnection` mesh + STUN servers + FastAPI WebSocket signaling (`/ws/meetings/{code}`) + screen share | [prejoin.png](references/prejoin.png), [meeting-room.png](references/meeting-room.png) |
| **Participant management** | Screen 10 (Participants Sidebar) & Screen 12 (Leave/End) | `ParticipantsSidebar`, `ParticipantRow`, `EndLeaveDialog` | WebSocket presence tracking, host `mute_peer`, `mute_all`, `remove_peer`, `end_meeting` | [meeting-room.png](references/meeting-room.png) |
| **Responsive design** | All 12 screens | Tailwind/CSS responsive breakpoints (`mobile <768px`, `tablet 768–1024px`, `desktop >1024px`) | Collapsible rails, stacked Pre-Join on mobile, overlay Participants drawer, adaptive VideoGrid | [dashboard.png](references/dashboard.png), [prejoin.png](references/prejoin.png), [meeting-room.png](references/meeting-room.png) |
| **Public deployment** | All routes | Next.js production build + environment-configured API/WS URLs | FastAPI ASGI (`uvicorn`) + HTTPS/WSS reverse proxy (required for `getUserMedia` on non-localhost origins) | Stack requirement |

---

## 2. Backend Data & Realtime Contract Summary (Target Architecture)

### SQLite / SQLAlchemy Core Entities
1. **`meetings` table:**
   - `id` (PK), `meeting_code` (String, unique 10-digit code), `title` (String, required), `description` (Text, nullable), `host_name` (String), `host_secret` (String token so host retains host controls across refresh), `scheduled_start` (DateTime UTC), `duration_minutes` (Integer, default `40`), `timezone` (String), `passcode` (String, nullable), `waiting_room` (Boolean, default `false`), `is_instant` (Boolean), `status` (`"scheduled"` | `"active"` | `"ended"`), `participant_count_peak` (Integer), `created_at`, `ended_at`.
2. **`participant_sessions` table (optional lightweight log for Recent Meetings history):**
   - `id` (PK), `meeting_id` (FK), `display_name`, `role` (`"host"` | `"participant"`), `joined_at`, `left_at`.

### WebSocket Signaling & Room State Events (`/ws/meetings/{meeting_code}`)
- **Client -> Server:** `join_room`, `webrtc_offer`, `webrtc_answer`, `webrtc_ice_candidate`, `media_state`, `host_mute_peer`, `host_mute_all`, `host_remove_peer`, `end_meeting`, `chat_message`.
- **Server -> Client:** `room_state` (peer list + host identity), `peer_joined`, `peer_left`, `webrtc_offer`, `webrtc_answer`, `webrtc_ice_candidate`, `media_state_changed`, `forced_mute`, `removed_from_meeting`, `meeting_ended`, `chat_message`.

---

## 3. Explicit Scope Boundaries & Assumptions
- **In-Scope:** All 17 assignment requirements above, styled faithfully after the inspected Zoom Workplace Web Client (`Prism Light` for pre-meeting workspace, dark `#121619`/`#1E1F21` for Live Meeting Room).
- **Out-of-Scope (Enterprise Zoom features excluded per assignment focus):** Zoom Phone, Zoom Team Chat channels, AI Companion / My Notes live transcription, Cloud Recording transcoding, Zoom Docs/Whiteboards, SSO/OAuth enterprise billing, native desktop protocol launcher (`Join in Zoom Workplace app?` prompt omitted so browser joins work seamlessly).
- **Deployment Constraint:** Browsers block `navigator.mediaDevices.getUserMedia` on insecure `http://` origins (except `localhost`). Public deployment **must** serve both Next.js (`https://`) and FastAPI WebSockets (`wss://`) over TLS.
