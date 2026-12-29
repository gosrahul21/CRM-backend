from typing import Any
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph
from langgraph.prebuilt import ToolNode

from app.config import get_settings
from app.graph.nodes import make_nodes
from app.graph.state import AgentState
from app.tools import ALL_TOOLS


def create_default_llm() -> ChatGoogleGenerativeAI:
    settings = get_settings()
    return ChatGoogleGenerativeAI(
        model=settings.llm_model,
        google_api_key=settings.google_api_key,
    )


def build_agent_graph(llm: Any | None = None, checkpointer: Any | None = None):
    """Compile the singleton LangGraph StateGraph for the CRM agent."""
    model = llm or create_default_llm()
    saver = checkpointer or MemorySaver()
    nodes = make_nodes(model, ALL_TOOLS)

    graph = StateGraph(AgentState)
    graph.add_node("agent", nodes["agent_node"])
    graph.add_node("hitl_gate", nodes["hitl_gate_node"])
    graph.add_node("tools", ToolNode(ALL_TOOLS, handle_tool_errors=False))
    graph.add_node("format", nodes["format_node"])

    graph.set_entry_point("agent")
    graph.add_conditional_edges(
        "agent",
        nodes["route_after_agent"],
        {"hitl_gate": "hitl_gate", "tools": "tools", "format": "format"},
    )
    graph.add_conditional_edges(
        "hitl_gate",
        nodes["route_after_hitl"],
        {"tools": "tools", "agent": "agent"},
    )
    graph.add_edge("tools", "agent")
    graph.add_edge("format", END)

    return graph.compile(checkpointer=saver)
