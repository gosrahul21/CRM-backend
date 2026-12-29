import uuid
from typing import Any, Literal
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.tools._helpers import call_crm, get_context


class SaleItemInput(BaseModel):
    productId: int
    quantity: float = Field(..., gt=0)
    batchId: int | None = None
    loose: bool | None = None


@tool
async def list_sales(config: RunnableConfig) -> Any:
    """List recent sales for the shop. Use to find a saleId before confirming or cancelling."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/sales")


@tool
async def create_draft_sale(
    items: list[SaleItemInput],
    paymentMode: Literal["CASH", "UPI"],
    customerId: int | None = None,
    posReference: str | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Create a DRAFT sale (safe default before final confirmation). Always resolve productId via list_products first."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {
        "items": [item.model_dump(exclude_none=True) for item in items],
        "paymentMode": paymentMode,
    }
    if customerId is not None:
        payload["customerId"] = customerId
    if posReference is not None:
        payload["posReference"] = posReference
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/sales", json=payload)


@tool
async def confirm_sale(
    saleId: int,
    paymentMode: Literal["CASH", "UPI"] | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Confirm a draft sale and deduct stock. Always create a draft first and confirm only after user approval."""
    _, shop_id = get_context(config)
    params = {"paymentMode": paymentMode} if paymentMode is not None else None
    idempotency_key = f"agent-{uuid.uuid4()}"
    return await call_crm(
        config,
        "POST",
        f"/api/v1/shops/{shop_id}/sales/{saleId}/confirm",
        params=params,
        extra_headers={"Idempotency-Key": idempotency_key},
    )


@tool
async def cancel_sale(saleId: int, config: RunnableConfig) -> Any:
    """Cancel a sale by saleId."""
    _, shop_id = get_context(config)
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/sales/{saleId}/cancel")


@tool
async def get_daily_sales(config: RunnableConfig) -> Any:
    """Get today's daily sales summary report for the shop."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/reports/daily-sales")
