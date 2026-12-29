from typing import Any, Literal
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    """Incoming chat message for the CRM agent."""

    shopId: int = Field(..., gt=0, description="Active shop ID selected by the user")
    threadId: str = Field(..., min_length=1, max_length=128, description="Client conversation thread ID")
    message: str = Field(..., min_length=1, max_length=4000, description="User message in English, Hindi, or Hinglish")


class ResumeRequest(BaseModel):
    """Decision to approve or reject a paused sensitive tool action."""

    shopId: int = Field(..., gt=0)
    threadId: str = Field(..., min_length=1, max_length=128)
    approved: bool


class UiAction(BaseModel):
    """Structured UI instruction for mobile/web frontends."""

    type: Literal["NONE", "NAVIGATE", "SHOW_MODAL", "SHOW_LIST", "CONFIRM_DIALOG"] = "NONE"
    screen: str | None = None
    params: dict[str, Any] = Field(default_factory=dict)


class PendingAction(BaseModel):
    """Details of a sensitive tool waiting for explicit user approval."""

    tool: str
    args: dict[str, Any] = Field(default_factory=dict)


class AgentResponse(BaseModel):
    """Unified response schema for chat (Phase 1) and voice (Phase 2)."""

    status: Literal["ok", "confirmation_required", "error"] = "ok"
    replyText: str
    requiresVoice: bool = False
    uiAction: UiAction = Field(default_factory=UiAction)
    data: Any | None = None
    pendingActions: list[PendingAction] = Field(default_factory=list)
