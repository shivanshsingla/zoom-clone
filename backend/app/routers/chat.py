from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.chat import (
    ChatConversationCreateRequest,
    ChatConversationListResponse,
    ChatConversationResponse,
    ChatMessageCreateRequest,
    ChatMessageListResponse,
    ChatMessageResponse,
    ChatMessageUpdateRequest,
)
from app.services import chat_service

router = APIRouter(prefix="/api/chat", tags=["Workplace Chat"])


@router.get("/conversations", response_model=ChatConversationListResponse)
def list_conversations_endpoint(
    db: Session = Depends(get_db),
) -> ChatConversationListResponse:
    """List demo workspace chat conversations, auto-provisioning self-chat if missing."""
    items = chat_service.list_conversations(db)
    return ChatConversationListResponse(items=items, total=len(items))


@router.post(
    "/conversations",
    response_model=ChatConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_conversation_endpoint(
    payload: ChatConversationCreateRequest,
    db: Session = Depends(get_db),
) -> ChatConversationResponse:
    """Create a personal note thread inside the demo workspace."""
    return chat_service.create_note_conversation(db, payload)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=ChatMessageListResponse,
)
def list_messages_endpoint(
    conversation_id: int,
    q: Optional[str] = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
) -> ChatMessageListResponse:
    """List persistent messages for a conversation with optional case-insensitive search."""
    conversation, items = chat_service.list_messages(db, conversation_id, query=q)
    return ChatMessageListResponse(
        conversation=conversation,
        items=items,
        total=len(items),
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=ChatMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_message_endpoint(
    conversation_id: int,
    payload: ChatMessageCreateRequest,
    db: Session = Depends(get_db),
) -> ChatMessageResponse:
    """Persist a new message from the default demo user in SQLite."""
    return chat_service.create_message(db, conversation_id, payload)


@router.patch("/messages/{message_id}", response_model=ChatMessageResponse)
def update_message_endpoint(
    message_id: int,
    payload: ChatMessageUpdateRequest,
    db: Session = Depends(get_db),
) -> ChatMessageResponse:
    """Edit content or starred state of the default demo user's own message."""
    return chat_service.update_message(db, message_id, payload)


@router.delete("/messages/{message_id}")
def delete_message_endpoint(
    message_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """Delete the default demo user's own message from SQLite."""
    deleted_id = chat_service.delete_message(db, message_id)
    return {"status": "deleted", "id": deleted_id}
