import time
import jwt as pyjwt
import pytest
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app.config import get_settings
from app.crm_client import AuthExpiredError, crm_client
from app.graph.builder import build_agent_graph
from app.main import app


def _make_jwt(sub: str = "7") -> str:
    secret = get_settings().jwt_secret or "test-secret-with-at-least-32-bytes-len"
    return pyjwt.encode(
        {"sub": sub, "exp": int(time.time()) + 3600},
        secret,
        algorithm="HS256",
    )


class _ScriptedToolLLM:
    def __init__(self, script: list[AIMessage]):
        self._script = list(script)
        self._idx = 0

    def bind_tools(self, tools):
        return self

    async def ainvoke(self, messages):
        msg = self._script[self._idx]
        self._idx += 1
        return msg


@pytest.mark.asyncio
async def test_read_tool_flow_and_gemini_content_blocks(monkeypatch):
    async def fake_request(method, path, *, jwt, params=None, json=None, extra_headers=None):
        assert jwt == "tok"
        assert path == "/api/v1/shops/5/reports/daily-sales"
        return {"totalAmount": 54478.18, "count": 16, "date": "2026-12-28"}

    monkeypatch.setattr(crm_client, "request", fake_request)

    llm = _ScriptedToolLLM([
        AIMessage(content="", tool_calls=[{"id": "tc1", "name": "get_daily_sales", "args": {}}]),
        AIMessage(content=[{
            "type": "text",
            "text": "Aaj ki total sale ₹54,478.18 hui hai (total 16 transactions).",
            "extras": {"signature": "sig123"},
        }]),
    ])
    graph = build_agent_graph(llm=llm)

    result = await graph.ainvoke(
        {"messages": [("user", "Aaj ki sale kitni hui?")], "shop_id": 5},
        config={"configurable": {"thread_id": "5:7:t1", "jwt": "tok", "shop_id": 5}},
    )
    resp = result["response"]
    assert resp["status"] == "ok"
    assert resp["replyText"] == "Aaj ki total sale ₹54,478.18 hui hai (total 16 transactions)."
    assert resp["requiresVoice"] is True
    assert resp["uiAction"]["type"] == "NAVIGATE"
    assert resp["uiAction"]["screen"] == "DAILY_SALES_DASHBOARD"
    assert resp["data"] == {"totalAmount": 54478.18, "count": 16, "date": "2026-12-28"}


def test_hitl_confirm_and_cancel_endpoints(monkeypatch):
    calls = []

    async def fake_request(method, path, *, jwt, params=None, json=None, extra_headers=None):
        calls.append((method, path, extra_headers))
        return {"id": 42, "status": "CONFIRMED"}

    monkeypatch.setattr(crm_client, "request", fake_request)

    # Approve flow
    llm_approve = _ScriptedToolLLM([
        AIMessage(content="", tool_calls=[{"id": "tc_confirm", "name": "confirm_sale", "args": {"saleId": 42}}]),
        AIMessage(content="Sale #42 confirmed."),
    ])
    token = _make_jwt("7")
    app.state.graph = build_agent_graph(llm=llm_approve)
    try:
        with TestClient(app) as client:
            r1 = client.post(
                "/agent/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"shopId": 3, "threadId": "s1", "message": "Confirm sale 42"},
            )
            assert r1.status_code == 200
            body1 = r1.json()
            assert body1["status"] == "confirmation_required"
            assert body1["uiAction"]["type"] == "CONFIRM_DIALOG"
            assert body1["pendingActions"][0]["tool"] == "confirm_sale"
            assert calls == []

            r2 = client.post(
                "/agent/resume",
                headers={"Authorization": f"Bearer {token}"},
                json={"shopId": 3, "threadId": "s1", "approved": True},
            )
            assert r2.status_code == 200
            body2 = r2.json()
            assert body2["status"] == "ok"
            assert len(calls) == 1
            assert calls[0][1] == "/api/v1/shops/3/sales/42/confirm"
            assert "Idempotency-Key" in calls[0][2]

            # Reject flow
            llm_reject = _ScriptedToolLLM([
                AIMessage(content="", tool_calls=[{"id": "tc_cancel", "name": "cancel_sale", "args": {"saleId": 42}}]),
                AIMessage(content="Cancelled."),
            ])
            app.state.graph = build_agent_graph(llm=llm_reject)
            r3 = client.post(
                "/agent/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"shopId": 3, "threadId": "s2", "message": "Cancel sale 42"},
            )
            assert r3.json()["status"] == "confirmation_required"

            r4 = client.post(
                "/agent/resume",
                headers={"Authorization": f"Bearer {token}"},
                json={"shopId": 3, "threadId": "s2", "approved": False},
            )
            assert r4.status_code == 200
            assert r4.json()["status"] == "ok"
            assert len(calls) == 1  # cancel_sale was NOT executed

            r5 = client.delete(
                "/agent/session/s1?shopId=3",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r5.status_code == 200
            assert r5.json() == {"deleted": True, "threadId": "s1"}
    finally:
        app.state.graph = None


def test_401_propagates_to_login_action(monkeypatch):
    async def fake_request(method, path, *, jwt, params=None, json=None, extra_headers=None):
        raise AuthExpiredError("Token expired")

    monkeypatch.setattr(crm_client, "request", fake_request)

    llm = _ScriptedToolLLM([
        AIMessage(content="", tool_calls=[{"id": "tc1", "name": "get_daily_sales", "args": {}}]),
    ])
    token = _make_jwt("7")
    app.state.graph = build_agent_graph(llm=llm)
    try:
        with TestClient(app) as client:
            r = client.post(
                "/agent/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"shopId": 3, "threadId": "s3", "message": "Sales?"},
            )
            assert r.status_code == 200
            assert r.json()["status"] == "error"
            assert r.json()["uiAction"]["screen"] == "LOGIN"
    finally:
        app.state.graph = None
