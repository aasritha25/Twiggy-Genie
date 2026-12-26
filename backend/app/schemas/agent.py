"""Pydantic schemas for Genie AI agent chat and streaming."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: Optional[str] = None
    confirm_high_value: bool = False


class ToolCallTrace(BaseModel):
    tool: str
    label: str
    args: Dict[str, Any] = Field(default_factory=dict)
    status: str = "success"
    result: Any = None
    duration_ms: int = 0


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    tool_calls: List[ToolCallTrace] = Field(default_factory=list)
    cart: Optional[Dict[str, Any]] = None
    preview: Optional[Dict[str, Any]] = None
    order: Optional[Dict[str, Any]] = None
    usage: Dict[str, Any] = Field(default_factory=dict)
