# User Flows — Zoom Web Application Reference

This document details the step-by-step user journeys for the Zoom clone, grounded in the observed flows from `docs/references/` and REA scenarios (`app.zoom.us/wc`, `zoom.us/join`), with WebRTC/WebSocket/SQLite implementation flows specified cleanly for the target stack.

---

## 1. Instant Meeting Creation (`New meeting`)
**Entry Point:** Home Dashboard ([dashboard.png](references/dashboard.png))

1. User views the Home Dashboard (`/`).
2. User clicks the orange `#FF742E` **New meeting** tile (or opens the `v` caret to toggle `Start with video` / `Use Personal Meeting ID` **[Assumed submenu]**).
3. Frontend sends `POST /api/meetings` with `{ is_instant: true, title: "Instant Meeting", host_name, start_video }`.
4. Backend generates a unique 10-digit Meeting ID (e.g., `842 190 4312`), persists the meeting in SQLite (`status = "active"` or `"scheduled"`), and returns `{ id, meeting_code, invite_url, host_token }`.
5. Frontend routes the user to `/meeting/[meeting_code]/prejoin` (or directly enters `/meeting/[meeting_code]` if quick-start skips pre-join).
6. User reviews camera/microphone preview ([prejoin.png](references/prejoin.png)) and clicks **Join** to open the Live Meeting Room ([meeting-room.png](references/meeting-room.png)) as Host.

---

## 2. Join Meeting via Meeting ID or Invitation Link
**Entry Points:**
- Dashboard blue **Join** tile ([dashboard.png](references/dashboard.png))
- Unauthenticated landing **Join Meeting** button ([unauthenticated-landing.png](references/unauthenticated-landing.png))
- Direct `/join` page ([zoom-us-join.png](references/zoom-us-join.png)) or opening a shared `/join/[meeting_code]` link directly

### Step-by-Step Flow
1. User opens the **Join Meeting** modal ([join-meeting.png](references/join-meeting.png)) or `/join` page.
2. **Input & Formatting [Observed via REA]:**
   - `Join` button starts disabled (`#EFF1F3`).
   - User types a numeric Meeting ID (auto-formatted into `000 000 0000` groups) **or** pastes a full invitation URL (e.g., `https://.../join/8421904312`).
   - Once non-empty, `Join` activates to `#0F71EB` primary blue.
3. **Meeting Existence & Status Validation:**
   - Frontend normalizes the input (strips spaces/hyphens, extracts meeting code from URL if a link was pasted) and calls `GET /api/meetings/[code]/validate` (or `POST /api/meetings/resolve`).
   - **Error Paths:**
     - Malformed format -> inline validation error below input (`"Please enter a valid Meeting ID or invitation link."`).
     - Meeting does not exist -> displays clean error state (`"Meeting ID not found. Please check and try again."` — corresponding to Zoom's observed error screen for `000 000 0000`).
     - Meeting already ended -> informs user (`"This meeting has already ended."`) with a `< Back` button.
   - **Note on Desktop App Prompt [Observed in `join-app-prompt.png`]:** Original Zoom prompts *"Join in Zoom Workplace app?"* (`Join in browser` vs `Join in app`). In our web-only clone, skip the native desktop-app prompt and proceed directly into the browser Pre-Join screen!
4. **Valid Meeting:** Frontend navigates to `/meeting/[meeting_code]/prejoin`.

---

## 3. Pre-Join Camera, Microphone & Display Name Preview
**Reference:** [prejoin.png](references/prejoin.png)

1. Browser requests `navigator.mediaDevices.getUserMedia({ video: true, audio: true })` (or respects user's saved default preferences).
2. **Permission Denied / No Hardware State [Observed]:**
   - Displays dark `#0A0A0A` warning pill at top of preview: `"Enable camera access in your browser's address bar and refresh the page."`
   - Video preview shows centered `#4B4B4B` silhouette avatar; `Stop Video` / `Mute` icons show warning indicator.
   - User can still join in audio-only or listen-only mode without crashing.
3. **Media Controls:**
   - User toggles **Mute / Unmute** and **Stop Video / Start Video** in the floating `#0A0A0A` bottom pill, or switches camera/mic input devices via the `^` carets.
4. **Display Name Entry [Observed]:**
   - User enters/confirms `"Your Name"` in the right-column form (`"Enter Meeting Info"`).
   - Optional checkbox: `"Remember my name for future meetings"` (persisted in `localStorage`).
   - `Join` button (`#0B73EE`) remains disabled if `"Your Name"` is blank/whitespace.
5. User clicks **Join** -> transitions to `/meeting/[meeting_code]` passing selected `{ displayName, audioEnabled, videoEnabled, deviceIds }`.

---

## 4. Schedule Meeting Flow
**Entry Point:** Dashboard blue **Schedule** tile ([dashboard.png](references/dashboard.png)) or Meetings view `+ Schedule a Meeting`  
**Reference:** [schedule-meeting.png](references/schedule-meeting.png)

1. User navigates to `/schedule` (or opens the Schedule Meeting view).
2. User fills required and optional fields:
   - **Topic** (required, defaults to `"My Meeting"` or `"Zoom Meeting"`)
   - **Description** (toggled via `+ Add Description` link)
   - **When** (Date picker + Start Time + AM/PM)
   - **Duration** (`hr` + `min` dropdowns, e.g., `0 hr 40 min`)
   - **Time Zone** (defaults to browser local timezone)
   - **Meeting ID** (`Generate Automatically` vs `Personal Meeting ID`)
   - **Security** (`Passcode` toggle + value, `Waiting Room` toggle)
   - **Video** (`Host: on/off`, `Participant: on/off`)
3. User clicks **Save** (`#0B6FE9`).
4. Frontend validates required fields (non-empty topic, valid future/current date, duration > 0), calls `POST /api/meetings`, and saves the meeting in SQLite with `status = "scheduled"`.
5. Redirects to `/meetings` (Upcoming Meetings tab) or Dashboard Agenda Card, showing the new meeting with **Start**, **Copy Invitation**, **Edit**, and **Delete** controls.

---

## 5. Viewing & Starting Upcoming / Recent Meetings
**Entry Points:** Dashboard Agenda Card ([dashboard.png](references/dashboard.png)) & `/meetings` (`Upcoming` | `Previous` tabs)

1. **Dashboard Agenda Card:**
   - Defaults to `Today` (`< >` arrows shift date; `Today` pill resets to current date).
   - Displays scheduled meetings for the selected day, or the beach-umbrella empty state (`"No meetings scheduled."`).
2. **Upcoming Meetings Tab:**
   - Lists all `status = "scheduled"` or `"active"` meetings ordered by `scheduled_start ASC`.
   - Clicking **Start** (host) or **Join** routes to `/meeting/[meeting_code]/prejoin`.
   - Clicking **Copy Invitation** copies the invite URL/details and shows a confirmation toast.
   - Clicking **Edit** opens the Schedule form prefilled (`PUT /api/meetings/[id]`); **Delete** removes the meeting (`DELETE /api/meetings/[id]`).
3. **Recent / Previous Meetings Tab:**
   - Lists `status = "ended"` meetings ordered by `ended_at DESC` / `scheduled_start DESC`.
   - Shows date, title, Meeting ID, duration, and participant count; allows viewing details or deleting history.

---

## 6. Live Meeting Room, Participants Management & Invitation Dialog
**Reference:** [meeting-room.png](references/meeting-room.png)

1. **Connecting:**
   - Client connects to FastAPI WebSocket `/ws/meetings/{meeting_code}?name=...&host_token=...`.
   - Server registers participant, broadcasts `peer_joined` to existing peers, and returns current participant list.
   - WebRTC mesh (`RTCPeerConnection` per peer) exchanges SDP `offer`/`answer` and `ice_candidate` messages over WebSocket.
2. **Audio/Video & Screen Share:**
   - Clicking **Audio** / **Video** toggles local `MediaStreamTrack.enabled` and broadcasts `media_state_changed` (`audioOn`, `videoOn`) over WebSocket so all tiles & Participants rows update immediately.
   - Active speaker detection (Web Audio `AnalyserNode` volume threshold) applies `#46B358` green border to the speaking participant's tile.
   - Clicking **Share** requests `navigator.mediaDevices.getDisplayMedia()`, replaces the outgoing video track (or adds screen stream) via `RTCRtpSender.replaceTrack()`, and highlights the shared screen on stage.
   - Clicking **View (`⊞`)** in top-right toggles between `Gallery View` (`2×2` grid) and `Speaker View`.
3. **Participants Sidebar & Management:**
   - Clicking **Participants (`4`)** toggles the right dark `#1E1F21` sidebar.
   - Users can search participants by name (`Search` input).
   - **Host Controls:**
     - Individual row `...` menu: **Mute**, **Remove (Kick)**, or **Make Host**.
     - Sticky footer **Mute all** button sends `host_mute_all` over WebSocket; all non-host clients mute their mic tracks and display a toast (`"The host muted all participants"`).
     - Sticky footer **+ Invite** button opens the **Invitation Link Dialog** (`Screen 11`), where the user clicks **Copy Invite Link** to copy `https://<origin>/join/[meeting_code]`.

---

## 7. Leave and End Meeting Flows
**Entry Point:** Red **End** (or **Leave**) button at bottom-right of [meeting-room.png](references/meeting-room.png)

1. User clicks **End** (Host) or **Leave** (Participant).
2. **Host Confirmation Dialog (`Screen 12`):**
   - **End Meeting for All:** Sends `end_meeting` over WebSocket -> backend updates SQLite meeting `status = "ended"`, sets `ended_at`, broadcasts `meeting_ended` to all peers, closes WebRTC connections, and redirects everyone back to `/` (Dashboard) with a toast (`"This meeting has been ended by the host."`).
   - **Leave Meeting:** Closes only the current user's WebRTC/WebSocket session (if host leaves without ending, either promotes next participant or keeps room alive) and redirects to `/`.
   - **Cancel:** Closes dialog and remains in meeting.
3. **Participant Confirmation Dialog (`Screen 12`):**
   - **Leave Meeting:** Closes local streams, disconnects WebSocket, removes tile from peers via `peer_left`, and redirects to `/`.
   - **Cancel:** Dismisses dialog.
