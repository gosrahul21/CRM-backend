from typing import Any, Literal
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.tools._helpers import call_crm, get_context


@tool
async def list_customers(config: RunnableConfig) -> Any:
    """List all customers in the current shop."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/customers")


@tool
async def find_customer_by_phone(phone: str, config: RunnableConfig) -> Any:
    """Look up a customer by phone number."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/customers/by-phone", params={"phone": phone})


@tool
async def create_customer(
    name: str,
    phone: str | None = None,
    village: str | None = None,
    aadhaarNo: str | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Create a new customer. Only pass `aadhaarNo` if the user explicitly gives a 12-digit number."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"name": name}
    if phone is not None:
        payload["phone"] = phone
    if village is not None:
        payload["village"] = village
    if aadhaarNo is not None:
        payload["aadhaarNo"] = aadhaarNo
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/customers", json=payload)


@tool
async def record_payment(
    customerId: int,
    mode: Literal["CASH", "UPI"],
    amount: float,
    saleId: int | None = None,
    config: RunnableConfig = None,
) -> Any:
    """Record a payment received from a customer (khata/credit settlement or against a saleId)."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"mode": mode, "amount": amount}
    if saleId is not None:
        payload["saleId"] = saleId
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/customers/{customerId}/payments", json=payload)
