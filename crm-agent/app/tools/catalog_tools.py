from difflib import SequenceMatcher
from typing import Any
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.tools._helpers import call_crm, get_context


def _fuzzy_filter_products(products: list[dict[str, Any]], query: str, limit: int = 10) -> list[dict[str, Any]]:
    q = query.strip().lower()
    if not q:
        return products[:limit]

    scored: list[tuple[float, dict[str, Any]]] = []
    for prod in products:
        name = str(prod.get("name", "")).lower()
        brand = str(prod.get("brand", "") or "").lower()
        haystack = f"{brand} {name}".strip()
        if q in haystack:
            score = 1.0 + (len(q) / max(len(haystack), 1))
        else:
            score = max(
                SequenceMatcher(None, q, name).ratio(),
                SequenceMatcher(None, q, haystack).ratio(),
            )
        if score >= 0.35:
            scored.append((score, prod))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:limit]]


@tool
async def list_categories(config: RunnableConfig) -> Any:
    """List all product categories available for the shop. Call before create_product to resolve categoryId."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/categories")


@tool
async def create_category(name: str, parentId: int | None = None, config: RunnableConfig = None) -> Any:
    """Create a new product category in the shop, optionally nested under parentId."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {"name": name}
    if parentId is not None:
        payload["parentId"] = parentId
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/categories", json=payload)


@tool
async def list_products(query: str | None = None, config: RunnableConfig = None) -> Any:
    """List products in the shop. Always pass `query` (e.g. 'maggi', 'milk') when searching by name to get top matches."""
    _, shop_id = get_context(config)
    result = await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/products")
    if isinstance(result, list) and query:
        return _fuzzy_filter_products(result, query)
    if isinstance(result, list):
        return result[:50]
    return result


@tool
async def create_product(
    categoryId: int,
    name: str,
    unit: str,
    sellingPrice: float,
    gstRate: float,
    brand: str | None = None,
    packSize: str | None = None,
    packQuantity: float | None = None,
    packUnit: str | None = None,
    allowLoose: bool = False,
    loosePrice: float | None = None,
    lowStockLevel: float | None = None,
    subsidised: bool = False,
    config: RunnableConfig = None,
) -> Any:
    """Create a new product in the shop catalog. Resolve categoryId via list_categories first."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {
        "categoryId": categoryId,
        "name": name,
        "unit": unit,
        "sellingPrice": sellingPrice,
        "gstRate": gstRate,
        "allowLoose": allowLoose,
        "subsidised": subsidised,
    }
    optional_fields = {
        "brand": brand,
        "packSize": packSize,
        "packQuantity": packQuantity,
        "packUnit": packUnit,
        "loosePrice": loosePrice,
        "lowStockLevel": lowStockLevel,
    }
    for key, val in optional_fields.items():
        if val is not None:
            payload[key] = val
    return await call_crm(config, "POST", f"/api/v1/shops/{shop_id}/products", json=payload)


@tool
async def update_product(
    productId: int,
    categoryId: int,
    name: str,
    unit: str,
    sellingPrice: float,
    gstRate: float,
    brand: str | None = None,
    packSize: str | None = None,
    packQuantity: float | None = None,
    packUnit: str | None = None,
    allowLoose: bool = False,
    loosePrice: float | None = None,
    lowStockLevel: float | None = None,
    subsidised: bool = False,
    config: RunnableConfig = None,
) -> Any:
    """Update an existing product. Fetch current product details via list_products first so unchanged required fields are preserved."""
    _, shop_id = get_context(config)
    payload: dict[str, Any] = {
        "categoryId": categoryId,
        "name": name,
        "unit": unit,
        "sellingPrice": sellingPrice,
        "gstRate": gstRate,
        "allowLoose": allowLoose,
        "subsidised": subsidised,
    }
    optional_fields = {
        "brand": brand,
        "packSize": packSize,
        "packQuantity": packQuantity,
        "packUnit": packUnit,
        "loosePrice": loosePrice,
        "lowStockLevel": lowStockLevel,
    }
    for key, val in optional_fields.items():
        if val is not None:
            payload[key] = val
    return await call_crm(config, "PATCH", f"/api/v1/shops/{shop_id}/products/{productId}", json=payload)


@tool
async def list_product_batches(productId: int, config: RunnableConfig) -> Any:
    """List stock batches (batchId, batchNo, expiryDate, remaining quantity) for a given productId."""
    _, shop_id = get_context(config)
    return await call_crm(config, "GET", f"/api/v1/shops/{shop_id}/products/{productId}/batches")
