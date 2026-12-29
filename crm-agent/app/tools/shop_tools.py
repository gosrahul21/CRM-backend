from typing import Any, Literal
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.tools._helpers import call_crm, get_context


@tool
async def get_my_shops(config: RunnableConfig) -> Any:
    """List all shops accessible to the logged-in user. Use when the user asks which shops they own or manage."""
    return await call_crm(config, "GET", "/api/v1/shops/mine")


@tool
async def list_members(config: RunnableConfig) -> Any:
    """List all staff/team members of the current shop along with their roles and permissions."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/members")


@tool
async def invite_member(
    name: str,
    phone: str,
    role: Literal["OWNER", "STAFF"],
    permissions: list[str] | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Invite a new team member to the shop.
    `phone` MUST be in +91XXXXXXXXXX format (e.g. +919876543210).
    `role` must be OWNER or STAFF.
    """
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"name": name, "phone": phone, "role": role}
    if permissions is not None:
        payload["permissions"] = permissions
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/members", json=payload)


@tool
async def remove_member(memberId: int, config: RunnableConfig) -> Any:
    """Remove a team member from the shop by memberId. Always resolve memberId via list_members first."""
    _, shop_id = get_context(config)
    return await call_crm(config, "DELETE", f"/api/v1/shops/{shop_id}/members/{memberId}")
