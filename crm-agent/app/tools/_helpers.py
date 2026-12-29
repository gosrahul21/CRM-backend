from typing import Any
from langchain_core.runnables import RunnableConfig

from app.crm_client import CrmApiError, crm_client


def get_context(config: RunnableConfig) -> tuple[str, int]:
    """Extract caller JWT and active shop_id from RunnableConfig."""
    configurable = config.get("configurable", {})
    jwt = configurable.get("jwt")
    shop_id = configurable.get("shop_id")
    if not jwt or not shop_id:
        raise ValueError("Missing jwt or shop_id in runnable config")
    return str(jwt), int(shop_id)


async def call_crm(
    config: RunnableConfig,
    method: str,
    path: str,
    *,
    params: dict[str, Any] | None = None,
    json: dict[str, Any] | None = None,
    extra_headers: dict[str, str] | None = None,
) -> Any:
    """Execute a CRM request and return a safe error dict on 4xx/5xx instead of crashing the graph."""
    jwt, _ = get_context(config)
    try:
        return await crm_client.request(
            method,
            path,
            jwt=jwt,
            params=params,
            json=json,
            extra_headers=extra_headers,
        )
    except CrmApiError as exc:
        return {"error": exc.message, "statusCode": exc.status_code}
