# Zoom Web Application Clone

A full-stack Zoom Workplace web application clone built with **Next.js (App Router, JavaScript)**, **Python FastAPI**, **SQLite / SQLAlchemy 2.0**, **FastAPI WebSockets**, and **browser-native WebRTC** peer-to-peer multi-user video conferencing.

> **Independent Assignment Disclosure:** This project is an independent full-stack software engineering hiring assignment prototype and is **not** affiliated with, endorsed by, or connected to Zoom Video Communications, Inc. No proprietary Zoom source code or private Zoom APIs are used.

---

## Key Features

- **Zoom-Inspired Workspace Dashboard (Prism Light UI):** Live clock and date, **New Meeting** quick start (with Start-with-Video toggle), **Join Meeting** modal & standalone `/join` route, **Schedule Meeting** workflow, Today's Agenda, and seeded Upcoming & Recent meeting lists.
- **Instant & Scheduled Meetings:** Server-generated cryptographically random **10-digit Meeting IDs**, UTC timestamp storage with timezone conversion, shareable token-free `/join/{meeting_code}` invitation links, edit/cancel support for scheduled meetings, and strict meeting existence/status validation (`scheduled`, `active`, `completed`, `cancelled`).
- **Pre-Join Audio & Video Preview:** Live camera/microphone preview via `navigator.mediaDevices.getUserMedia()`, mic/camera toggles, device selection, display name entry, and permission-denied fallback so users can join cleanly without camera/mic access.
- **Multi-User WebRTC Video Conferencing (Dark Room `#121619` / `#1E1F21`):** Peer-to-peer mesh `RTCPeerConnection` using W3C Perfect Negotiation, pre-allocated `sendrecv` transceivers, ICE candidate buffering, active-speaker green borders (`#46B358`), dedicated remote `<audio>` playback, live screen sharing (`getDisplayMedia()` + `replaceTrack()`), and adaptive gallery/spotlight layouts.
- **Real-Time Synchronization & Host Moderation:** FastAPI WebSocket signaling (`/ws/meetings/{meeting_code}`), live Participants sidebar, **Host Mute All**, **Host Remove Participant** (server-side session invalidation), **End Meeting for All** broadcast, transient in-room chat & emoji reactions, and grace-period cleanup on unexpected disconnects.
- **Responsive Design:** Tested across desktop (`1440×900`), laptop (`1280×800`), tablet (`768×1024`), and mobile (`390×844`) viewports.

---

## Technology Stack

- **Frontend:** Next.js `16.5.1` (App Router), React `19.3.1`, JavaScript, Tailwind CSS `4.3.3`, Lucide React
- **Backend:** Python `3.9+`, FastAPI, Uvicorn, SQLAlchemy `2.0`, Pydantic `v2`, python-dotenv
- **Database:** SQLite with `PRAGMA foreign_keys=ON`
- **Real-Time Media & Signaling:** Native FastAPI WebSockets + Browser `RTCPeerConnection` (`WebRTC`) + `Web Audio API`
- **Testing:** Pytest, FastAPI `TestClient` / HTTPX, Playwright (`playwright-core`)

---

## System Architecture

```
+-----------------------+         HTTP REST (JSON)         +------------------------+
|   Next.js Frontend    | <------------------------------> |    FastAPI Backend     |
|  (App Router / React) |                                  |  (REST + WebSocket)    |
+-----------+-----------+         WSS JSON Signaling       +-----------+------------+
            |           <-------------------------------->             |
            |               /ws/meetings/{meeting_code}                |
            |                                                          v
            |  WebRTC P2P Mesh Media (Audio / Video / Screen)  +---------------+
            +------------------------------------------------> | SQLite Database|
               Direct RTCPeerConnection + STUN / TURN ICE      |  (SQLAlchemy)  |
                                                               +---------------+
```

1. **Persistent State (REST + SQLite):** Meeting lifecycle, host credentials, and participant session records live in SQLite behind FastAPI REST routes.
2. **Signaling & Room Control (WebSocket):** The `/ws/meetings/{meeting_code}` endpoint authenticates each participant's opaque `session_token` in the initial frame, tracks room membership in memory (`MeetingConnectionManager`), relays same-room SDP offers/answers and ICE candidates, and enforces host-only moderation.
3. **Media Transport (WebRTC Mesh):** Audio, video, and screen streams flow directly between participant browsers via `RTCPeerConnection` using configured STUN/TURN ICE servers.

---

## Project Folder Structure

```
zoom-clone/
├── backend/
│   ├── app/
│   │   ├── config.py             # Environment settings (DB, CORS, STUN/TURN, WS limits)
│   │   ├── database.py           # SQLAlchemy engine, SessionLocal, SQLite FK pragma
│   │   ├── main.py               # FastAPI app, CORS, exception handlers, router mounting
│   │   ├── models/               # SQLAlchemy ORM models: user.py, meeting.py, participant.py
│   │   ├── routers/              # users.py, meetings.py, participants.py, ws.py
│   │   ├── schemas/              # Pydantic v2 request/response schemas
│   │   ├── services/             # meeting_service.py, participant_service.py, ws_manager.py
│   │   └── utils/                # meeting_code.py, security.py, ice.py
│   ├── tests/                    # test_api.py (18 REST tests), test_ws.py (10 WS tests)
│   ├── seed.py                   # Idempotent seed script (default user + 6 sample meetings)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── app/                      # /, /join, /join/[id], /schedule, /meetings, /settings, /meeting/[id], /meeting/[id]/prejoin
│   ├── components/
│   │   ├── dashboard/            # ClockHero, QuickActionGrid, AgendaCard, MeetingCard, WorkspaceFeatureChips
│   │   ├── layout/               # AppShell, TopBar, WorkspaceRail, SearchCommandModal, ProfileMenuPopover
│   │   ├── meeting/              # VideoGrid, VideoTile, MeetingHeader, MeetingToolbar, ParticipantsSidebar, Dialogs
│   │   └── ui/                   # Modal, ZoomLogo
│   ├── hooks/                    # useMediaDevices, useMeetingSocket, useWebRTC, useToast
│   ├── lib/                      # api.js, credentials.js, meetingUtils.js
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── final-preview/            # Verified UI screenshots of implemented screens
│   ├── DESIGN_TOKENS.md          # Extracted Prism Light & Dark Room design tokens
│   ├── UI_SPEC.md                # Screen-by-screen UI specifications
│   ├── USER_FLOWS.md             # End-to-end user workflow specifications
│   ├── COMPONENTS.md             # Frontend component breakdown
│   ├── REQUIREMENTS.md           # Assignment traceability matrix
│   ├── WEBSOCKET_PROTOCOL.md     # Full WS signaling & event protocol
│   ├── WEBRTC_ARCHITECTURE.md    # Beginner-friendly WebRTC & architecture guide
│   └── FINAL_CHECKLIST.md        # Phase 6 audit & verification checklist
├── .gitignore
└── README.md
```

---

## Database Schema & Relationships

- **`users` (`User`)**
  - `id` (PK), `name`, `email` (`UNIQUE`), `avatar_url` (nullable), `created_at`
  - Relationships: `hosted_meetings` (`Meeting`), `participant_records` (`Participant`)
- **`meetings` (`Meeting`)**
  - `id` (PK), `meeting_code` (`String(16)`, `UNIQUE`, indexed), `host_id` (FK -> `users.id`), `title`, `description`, `meeting_type` (`"instant" | "scheduled"`), `scheduled_at` (UTC, nullable), `duration_minutes`, `timezone`, `status` (`"scheduled" | "active" | "completed" | "cancelled"`), `host_video_enabled`, `participant_video_enabled`, `host_token_hash` (SHA-256 HMAC, nullable), `created_at`, `started_at`, `ended_at`
  - Composite indexes: `(status, scheduled_at)` and `(status, ended_at)`
- **`participants` (`Participant`)**
  - `id` (PK), `meeting_id` (FK -> `meetings.id`, `ON DELETE CASCADE`), `user_id` (FK -> `users.id`, `ON DELETE SET NULL`, nullable for guests), `display_name`, `role` (`"host" | "participant"`), `joined_at`, `left_at` (nullable), `session_token_hash` (`UNIQUE`, indexed)
  - Composite index: `(meeting_id, left_at)`

---

## REST API Overview

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /health` | None | Backend health status |
| `GET /api/users/me` | None | Returns default demo user profile (`Alex Morgan`) |
| `POST /api/meetings/instant` | None | Creates active instant meeting + returns `host_token` |
| `POST /api/meetings/schedule` | None | Schedules future meeting (UTC conversion) + returns `host_token` |
| `GET /api/meetings/upcoming` | None | Lists scheduled & active meetings sorted ascending |
| `GET /api/meetings/recent` | None | Lists completed meetings sorted newest-first |
| `GET /api/meetings/{meeting_code}` | None | Validates existence & returns public metadata |
| `POST /api/meetings/{meeting_code}/start` | `X-Host-Token` | Transitions scheduled meeting to `active` |
| `PUT /api/meetings/{meeting_code}` | `X-Host-Token` | Updates scheduled meeting details |
| `DELETE /api/meetings/{meeting_code}` | `X-Host-Token` | Deletes scheduled or cancels active meeting |
| `POST /api/meetings/{meeting_code}/join` | Optional `X-Host-Token` | Registers participant (`host` only if verified) + returns `session_token` |
| `GET /api/meetings/{meeting_code}/participants` | Host or Participant Token | Lists active participants without exposing tokens |
| `GET /api/meetings/{meeting_code}/ice-servers` | Host or Participant Token | Returns STUN + short-lived/configured TURN config |
| `POST /api/meetings/{meeting_code}/leave` | `X-Session-Token` | Marks `left_at` and broadcasts WS `participant_left` |
| `POST /api/meetings/{meeting_code}/end` | `X-Host-Token` | Completes meeting, closes sessions, broadcasts `meeting_ended` |

---

## WebSocket Signaling & WebRTC Media Flow

Full specification: [docs/WEBSOCKET_PROTOCOL.md](docs/WEBSOCKET_PROTOCOL.md) and [docs/WEBRTC_ARCHITECTURE.md](docs/WEBRTC_ARCHITECTURE.md).

- **Endpoint:** `ws(s)://<backend-host>/ws/meetings/{meeting_code}`
- **First-Frame Authentication:** Client connects and immediately sends `{ "type": "authenticate", "session_token": "..." }` within `10s`. Tokens are never passed in URLs or query parameters.
- **Room Isolation:** The backend verifies `Origin`, confirms `meeting.status == "active"`, hashes `session_token`, ensures `participant.left_at IS NULL`, derives sender identity/role server-side, and rejects cross-room relay targets (`target_not_in_room`).
- **WebRTC Mesh Flow:** Upon receiving `room_state` / `participant_joined`, peers create `RTCPeerConnection` instances (`sendrecv` audio+video transceivers), negotiate SDP via **W3C Perfect Negotiation** (`polite = selfId < remoteId`), buffer early ICE candidates until `setRemoteDescription()`, swap mic/cam/screen tracks seamlessly via `replaceTrack()`, and detect active speech with `AudioContext`.

---

## Prerequisites

- **Node.js** `18+` (with `npm`)
- **Python** `3.9+` (with `venv`)
- A WebRTC-capable browser (Chrome, Edge, Firefox, Safari)

---

## Environment Variables

### Backend (`backend/.env` — copy from [backend/.env.example](backend/.env.example))
```env
APP_NAME=Zoom Clone API
APP_ENV=development
APP_SECRET_KEY=change-this-to-a-long-random-secret-in-production
DATABASE_URL=sqlite:///./zoom_clone.db
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
FRONTEND_BASE_URL=http://127.0.0.1:3000
WEBRTC_STUN_URLS=stun:stun.l.google.com:19302
WEBRTC_TURN_URLS=
WEBRTC_TURN_SHARED_SECRET=
WEBRTC_TURN_TTL_SECONDS=3600
WEBRTC_TURN_USERNAME=
WEBRTC_TURN_CREDENTIAL=
WS_AUTH_TIMEOUT_SECONDS=10
WS_RECONNECT_GRACE_SECONDS=2.5
WS_MAX_MESSAGE_BYTES=65536
```

### Frontend (`frontend/.env.local` — copy from [frontend/.env.example](frontend/.env.example))
```env
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
NEXT_PUBLIC_WS_BASE_URL=ws://127.0.0.1:8000
```

---

## Setup & Running Locally

### 1. Backend Setup & Database Seeding
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env

# Initialize SQLite schema & insert idempotent sample data (1 user + 3 upcoming + 3 recent meetings)
python seed.py

# Start FastAPI with a single worker (required for in-memory WebSocket rooms)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
Swagger API docs are available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```
Open `http://127.0.0.1:3000` in your browser.

For a local production build test:
```bash
cd frontend
npm run build
npm run start -- --port 3000 --hostname 127.0.0.1
```

---

## Testing With Two Independent Browser Sessions

1. Open `http://127.0.0.1:3000` in **Window A** (regular browser profile) and click **New meeting** -> **Join** to enter as the Host.
2. Click **Invite** -> **Copy Link** to copy `http://127.0.0.1:3000/join/<meeting_code>`.
3. Open an **Incognito / Private Window (Window B)** and paste the copied invitation link.
4. Enter a different display name on the Pre-Join screen (for example, `Guest Maya`) and click **Join**.
5. Verify both live video tiles and audio streams appear in real time, toggle Mute/Video/Share, open Chat & Participants, and test **Mute all** or **End Meeting for All** from the Host window.

---

## Automated Test Commands

### Backend (Pytest + FastAPI TestClient)
```bash
cd backend
.venv/bin/pytest -v
```
Runs **28 automated tests** (`18` REST + SQLite tests in `tests/test_api.py` and `10` WebSocket signaling & host-control tests in `tests/test_ws.py`).

### Frontend (Lint & Production Build)
```bash
cd frontend
npm run lint
npm run build
```

---

## Implemented Screenshots

| Home Dashboard | Schedule Meeting |
| :---: | :---: |
| ![Dashboard](docs/final-preview/dashboard.png) | ![Schedule Meeting](docs/final-preview/schedule-meeting.png) |

| Pre-Join Camera Preview | Live Multi-User Meeting Room |
| :---: | :---: |
| ![Pre-Join](docs/final-preview/prejoin.png) | ![Meeting Room](docs/final-preview/meeting-room.png) |

| Invite Dialog | Mobile Responsive Dashboard (`390×844`) |
| :---: | :---: |
| ![Invite Dialog](docs/final-preview/invite-dialog.png) | ![Mobile Dashboard](docs/final-preview/dashboard-mobile.png) |

---

## Assumptions, Design Decisions & Known Limitations

- **No Full Authentication (Assignment Scope):** The dashboard assumes a single default user (`Alex Morgan`) with browser-scoped host tokens (`localStorage`) and per-tab participant session tokens (`sessionStorage`). Seeded sample meetings are intentionally marked `Read-only` so arbitrary visitors cannot hijack sample rooms as host.
- **Mesh Topology Scaling:** Every participant connects peer-to-peer with every other participant. This is ideal for small calls (**2–6 participants**) without media-server infrastructure, but does not scale like a production SFU.
- **STUN vs. TURN Across Networks:** Local testing uses public STUN (`stun:stun.l.google.com:19302`). Cross-network calls behind symmetric NATs or strict corporate firewalls require configuring a TURN server (`WEBRTC_TURN_URLS` + `WEBRTC_TURN_SHARED_SECRET`).
- **Single-Worker WebSocket Registry:** `MeetingConnectionManager` stores active room sockets in process memory (`--workers 1`); restarting the backend clears live WebSocket state while SQLite persistence remains intact.
- **Cooperative Mute & Grace Window:** Host `Mute all` disables peer audio cooperatively in browser WebRTC; network drops shorter than `WS_RECONNECT_GRACE_SECONDS` (`2.5s`) resume in-place, whereas longer drops close the stale session in SQLite and prompt the user with a one-click **Rejoin meeting** action.
- **Transient Chat & Screen-Share Picker:** In-room chat messages and reactions are broadcast live over WebSocket and are not persisted in SQLite. Automated tests exercised synthetic Chrome camera/mic/screen streams; physical webcam/speaker playback and cross-network TURN traversal require manual verification once TURN is provisioned.

---

## Deployment

> Deployment is staged for Phase 7 approval. Replace placeholders below once deployed.

- **Frontend URL (Vercel / Next.js over HTTPS):** `<DEPLOYED_FRONTEND_URL>`
- **Backend URL (HTTPS + WSS, single Uvicorn worker, persistent SQLite disk):** `<DEPLOYED_BACKEND_URL>`
- **Swagger Docs URL:** `<DEPLOYED_BACKEND_URL>/docs`

### Required Production Checklist
1. Build frontend with `NEXT_PUBLIC_API_BASE_URL=https://<backend-domain>` and `NEXT_PUBLIC_WS_BASE_URL=wss://<backend-domain>`.
2. Configure backend `CORS_ORIGINS=https://<frontend-domain>` and `FRONTEND_BASE_URL=https://<frontend-domain>`.
3. Generate a strong `APP_SECRET_KEY`, mount persistent storage for `DATABASE_URL=sqlite:////data/zoom_clone.db`, run `python seed.py` once on startup, and launch Uvicorn with `--workers 1`.
4. Supply production TURN credentials (`WEBRTC_TURN_URLS`, `WEBRTC_TURN_SHARED_SECRET`) for cross-network WebRTC reliability.
