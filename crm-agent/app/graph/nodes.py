import json
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.types import interrupt

from app.graph.state import AgentState
from app.prompts import SYSTEM_PROMPT
from app.schemas import AgentResponse, UiAction
from app.tools import SENSITIVE_TOOLS

_TOOL_UI_MAP: dict[str, tuple[str, str]] = {
    "get_daily_sales": ("NAVIGATE", "DAILY_SALES_DASHBOARD"),
    "create_draft_sale": ("SHOW_MODAL", "DRAFT_SALE"),
    "confirm_sale": ("NAVIGATE", "SALES"),
    "cancel_sale": ("NAVIGATE", "SALES"),
    "list_sales": ("SHOW_LIST", "SALES"),
    "find_customer_by_phone": ("NAVIGATE", "CUSTOMER_DETAIL"),
    "create_customer": ("NAVIGATE", "CUSTOMER_DETAIL"),
    "list_customers": ("SHOW_LIST", "CUSTOMERS"),
    "list_products": ("SHOW_LIST", "PRODUCTS"),
    "create_product": ("SHOW_LIST", "PRODUCTS"),
    "update_product": ("SHOW_LIST", "PRODUCTS"),
    "list_product_batches": ("SHOW_LIST", "BATCHES"),
    "list_members": ("SHOW_LIST", "MEMBERS"),
}


def extract_text(content: Any) -> str:
    """Extract clean plain text from string or Gemini multimodal/thinking content blocks."""
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict):
                # Skip thinking blocks; keep text blocks
                if block.get("type") == "thinking":
                    continue
                if "text" in block and isinstance(block["text"], str):
                    parts.append(block["text"])
        return "\n".join(p.strip() for p in parts if p.strip()).strip()
    if isinstance(content, dict) and isinstance(content.get("text"), str):
        return content["text"].strip()
    return str(content).strip()


def _extract_latest_tool_info(messages: list[Any]) -> tuple[str | None, Any | None]:
    """Return (tool_name, parsed_payload) from the latest ToolMessage in the current turn."""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage):
            break
        if isinstance(msg, ToolMessage):
            content = msg.content
            parsed: Any = content
            if isinstance(content, str):
                try:
                    parsed = json.loads(content)
                except json.JSONDecodeError:
                    parsed = content
            return msg.name, parsed
    return None, None


def _build_ui_action(tool_name: str | None, data: Any | None) -> UiAction:
    if not tool_name or (isinstance(data, dict) and ("error" in data or data.get("cancelled"))):
        return UiAction(type="NONE")

    mapping = _TOOL_UI_MAP.get(tool_name)
    if not mapping:
        return UiAction(type="NONE")

    action_type, screen = mapping
    params: dict[str, Any] = {}
    if tool_name == "create_draft_sale" and isinstance(data, dict) and data.get("id") is not None:
        params["saleId"] = data["id"]
    elif tool_name in {"find_customer_by_phone", "create_customer"} and isinstance(data, dict) and data.get("id") is not None:
        params["customerId"] = data["id"]

    return UiAction(type=action_type, screen=screen, params=params)


def make_nodes(base_llm: Any, tools: list[Any]):
    """Create LangGraph node functions bound to the provided LLM and tools."""

    llm_with_tools = base_llm.bind_tools(tools)

    async def agent_node(state: AgentState) -> dict[str, Any]:
        msgs = [SystemMessage(content=SYSTEM_PROMPT)] + list(state["messages"])
        ai_msg = await llm_with_tools.ainvoke(msgs)
        return {"messages": [ai_msg]}

    def route_after_agent(state: AgentState) -> str:
        last_msg = state["messages"][-1]
        tool_calls = getattr(last_msg, "tool_calls", None) or []
        if not tool_calls:
            return "format"
        if any(tc["name"] in SENSITIVE_TOOLS for tc in tool_calls):
            return "hitl_gate"
        return "tools"

    def hitl_gate_node(state: AgentState) -> dict[str, Any]:
        last_msg = state["messages"][-1]
        tool_calls = getattr(last_msg, "tool_calls", None) or []
        sensitive_calls = [
            {"tool": tc["name"], "args": tc.get("args", {})}
            for tc in tool_calls
            if tc["name"] in SENSITIVE_TOOLS
        ]

        decision = interrupt({
            "type": "CONFIRM_ACTION",
            "actions": sensitive_calls,
        })

        if isinstance(decision, dict) and decision.get("approved"):
            return {}

        cancel_msgs = [
            ToolMessage(
                tool_call_id=tc["id"],
                name=tc["name"],
                content=json.dumps({"cancelled": True, "message": "User cancelled this action."}),
            )
            for tc in tool_calls
        ]
        return {"messages": cancel_msgs}

    def route_after_hitl(state: AgentState) -> str:
        last_msg = state["messages"][-1]
        if isinstance(last_msg, ToolMessage):
            return "agent"
        return "tools"

    async def format_node(state: AgentState) -> dict[str, Any]:
        last_msg = state["messages"][-1]
        reply_text = extract_text(last_msg.content) or "Done."
        tool_name, latest_data = _extract_latest_tool_info(state["messages"])
        ui_action = _build_ui_action(tool_name, latest_data)
        requires_voice = ui_action.type != "SHOW_LIST" and len(reply_text) <= 220

        response = AgentResponse(
            status="ok",
            replyText=reply_text,
            requiresVoice=requires_voice,
            uiAction=ui_action,
            data=latest_data,
        )
        return {"response": response.model_dump()}

    return {
        "agent_node": agent_node,
        "route_after_agent": route_after_agent,
        "hitl_gate_node": hitl_gate_node,
        "route_after_hitl": route_after_hitl,
        "format_node": format_node,
    }
