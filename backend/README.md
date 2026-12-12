# Zoom Clone — FastAPI & SQLite Backend

Modular FastAPI + SQLAlchemy 2.0 + SQLite backend for the Zoom Web Application Clone.

## Setup & Local Run

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- API Base URL: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/health`

## Database Relationships & Design Decisions

- **SQLite Foreign Keys:** `PRAGMA foreign_keys=ON` is executed on every SQLite connection via SQLAlchemy's `connect` event hook.
- **`users` -> `meetings` (1:N):** `meetings.host_id` references `users.id` (`ON DELETE RESTRICT`). Because login/authentication is out of scope, a default user (`Alex Morgan`) is seeded and returned by `GET /api/users/me`.
- **`meetings` -> `participants` (1:N):** `participants.meeting_id` references `meetings.id` (`ON DELETE CASCADE`). Both registered users (`user_id` set) and anonymous guests (`user_id = NULL`) can join.
- **Public vs. Secret Credentials:** `meeting_code` is strictly a public lookup identifier. Host actions (`/start`, `PUT`, `DELETE`, `/end`) require a server-issued opaque `host_token` verified against `host_token_hash` (HMAC-SHA256). Participant actions (`/leave`, `/participants`) require an opaque `session_token` verified against `session_token_hash`. Client-supplied `role` fields are never trusted.
- **UTC Timestamps:** All timestamps are stored and returned in UTC; the frontend formats them into local timezones.

## Assignment Model Limitations

- No user login/JWT accounts: all newly created meetings default to the seeded host user.
- Seeded meetings exist for demo display; starting/ending a seeded meeting from the frontend in Phase 4 requires either host credential provisioning or a newly created meeting, depending on the Phase 4 integration contract.
- Production deployment must terminate TLS (HTTPS/WSS) at the reverse proxy/platform edge and point `DATABASE_URL` to persistent disk storage.
