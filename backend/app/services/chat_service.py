from datetime import datetime, timezone
import re
from typing import List, Optional
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.chat import ChatConversation, ChatMessage
from app.schemas.chat import (
    ChatConversationCreateRequest,
    ChatConversationResponse,
    ChatMessageCreateRequest,
    ChatMessageResponse,
    ChatMessageUpdateRequest,
)
from app.services.meeting_service import get_or_create_default_user

SELF_CHAT_SLUG = "self-workspace"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def ensure_default_self_conversation(db: Session) -> ChatConversation:
    """Ensure the default demo user has their persistent self-chat thread."""
    user = get_or_create_default_user(db)
    existing = db.scalar(
        select(ChatConversation).where(
            ChatConversation.user_id == user.id,
            ChatConversation.slug == SELF_CHAT_SLUG,
        )
    )
    if existing is not None:
        return existing

    conv = ChatConversation(
        user_id=user.id,
        slug=SELF_CHAT_SLUG,
        title=f"{user.name} (You)",
        section="chats_channels",
        kind="self",
        is_starred=False,
        is_writable=True,
        created_at=utc_now(),
    )
    db.add(conv)
    try:
        db.commit()
        db.refresh(conv)
        return conv
    except IntegrityError:
        db.rollback()
        fallback = db.scalar(
            select(ChatConversation).where(ChatConversation.slug == SELF_CHAT_SLUG)
        )
        if fallback is not None:
            return fallback
        raise


def serialize_conversation(
    db: Session, conv: ChatConversation
) -> ChatConversationResponse:
    msg_count = int(
        db.scalar(
            select(func.count(ChatMessage.id)).where(
                ChatMessage.conversation_id == conv.id
            )
        )
        or 0
    )
    latest_msg = db.scalar(
        select(ChatMessage)
        .where(ChatMessage.conversation_id == conv.id)
        .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
        .limit(1)
    )
    preview = None
    if latest_msg is not None:
        preview = latest_msg.content.replace("\n", " ")[:80]

    return ChatConversationResponse(
        id=conv.id,
        slug=conv.slug,
        title=conv.title,
        section=conv.section,
        kind="note" if conv.kind == "note" else "self",
        is_starred=conv.is_starred,
        is_writable=conv.is_writable,
        message_count=msg_count,
        last_message_preview=preview,
        last_message_at=latest_msg.created_at if latest_msg else None,
        created_at=conv.created_at,
    )


def serialize_message(msg: ChatMessage, current_user_id: int) -> ChatMessageResponse:
    return ChatMessageResponse(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_user_id=msg.sender_user_id,
        sender_name=msg.sender_name,
        content=msg.content,
        is_edited=msg.is_edited,
        is_starred=msg.is_starred,
        is_own=(msg.sender_user_id == current_user_id),
        created_at=msg.created_at,
        updated_at=msg.updated_at,
    )


def list_conversations(db: Session) -> List[ChatConversationResponse]:
    ensure_default_self_conversation(db)
    user = get_or_create_default_user(db)
    convs = db.scalars(
        select(ChatConversation)
        .where(ChatConversation.user_id == user.id)
        .order_by(
            ChatConversation.kind.desc(),  # 'self' before 'note'
            ChatConversation.created_at.asc(),
        )
    ).all()
    return [serialize_conversation(db, c) for c in convs]


def create_note_conversation(
    db: Session, payload: ChatConversationCreateRequest
) -> ChatConversationResponse:
    user = get_or_create_default_user(db)
    slug_base = re.sub(r"[^a-z0-9]+", "-", payload.title.lower()).strip("-")[:32] or "note"
    slug = f"note-{slug_base}-{uuid.uuid4().hex[:8]}"

    conv = ChatConversation(
        user_id=user.id,
        slug=slug,
        title=payload.title,
        section="chats_channels",
        kind="note",
        is_starred=payload.is_starred,
        is_writable=True,
        created_at=utc_now(),
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return serialize_conversation(db, conv)


def get_owned_conversation_or_404(
    db: Session, conversation_id: int
) -> ChatConversation:
    user = get_or_create_default_user(db)
    conv = db.scalar(
        select(ChatConversation).where(
            ChatConversation.id == conversation_id,
            ChatConversation.user_id == user.id,
        )
    )
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    return conv


def list_messages(
    db: Session, conversation_id: int, query: Optional[str] = None
) -> tuple[ChatConversationResponse, List[ChatMessageResponse]]:
    user = get_or_create_default_user(db)
    conv = get_owned_conversation_or_404(db, conversation_id)

    stmt = select(ChatMessage).where(ChatMessage.conversation_id == conv.id)
    cleaned_q = query.strip() if query else ""
    if cleaned_q:
        stmt = stmt.where(ChatMessage.content.ilike(f"%{cleaned_q}%"))

    rows = db.scalars(
        stmt.order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
    ).all()
    return serialize_conversation(db, conv), [serialize_message(m, user.id) for m in rows]


def create_message(
    db: Session, conversation_id: int, payload: ChatMessageCreateRequest
) -> ChatMessageResponse:
    user = get_or_create_default_user(db)
    conv = get_owned_conversation_or_404(db, conversation_id)
    if not conv.is_writable:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This conversation is read-only.",
        )

    msg = ChatMessage(
        conversation_id=conv.id,
        sender_user_id=user.id,
        sender_name=user.name,
        content=payload.content,
        is_edited=False,
        is_starred=False,
        created_at=utc_now(),
        updated_at=None,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return serialize_message(msg, user.id)


def update_message(
    db: Session, message_id: int, payload: ChatMessageUpdateRequest
) -> ChatMessageResponse:
    user = get_or_create_default_user(db)
    msg = db.scalar(select(ChatMessage).where(ChatMessage.id == message_id))
    if msg is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found.",
        )
    if msg.sender_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own messages.",
        )

    changed = False
    if payload.content is not None and payload.content != msg.content:
        msg.content = payload.content
        msg.is_edited = True
        msg.updated_at = utc_now()
        changed = True
    if payload.is_starred is not None and payload.is_starred != msg.is_starred:
        msg.is_starred = payload.is_starred
        changed = True

    if changed:
        db.commit()
        db.refresh(msg)
    return serialize_message(msg, user.id)


def delete_message(db: Session, message_id: int) -> int:
    user = get_or_create_default_user(db)
    msg = db.scalar(select(ChatMessage).where(ChatMessage.id == message_id))
    if msg is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found.",
        )
    if msg.sender_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own messages.",
        )
    deleted_id = msg.id
    db.delete(msg)
    db.commit()
    return deleted_id
