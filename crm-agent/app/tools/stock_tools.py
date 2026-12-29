from typing import Any, Literal
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.tools._helpers import call_crm, get_context


class PurchaseItemInput(BaseModel):
    productId: int
    quantity: float = Field(..., gt=0)
    costPrice: float = Field(..., gt=0)
    batchNo: str | None = None
    expiryDate: str | None = Field(default=None, description="YYYY-MM-DD")


@tool
async def add_stock_batch(
    productId: int,
    quantity: float,
    costPrice: float,
    batchNo: str | None = None,
    expiryDate: str | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Add a new stock batch for an existing product. `expiryDate` format if given: YYYY-MM-DD."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"quantity": quantity, "costPrice": costPrice}
    if batchNo is not None:
        payload["batchNo"] = batchNo
    if expiryDate is not None:
        payload["expiryDate"] = expiryDate
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/products/{productId}/batches", json=payload)


@tool
async def record_purchase(
    supplierId: int,
    invoiceNo: str,
    purchaseDate: str,
    items: list[PurchaseItemInput],
    config: RunnableConfig = None,
) -> Any:
    """Record a supplier purchase invoice (`purchaseDate` in YYYY-MM-DD) with one or more product items."""
    _, shop_id = get_context(config)
    payload = {
        "supplierId": supplierId,
        "invoiceNo": invoiceNo,
        "purchaseDate": purchaseDate,
        "items": [item.model_dump(exclude_none=True) for item in items],
    }
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/purchases", json=payload)


@tool
async def adjust_stock(
    batchId: int,
    type: Literal["PURCHASE", "SALE", "RETURN", "DAMAGE", "CORRECTION"],
    quantity: float,
    note: str | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Adjust stock quantity on a specific batch (e.g., DAMAGE, RETURN, CORRECTION). Resolve batchId via list_product_batches first."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"batchId": batchId, "type": type, "quantity": quantity}
    if note is not None:
        payload["note"] = note
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/stock-adjustments", json=payload)
