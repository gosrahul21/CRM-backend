from app.tools.catalog_tools import (
    create_category,
    create_product,
    list_categories,
    list_product_batches,
    list_products,
    update_product,
)
from app.tools.customer_tools import (
    create_customer,
    find_customer_by_phone,
    list_customers,
    record_payment,
)
from app.tools.sale_tools import (
    cancel_sale,
    confirm_sale,
    create_draft_sale,
    get_daily_sales,
    list_sales,
)
from app.tools.shop_tools import (
    get_my_shops,
    invite_member,
    list_members,
    remove_member,
)
from app.tools.stock_tools import (
    add_stock_batch,
    adjust_stock,
    record_purchase,
)

ALL_TOOLS = [
    get_my_shops,
    list_members,
    invite_member,
    remove_member,
    list_categories,
    create_category,
    list_products,
    create_product,
    update_product,
    list_product_batches,
    add_stock_batch,
    record_purchase,
    adjust_stock,
    list_customers,
    find_customer_by_phone,
    create_customer,
    record_payment,
    list_sales,
    create_draft_sale,
    confirm_sale,
    cancel_sale,
    get_daily_sales,
]

SENSITIVE_TOOLS = {
    "confirm_sale",
    "cancel_sale",
    "record_payment",
    "adjust_stock",
    "add_stock_batch",
    "record_purchase",
    "create_product",
    "update_product",
    "invite_member",
    "remove_member",
}
