# Zoom Workplace Clone

A full-stack Zoom Workplace web application clone built with **Next.js (App Router, JavaScript)**, **Python FastAPI**, **SQLite / SQLAlchemy 2.0**, **FastAPI WebSockets**, and **browser-native WebRTC** multi-user video conferencing.

> **Independent Assignment Disclosure:** This project is an independent full-stack software engineering hiring assignment prototype and is **not** affiliated with, endorsed by, or connected to Zoom Video Communications, Inc. No proprietary Zoom source code or private Zoom APIs are used.

---

## Live Deployment URLs

- **Live Frontend Application (Vercel):** [https://zoom-clone-smoky-six.vercel.app](https://zoom-clone-smoky-six.vercel.app)
- **Backend API Base URL (Render):** [https://zoom-clone-backend-inup.onrender.com](https://zoom-clone-backend-inup.onrender.com)
- **Swagger / OpenAPI Docs:** [https://zoom-clone-backend-inup.onrender.com/docs](https://zoom-clone-backend-inup.onrender.com/docs)
- **Health Endpoint:** [https://zoom-clone-backend-inup.onrender.com/health](https://zoom-clone-backend-inup.onrender.com/health)
- **GitHub Repository:** [https://github.com/shivanshsingla/zoom-clone](https://github.com/shivanshsingla/zoom-clone)

---

## Implemented Features

- **Zoom Workplace Home Dashboard:** Equal-width 3-column quick actions (**New meeting** with Start-with-Video toggle, **Join**, **Schedule**) aligned along a single central axis with the live clock, date, secondary feature cards (`Recordings`, `Summaries`, `My Notes`), and Today's Agenda / Upcoming / Recent views.
- **Workplace Calendar (`/meetings`):** Interactive **Day**, **Week**, **Work Week**, and **Month** calendar grid synced with SQLite meetings, mini monthly date picker, click-to-schedule slot prefill, event detail inspector (Start, Edit, Cancel, Copy Invitation), timezone conversion, and Upcoming/Recent list mode.
- **Workplace Chat Workspace (`/chat`):** Persistent SQLite-backed workspace threads for the demo user (`Alex Morgan`), self-chat, new note threads, text messaging (`Enter` to send, `Shift+Enter` multiline), emoji picker, search, message editing, starring, and deletion. *(Separated from ephemeral in-meeting chat.)*
- **Instant & Scheduled Meetings:** Server-generated random **10-digit Meeting IDs**, UTC storage with timezone conversion, shareable credential-free `/join/{meeting_code}` links, pre-join live device preview with display name entry and permission-denied fallback, and strict validation (`scheduled`, `active`, `completed`, `cancelled`, `locked`).
- **High-Fidelity Dark Meeting Room:** Near-black `#080808` header/toolbar, `#1A1A1A` adaptive stage, single docked `#202123` right panel (`Participants`, `Chat`, or `Host tools`), compact square initials avatars, Gallery/Speaker layouts, participant pinning, active-speaker green borders (`#46B358`), device switching menus, Audio/Video Settings dialog, and **Stop Incoming Video** (local rendering pause).
- **Camera Hardware Release & Screen Sharing:**
  - **Stop Video** invokes `MediaStreamTrack.stop()` to release the physical camera LED while keeping microphone audio and screen sharing active; turning video back on reacquires the selected camera and swaps tracks via `RTCRtpSender.replaceTrack()`.
  - Zoom-style **Share Screen** dialog with `Share sound` and `Optimize for video playback` (`contentHint`: `motion` vs `detail`), floating presenter sharing bar, remote Fit/Fill/Fullscreen presentation view, Web Audio display+mic mixing (mic mute leaves screen audio streaming), and complete track cleanup on Stop Share, browser native Stop Sharing, or exit.
- **Real-Time Host Moderation & Abandoned Meeting Cleanup:**
  - **Host Tools:** Waiting Room (server-isolated `ws_manager.waiting_rooms`, Admit/Admit All/Remove), **Lock meeting** (`403` reject on new guests), **Turn all off** & per-permission toggles (`Unmute self`, `Start video`, `Chat`, `Rename self`, `Share`), `Mute All`, per-guest Mute / Stop Video / Rename / Remove, and **End Meeting for All**.
  - **Automatic Empty-Meeting Cleanup:** When all participants close their tabs/disconnect from a previously occupied active meeting, a `30s` server-side timer cancels on reconnect/rejoin or automatically marks the meeting `completed` in SQLite.

---

## Technology Stack

- **Frontend:** Next.js `16.5.1` (App Router), React `19.3.1`, JavaScript, Tailwind CSS `4.3.3`, Lucide React
- **Backend:** Python `3.9+`, FastAPI, Uvicorn (`--workers 1`), SQLAlchemy `2.0`, Pydantic `v2`, python-dotenv
- **Database:** SQLite with `PRAGMA foreign_keys=ON` and additive startup schema migration (`_ensure_additive_columns`)
- **Real-Time Media & Signaling:** Native FastAPI WebSockets (`/ws/meetings/{code}`) + Browser `RTCPeerConnection` (`WebRTC` mesh) + `Web Audio API`
- **Testing:** Pytest, FastAPI `TestClient` / HTTPX, Playwright (`playwright-core`)

---

## System Architecture

```
+-----------------------+         HTTP REST (JSON)         +------------------------+
|   Next.js Frontend    | <------------------------------> |    FastAPI Backend     |
|  (Vercel / App Router)|                                  |   (Render / Uvicorn)   |
+-----------+-----------+         WSS JSON Signaling       +-----------+------------+
            |           <-------------------------------->             |
            |               /ws/meetings/{meeting_code}                |
            |                                                          v
            |  WebRTC P2P Mesh Media (Audio / Video / Screen)  +---------------+
            +------------------------------------------------> | SQLite Database|
               Direct RTCPeerConnection + STUN / TURN ICE      |  (SQLAlchemy)  |
                                                               +---------------+
```

1. **Persistent State (REST + SQLite):** Meetings, permissions, participant records, and Workplace Chat threads persist in SQLite behind FastAPI REST routes.
2. **Signaling & Lifecycle (WebSocket):** `/ws/meetings/{meeting_code}` authenticates each participant's opaque `session_token` in the first JSON frame, separates admitted peers (`rooms`) from unadmitted guests (`waiting_rooms`), relays same-room SDP/ICE signaling, synchronizes host permissions, chat, reactions, raised hands, and auto-completes empty meetings after `30s`.
3. **Media Transport (WebRTC Mesh):** Audio, video, and screen streams travel peer-to-peer between browsers using W3C Perfect Negotiation (`polite = selfId < remoteId`), pre-allocated `sendrecv` transceivers, ICE candidate buffering, and seamless `replaceTrack()` switching.

---

## Database Schema & Compatibility

- **`users` (`User`)**: `id` (PK), `name`, `email` (`UNIQUE`), `avatar_url`, `created_at`
- **`meetings` (`Meeting`)**: `id` (PK), `meeting_code` (`UNIQUE`), `host_id` (FK), `title`, `description`, `meeting_type`, `scheduled_at`, `duration_minutes`, `timezone`, `status`, `host_video_enabled`, `participant_video_enabled`, `waiting_room_enabled`, `is_locked`, `allow_participant_unmute`, `allow_participant_video`, `allow_participant_chat`, `allow_participant_rename`, `allow_participant_share`, `host_token_hash`, `created_at`, `started_at`, `ended_at`
- **`participants` (`Participant`)**: `id` (PK), `meeting_id` (FK cascade), `user_id` (FK set null), `display_name`, `role`, `admitted`, `joined_at`, `left_at`, `session_token_hash` (`UNIQUE`)
- **`chat_conversations` / `chat_messages`**: Workspace Chat threads and messages for the `/chat` workspace.

Non-destructive upgrades: `init_db()` in [backend/app/database.py](backend/app/database.py) calls `Base.metadata.create_all()` followed by `_ensure_additive_columns()` (inspecting existing SQLite columns and executing safe `ALTER TABLE ... ADD COLUMN` statements) so existing databases upgrade without dropping or overwriting user rows.

---

## REST API Overview

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /health` | None | Backend & SQLite connectivity check |
| `GET /api/users/me` | None | Default demo user (`Alex Morgan`) |
| `POST /api/meetings/instant` | None | Create active instant meeting + `host_token` |
| `POST /api/meetings/schedule` | None | Schedule future meeting (UTC conversion) + `host_token` |
| `GET /api/meetings/upcoming` | None | Scheduled & active meetings ascending |
| `GET /api/meetings/recent` | None | Completed meetings descending |
| `GET /api/meetings/{meeting_code}` | None | Public meeting metadata & permission flags |
| `POST /api/meetings/{meeting_code}/start` | `X-Host-Token` | Transition scheduled meeting to `active` |
| `PUT /api/meetings/{meeting_code}` | `X-Host-Token` | Update scheduled meeting |
| `PATCH /api/meetings/{meeting_code}/permissions` | `X-Host-Token` | Update lock, waiting room, and participant permissions |
| `DELETE /api/meetings/{meeting_code}` | `X-Host-Token` | Delete scheduled or cancel active meeting |
| `POST /api/meetings/{meeting_code}/join` | Optional `X-Host-Token` | Register participant (or place in waiting room) + issue `session_token` |
| `GET /api/meetings/{meeting_code}/participants` | Host / Admitted Token | Active admitted participants (tokens excluded) |
| `GET /api/meetings/{meeting_code}/ice-servers` | Host / Admitted Token | Configured STUN + short-lived/static TURN ICE servers |
| `POST /api/meetings/{meeting_code}/leave` | `X-Session-Token` | Mark `left_at` and broadcast WS departure |
| `POST /api/meetings/{meeting_code}/end` | `X-Host-Token` | End meeting for all & close sessions |
| `GET/POST /api/chat/conversations*` & `PATCH/DELETE /api/chat/messages/{id}` | None (Demo) | Persistent Workplace Chat threads and messages |

Full WebSocket protocol: [docs/WEBSOCKET_PROTOCOL.md](docs/WEBSOCKET_PROTOCOL.md) | WebRTC architecture: [docs/WEBRTC_ARCHITECTURE.md](docs/WEBRTC_ARCHITECTURE.md).

---

## Local Setup & Environment Variables

### Prerequisites
- Node.js `18+` (`npm`), Python `3.9+` (`venv`), modern WebRTC browser (Chrome, Edge, Firefox, Safari)

### 1. Backend (`backend/.env` — copy from [backend/.env.example](backend/.env.example))
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
Key backend variables:
- `APP_SECRET_KEY`, `APP_ENV`, `DATABASE_URL` (`sqlite:///./zoom_clone.db` or Render persistent disk path)
- `CORS_ORIGINS`, `FRONTEND_BASE_URL`
- `WEBRTC_STUN_URLS`, `WEBRTC_TURN_URLS`, `WEBRTC_TURN_SHARED_SECRET`, `WEBRTC_TURN_USERNAME`, `WEBRTC_TURN_CREDENTIAL`
- `WS_AUTH_TIMEOUT_SECONDS`, `WS_RECONNECT_GRACE_SECONDS`, `WS_EMPTY_MEETING_GRACE_SECONDS` (`30`), `WS_STALE_ACTIVE_MEETING_SECONDS` (`1800`)

### 2. Frontend (`frontend/.env.local` — copy from [frontend/.env.example](frontend/.env.example))
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```
Key frontend variables:
- `NEXT_PUBLIC_API_BASE_URL` (e.g. `https://zoom-clone-backend-inup.onrender.com`)
- `NEXT_PUBLIC_WS_BASE_URL` (e.g. `wss://zoom-clone-backend-inup.onrender.com`)

---

## Deployment Configuration (Vercel & Render)

- **Vercel (Frontend):** Root Directory `frontend`, Next.js build (`npm run build`), `NEXT_PUBLIC_API_BASE_URL=https://zoom-clone-backend-inup.onrender.com`, `NEXT_PUBLIC_WS_BASE_URL=wss://zoom-clone-backend-inup.onrender.com`.
- **Render (Backend):** Root Directory `backend`, Start Command `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`, `CORS_ORIGINS` & `FRONTEND_BASE_URL` including `https://zoom-clone-smoky-six.vercel.app`, strong `APP_SECRET_KEY`.
  - *Single Worker Note:* `--workers 1` is required because `MeetingConnectionManager` stores active room WebSockets in process memory.
  - *Cold Start & Ephemeral SQLite Persistence Note:* On Render free/ephemeral instances without a mounted persistent disk, the container spins down after idle periods (~30–45s cold boot; frontend API requests allow a `45s` timeout to tolerate wake-up) and resets the local filesystem across restarts/redeploys. Re-running `python seed.py` in the start command only re-populates the idempotent demo dataset (`Alex Morgan` + `3` upcoming + `3` completed meetings) and does **not** persist user-created data across restarts—mount a Render persistent disk and point `DATABASE_URL=sqlite:////var/data/zoom_clone.db` for true persistence.

---

## Automated Verification Commands

```bash
# Backend unit & WebSocket integration tests (41 tests)
cd backend && .venv/bin/pytest -v

# Frontend ESLint & production Next.js build
cd frontend && npm run lint && npm run build
```

*Note on testing scope:* Automated Playwright checks ran in headless Chromium on macOS using synthetic media (`--use-fake-device-for-media-stream`) and synthetic Web Audio oscillator capture; physical camera LEDs, real speaker/microphone hardware, live OS/tab audio capture, and cross-NAT TURN relays require manual verification on physical devices.

---

## Browser Compatibility (Camera, Screen Sharing & Audio)

| Feature | Chrome / Edge (Desktop) | Safari / Firefox (Desktop) | Mobile Browsers |
| :--- | :--- | :--- | :--- |
| Camera acquire & `track.stop()` release | Supported | Supported | Supported (foreground) |
| Entire screen / Window / Browser tab share | Supported | Browser picker varies | Limited / often unavailable |
| Browser tab audio (`Share sound`) | Supported (`getDisplayMedia`) | Limited / often video-only | Unavailable |
| Full system audio (`Share sound`) | Windows supported; macOS app/tab dependent | Unavailable -> video-only fallback | Unavailable |

---

## Application Screenshots

| Home Dashboard | Workplace Calendar |
| :---: | :---: |
| ![Dashboard](docs/final-preview/dashboard.png) | ![Calendar](docs/final-preview/calendar.png) |

| Workplace Chat | Schedule Meeting |
| :---: | :---: |
| ![Workplace Chat](docs/final-preview/chat.png) | ![Schedule Meeting](docs/final-preview/schedule-meeting.png) |

| Pre-Join Preview | Meeting Room (Default) |
| :---: | :---: |
| ![Pre-Join](docs/final-preview/prejoin.png) | ![Meeting Room](docs/final-preview/room-default.png) |

| Participants Panel | In-Meeting Chat |
| :---: | :---: |
| ![Participants](docs/final-preview/room-participants.png) | ![In-Meeting Chat](docs/final-preview/room-chat.png) |

| Reactions Menu | Host Tools Panel |
| :---: | :---: |
| ![Reactions](docs/final-preview/room-reactions.png) | ![Host Tools](docs/final-preview/room-host-tools.png) |

| More Menu | Screen Sharing |
| :---: | :---: |
| ![More Menu](docs/final-preview/room-more.png) | ![Screen Share](docs/final-preview/room-screen-share.png) |

| Mobile Meeting Room (`390×844`) | Mobile Dashboard (`390×844`) |
| :---: | :---: |
| ![Mobile Room](docs/final-preview/room-mobile.png) | ![Mobile Dashboard](docs/final-preview/dashboard-mobile.png) |

---

## Known Limitations

- **Default Demo User:** No full login/OAuth system; dashboard assumes shared default user (`Alex Morgan`). Host tokens reside in browser `localStorage`; participant tokens live in `sessionStorage`; seeded sample meetings remain `Read-only`.
- **P2P Mesh & Cooperative Permissions:** Mesh scales cleanly to **2–6 participants** without a media server. Client-side mute/stop-video/share locks are coordinated via server signaling and honored by the official client, not enforced at media-packet level without an SFU.
- **NAT Traversal:** Public STUN (`stun:stun.l.google.com:19302`) works across standard NATs; `WEBRTC_TURN_URLS` is currently unconfigured in deployment, so symmetric NATs or strict corporate/mobile firewalls require setting up a TURN relay (`WEBRTC_TURN_URLS` + `WEBRTC_TURN_SHARED_SECRET`).
- **Unsupported Zoom UI Controls Clearly Marked:** Notes/Annotation, panel pop-out, in-meeting rich-text formatting/file uploads, meeting language interpretation, Zoom AI Companion, Whiteboards, and Live Captions are clearly marked unavailable in this prototype.
- **Chat Separation:** In-meeting chat is session-scoped (transient WebSocket broadcast), separate from persisted Workplace Chat threads (`/chat`).
