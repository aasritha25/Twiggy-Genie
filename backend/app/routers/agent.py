"""Genie AI chat, session history, and SSE streaming endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.agent.genie import run_genie_turn, stream_genie_turn
from app.auth import get_current_user
from app.database import get_db
from app.models import ChatMessage, ChatSession, User
from app.schemas.agent import ChatRequest, ChatResponse

agent_router = APIRouter(prefix="/api/agent", tags=["Genie AI Agent"])


@agent_router.post("/chat", response_model=ChatResponse)
def chat_with_genie(
    req: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return run_genie_turn(
        db,
        current_user,
        req.message,
        session_id=req.session_id,
        confirm_high_value=req.confirm_high_value,
    )


@agent_router.post("/chat/stream")
async def stream_chat_with_genie(
    req: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return EventSourceResponse(
        stream_genie_turn(
            db,
            current_user,
            req.message,
            session_id=req.session_id,
            confirm_high_value=req.confirm_high_value,
        )
    )


@agent_router.get("/sessions")
def list_chat_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    return {
        "sessions": [
            {
                "id": s.id,
                "title": s.title,
                "created_at": s.created_at.isoformat(),
                "updated_at": s.updated_at.isoformat(),
            }
            for s in sessions
        ]
    }


@agent_router.get("/sessions/{session_id}/messages")
def get_session_messages(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == sess.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    return {
        "session_id": sess.id,
        "title": sess.title,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "tool_calls": m.tool_calls or [],
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
    }
