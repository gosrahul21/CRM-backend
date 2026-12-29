from typing import Any
from typing_extensions import TypedDict
from langgraph.graph.message import add_messages
from typing import Annotated


class AgentState(TypedDict):
    """LangGraph conversation state."""

    messages: Annotated[list, add_messages]
    shop_id: int
    response: dict[str, Any] | None
