from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from langgraph.types import Command

from app.config import get_settings
from app.crm_client import AuthExpiredError, extract_user_id
from app.graph.builder import build_agent_graph
from app.schemas import AgentResponse, ChatRequest, PendingAction, ResumeRequest, UiAction


def _parse_bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization Bearer token")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty Bearer token")
    return token


def _build_interrupt_response(result: dict[str, Any]) -> AgentResponse | None:
    interrupts = result.get("__interrupt__")
    if not interrupts:
        return None

    payload = interrupts[0].value if hasattr(interrupts[0], "value") else interrupts[0]
    actions_raw = payload.get("actions", []) if isinstance(payload, dict) else []
    pending = [PendingAction(tool=a["tool"], args=a.get("args", {})) for a in actions_raw]
    names = ", ".join(p.tool for p in pending) or "this action"

    return AgentResponse(
        status="confirmation_required",
        replyText=f"Please confirm before executing: {names}.",
        requiresVoice=True,
        uiAction=UiAction(
            type="CONFIRM_DIALOG",
            screen="CONFIRM_ACTION",
            params={"actions": [p.model_dump() for p in pending]},
        ),
        data={"actions": [p.model_dump() for p in pending]},
        pendingActions=pending,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    if getattr(app.state, "graph", None) is not None:
        yield
        return

    settings = get_settings()
    if settings.database_url:
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

        async with AsyncPostgresSaver.from_conn_string(settings.database_url) as checkpointer:
            await checkpointer.setup()
            app.state.graph = build_agent_graph(checkpointer=checkpointer)
            yield
    else:
        app.state.graph = build_agent_graph()
        yield


app = FastAPI(title="CRM LangGraph Agent", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


async def _invoke_graph(shop_id: int, thread_id: str, authorization: str | None, payload: Any) -> AgentResponse:
    """Validate caller JWT, scope thread_id per shop+user, and execute the LangGraph workflow."""
    jwt_token = _parse_bearer_token(authorization)
    try:
        user_id = extract_user_id(jwt_token)
    except AuthExpiredError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    config = {
        "configurable": {
            "thread_id": f"{shop_id}:{user_id}:{thread_id}",
            "jwt": jwt_token,
            "shop_id": shop_id,
        }
    }

    try:
        result = await app.state.graph.ainvoke(payload, config=config)
    except AuthExpiredError:
        return AgentResponse(
            status="error",
            replyText="Session expired. Please log in again.",
            requiresVoice=False,
            uiAction=UiAction(type="NAVIGATE", screen="LOGIN"),
        )

    if interrupt_resp := _build_interrupt_response(result):
        return interrupt_resp

    return AgentResponse(**result["response"])


@app.post("/agent/chat", response_model=AgentResponse)
async def chat(req: ChatRequest, authorization: str | None = Header(default=None)):
    return await _invoke_graph(
        req.shopId,
        req.threadId,
        authorization,
        {"messages": [("user", req.message)], "shop_id": req.shopId},
    )


@app.post("/agent/resume", response_model=AgentResponse)
async def resume(req: ResumeRequest, authorization: str | None = Header(default=None)):
    return await _invoke_graph(
        req.shopId,
        req.threadId,
        authorization,
        Command(resume={"approved": req.approved}),
    )


@app.delete("/agent/session/{thread_id}")
async def delete_session(
    thread_id: str,
    shopId: int = Query(..., gt=0),
    authorization: str | None = Header(default=None),
):
    """Clear conversation context/checkpoint for a finished bill or chat session."""
    jwt_token = _parse_bearer_token(authorization)
    try:
        user_id = extract_user_id(jwt_token)
    except AuthExpiredError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    scoped_thread_id = f"{shopId}:{user_id}:{thread_id}"
    checkpointer = getattr(app.state.graph, "checkpointer", None)
    if checkpointer is not None and hasattr(checkpointer, "adelete_thread"):
        await checkpointer.adelete_thread(scoped_thread_id)
    return {"deleted": True, "threadId": thread_id}
