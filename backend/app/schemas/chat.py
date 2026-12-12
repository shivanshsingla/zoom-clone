from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import ensure_utc


class ChatConversationCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    is_starred: bool = False

    @field_validator("title")
    @classmethod
    def _clean_title(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Conversation title cannot be empty.")
        return stripped


class ChatConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    title: str
    section: str
    kind: Literal["self", "note"]
    is_starred: bool
    is_writable: bool
    message_count: int = 0
    last_message_preview: Optional[str] = None
    last_message_at: Optional[datetime] = None
    created_at: datetime

    @field_validator("last_message_at", "created_at", mode="before")
    @classmethod
    def _normalize_dt(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class ChatConversationListResponse(BaseModel):
    items: List[ChatConversationResponse]
    total: int
    workspace_mode: str = "demo_self_workspace"


class ChatMessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def _validate_content(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Message content cannot be empty.")
        # Preserve internal newlines/formatting while trimming leading/trailing whitespace-only lines
        return v.strip()


class ChatMessageUpdateRequest(BaseModel):
    content: Optional[str] = Field(default=None, min_length=1, max_length=4000)
    is_starred: Optional[bool] = None

    @field_validator("content")
    @classmethod
    def _validate_content(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        if not v.strip():
            raise ValueError("Message content cannot be empty.")
        return v.strip()


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    sender_user_id: int
    sender_name: str
    content: str
    is_edited: bool
    is_starred: bool
    is_own: bool = True
    created_at: datetime
    updated_at: Optional[datetime] = None

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def _normalize_dt(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class ChatMessageListResponse(BaseModel):
    conversation: ChatConversationResponse
    items: List[ChatMessageResponse]
    total: int
