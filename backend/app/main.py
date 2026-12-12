from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db, init_db
from app.routers import chat, meetings, participants, users, ws
from app.schemas.common import HealthResponse
from app.services.lifecycle import (
    auto_end_empty_meeting_for_app,
    reconcile_active_meetings_on_startup,
)
from app.services.ws_manager import ws_manager

settings = get_settings()


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    init_db()
    current_settings = get_settings()
    stale_occupied_codes = reconcile_active_meetings_on_startup(
        app_instance, current_settings.ws_stale_active_meeting_seconds
    )
    for code in stale_occupied_codes:
        ws_manager.occupied_meetings.add(code)
        ws_manager.schedule_empty_meeting_termination(
            code,
            delay_seconds=current_settings.ws_empty_meeting_grace_seconds,
            on_empty_timeout=lambda mc: auto_end_empty_meeting_for_app(
                app_instance, mc, force_close_orphaned_participants=True
            ),
        )
    yield
    await ws_manager.shutdown()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="FastAPI + SQLite backend for the Zoom Web Application Clone.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    code_map = {
        400: "bad_request",
        403: "forbidden",
        404: "not_found",
        409: "conflict",
        422: "validation_error",
    }
    message = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.detail,
            "error": {
                "code": code_map.get(exc.status_code, "http_error"),
                "message": message,
                "details": exc.detail if not isinstance(exc.detail, str) else None,
            },
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    errors = []
    for err in exc.errors():
        safe_err = {
            "loc": list(err.get("loc", ())),
            "msg": str(err.get("msg", "Invalid input")),
            "type": str(err.get("type", "value_error")),
        }
        errors.append(safe_err)
    first_msg = errors[0]["msg"] if errors else "Validation failed."
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={
            "detail": errors,
            "error": {
                "code": "validation_error",
                "message": first_msg,
                "details": errors,
            },
        },
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(
    _request: Request, _exc: SQLAlchemyError
) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "Internal database error.",
            "error": {
                "code": "database_error",
                "message": "An unexpected database error occurred.",
                "details": None,
            },
        },
    )


@app.get("/health", response_model=HealthResponse, tags=["Health"])
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API and SQLite database connectivity."""
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        db_status = "error"

    return HealthResponse(
        status="ok" if db_status == "ok" else "degraded",
        database=db_status,
        environment=settings.app_env,
    )


app.include_router(users.router)
app.include_router(meetings.router)
app.include_router(participants.router)
app.include_router(ws.router)
app.include_router(chat.router)
