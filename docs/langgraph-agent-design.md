# LangGraph CRM Agent Design (`crm-agent`)

Architecture and implementation blueprint for a separate Python (**FastAPI + LangGraph**) AI assistant service (`crm-agent`) integrated with `crm-backend` (Spring Boot) and the Mobile (`mobile/`) & Web (`frontend/`) apps.

---

## 1. High-Level Architecture

- **Phase 1 (Chat First):** Mobile/Web chat UI sends natural-language requests (English, Hindi, Hinglish) with the user's `Bearer JWT` and `shopId` to `crm-agent`.
- **Phase 2 (Push-to-Talk Voice):** Add `POST /agent/voice` (STT via `faster-whisper` / Sarvam AI) feeding directly into the same LangGraph pipeline. Output starts with on-device TTS (`expo-speech` / Web Speech API) when `requiresVoice` is `true`, and can later upgrade to streamed backend TTS.
- **No MCP Client in App:** Mobile/Web talk to `crm-agent` directly over HTTP/JSON for lowest latency and structured UI actions. (The same CRM tools can later be exposed via an MCP server for external AI hosts if needed.)

```mermaid
flowchart TB
    subgraph Client["Mobile (Expo) & Web"]
        UI["Chat / Voice UI + uiAction Dispatcher"]
        TTS["TTS Player (Phase 1: Device TTS / Phase 2: Audio Stream)"]
    end

    subgraph AgentApp["crm-agent (Python + FastAPI + LangGraph)"]
        API["FastAPI Layer\nPOST /agent/chat | /agent/resume | /agent/voice (Phase 2)"]
        GuardIn["Input Guardrail\n(JWT present, shopId valid, message/rate check)"]
        subgraph Graph["Compiled LangGraph (Single Singleton Graph)"]
            AgentNode["agent_node\n(LLM + bound tools)"]
            Router{"Has tool_calls?"}
            GateNode["hitl_gate_node\n(interrupt() for sensitive tools)"]
            ToolNode["tool_node\n(executes tools via httpx)"]
            FormatNode["format_node\n(Structured AgentResponse)"]
        end
        CP[("LangGraph Checkpointer\nMemorySaver (dev) -> AsyncPostgresSaver (prod)")]
    end

    subgraph Spring["crm-backend (Spring Boot)"]
        Auth["JWT Filter + ShopAuthorizationService"]
        Ctrl["/api/v1/shops/{shopId}/..."]
    end

    UI -->|"Bearer JWT + shopId + threadId + message"| API
    API --> GuardIn --> AgentNode
    AgentNode --> Router
    Router -->|"Sensitive tool"| GateNode
    Router -->|"Safe read/draft tool"| ToolNode
    Router -->|"No tools"| FormatNode
    GateNode -->|"Approved via /agent/resume"| ToolNode
    GateNode -->|"Rejected"| AgentNode
    ToolNode -->|"loops back"| AgentNode
    ToolNode -->|"httpx + Bearer JWT"| Auth --> Ctrl
    Graph <--> CP
    FormatNode -->|"JSON: status, replyText, requiresVoice, uiAction, data"| UI
    UI --> TTS
```

---

## 2. Project Structure (`crm-agent/`)

```text
crm-agent/
├── app/
│   ├── main.py                # FastAPI lifespan (init checkpointer + compile graph once), CORS, routes
│   ├── config.py              # Pydantic Settings (CRM_BASE_URL, LLM_MODEL, LLM_API_KEY, DATABASE_URL)
│   ├── schemas.py             # ChatRequest, ResumeRequest, UiAction, AgentResponse
│   ├── prompts.py             # SYSTEM_PROMPT + tool guardrails
│   ├── crm_client.py          # Async httpx wrapper: forwards Bearer JWT, handles 400/401/403/404 cleanly
│   ├── tools/
│   │   ├── __init__.py        # Exports ALL_TOOLS + SENSITIVE_TOOLS
│   │   ├── shop_tools.py      # get_my_shops, list_members, invite_member, remove_member
│   │   ├── catalog_tools.py   # list_categories, create_category, list_products (fuzzy search), create_product, update_product, list_product_batches
│   │   ├── stock_tools.py     # add_stock_batch, record_purchase, adjust_stock
│   │   ├── customer_tools.py  # list_customers, find_customer_by_phone, create_customer, record_payment
│   │   └── sale_tools.py      # list_sales, create_draft_sale, confirm_sale, cancel_sale, get_daily_sales
│   └── graph/
│       ├── state.py           # AgentState TypedDict
│       ├── nodes.py           # agent_node, hitl_gate_node, format_node, router
│       └── builder.py         # Builds & compiles graph once at app startup
├── tests/
│   ├── test_graph_flow.py     # Mocked crm_client tests (draft -> confirm interrupt -> resume)
│   └── test_crm_tools.py      # Integration smoke tests against local Spring Boot
├── requirements.txt
└── .env
```

---

## 3. Complete Tool Catalog (Mapped to `crm-backend` Controllers & DTOs)

> `shopId` and `jwt` are injected via `RunnableConfig["configurable"]`—never exposed as LLM tool arguments (except `get_my_shops` for listing shops).

### A. Shop & Team (`ShopController`, `ShopMemberController`)
| Tool Name | Method & Endpoint | Params (from DTO) | Guardrail / Prompt Rule |
| :--- | :--- | :--- | :--- |
| `get_my_shops` | `GET /api/v1/shops/mine` | *(none)* | List shops accessible to the logged-in user. |
| `list_members` | `GET /api/v1/shops/{shopId}/members` | *(none)* | List all staff/members and their roles/permissions. |
| `invite_member` | `POST /api/v1/shops/{shopId}/members` | `name: str`, `phone: str` (`+91XXXXXXXXXX`), `role: ShopUserType`, `permissions?: list[str]` | **HITL required.** Confirm name, `+91` phone, and role first. |
| `remove_member` | `DELETE /api/v1/shops/{shopId}/members/{memberId}` | `memberId: int` | **HITL required.** Never call without explicit approval. |

### B. Products & Categories (`CategoryController`, `ProductController`)
| Tool Name | Method & Endpoint | Params (from DTO) | Guardrail / Prompt Rule |
| :--- | :--- | :--- | :--- |
| `list_categories` | `GET /api/v1/shops/{shopId}/categories` | *(none)* | Call before `create_product` to resolve `categoryId`. |
| `create_category` | `POST /api/v1/shops/{shopId}/categories` | `name: str`, `parentId?: int` | Create a new product category. |
| `list_products` | `GET /api/v1/shops/{shopId}/products` | `query?: str` (client-side fuzzy filter) | Always call to resolve `productId` before sales/stock/updates. |
| `create_product` | `POST /api/v1/shops/{shopId}/products` | `categoryId: int`, `name: str`, `unit: str`, `sellingPrice: float`, `gstRate: float`, `brand?: str`, `packSize?: str`, `packQuantity?: float`, `packUnit?: str`, `allowLoose: bool = false`, `loosePrice?: float`, `lowStockLevel?: float`, `subsidised: bool = false` | **HITL recommended.** Ask user for missing required fields. |
| `update_product` | `PATCH /api/v1/shops/{shopId}/products/{productId}` | `productId: int` + full `ProductRequest` body | **HITL recommended.** Fetch current product first and keep unchanged required fields. |
| `list_product_batches` | `GET /api/v1/shops/{shopId}/products/{productId}/batches` | `productId: int` | Call before `adjust_stock` to resolve `batchId`. |

### C. Inventory & Stock (`ProductController`, `StockController`)
| Tool Name | Method & Endpoint | Params (from DTO) | Guardrail / Prompt Rule |
| :--- | :--- | :--- | :--- |
| `add_stock_batch` | `POST /api/v1/shops/{shopId}/products/{productId}/batches` | `productId: int`, `quantity: float`, `costPrice: float`, `batchNo?: str`, `expiryDate?: str (YYYY-MM-DD)` | **HITL required.** Confirm product, quantity, and cost price. |
| `record_purchase` | `POST /api/v1/shops/{shopId}/purchases` | `supplierId: int`, `invoiceNo: str`, `purchaseDate: str (YYYY-MM-DD)`, `items: [{ productId, quantity, costPrice, batchNo?, expiryDate? }]` | **HITL required.** Confirm invoice details before calling. |
| `adjust_stock` | `POST /api/v1/shops/{shopId}/stock-adjustments` | `batchId: int`, `type: StockMovementType`, `quantity: float`, `note?: str` | **HITL required.** Resolve `batchId` via `list_product_batches` first. |

### D. Customers & Payments (`CustomerController`)
| Tool Name | Method & Endpoint | Params (from DTO) | Guardrail / Prompt Rule |
| :--- | :--- | :--- | :--- |
| `list_customers` | `GET /api/v1/shops/{shopId}/customers` | *(none)* | List all customers of the shop. |
| `find_customer_by_phone` | `GET /api/v1/shops/{shopId}/customers/by-phone` | `phone: str` | Look up customer by phone number. |
| `create_customer` | `POST /api/v1/shops/{shopId}/customers` | `name: str`, `phone?: str`, `village?: str`, `aadhaarNo?: str (12 digits)` | Only pass `aadhaarNo` if explicitly provided (12 digits). |
| `record_payment` | `POST /api/v1/shops/{shopId}/customers/{customerId}/payments` | `customerId: int`, `mode: PaymentMode`, `amount: float`, `saleId?: int` | **HITL required.** Confirm customer, amount, and mode. |

### E. Sales & Reports (`SaleController`, `ReportController`)
| Tool Name | Method & Endpoint | Params (from DTO) | Guardrail / Prompt Rule |
| :--- | :--- | :--- | :--- |
| `list_sales` | `GET /api/v1/shops/{shopId}/sales` | *(none)* | List recent sales to resolve `saleId`. |
| `create_draft_sale` | `POST /api/v1/shops/{shopId}/sales` | `customerId?: int`, `items: [{ productId, quantity, batchId?, loose? }]`, `paymentMode: PaymentMode`, `posReference?: str` | Safe default for billing. Creates a draft without deducting final stock. |
| `confirm_sale` | `POST /api/v1/shops/{shopId}/sales/{saleId}/confirm` | `saleId: int`, `paymentMode?: PaymentMode`, header `Idempotency-Key` | **HITL required.** Always pass a deterministic/unique `Idempotency-Key`. |
| `cancel_sale` | `POST /api/v1/shops/{shopId}/sales/{saleId}/cancel` | `saleId: int` | **HITL required.** Confirm before cancelling. |
| `get_daily_sales` | `GET /api/v1/shops/{shopId}/reports/daily-sales` | *(none)* | Get today's daily sales summary. |

> **Blocked from LLM:** `POST /api/v1/shops/{shopId}/sales/complete`, `POST /api/v1/shops`, and `AuthController` are intentionally not registered as tools. All AI billing uses `create_draft_sale` -> `confirm_sale`.

---

## 4. System Prompt (`app/prompts.py`)

```text
You are a fast, helpful CRM assistant for a shopkeeper (dukandar) and their staff.
You understand English, Hindi, and Hinglish. Reply in the same language the user uses, keeping replies short and clear (1-2 sentences when possible).

Rules:
1. NEVER invent IDs (productId, customerId, batchId, categoryId, saleId). Always call the corresponding list/lookup tool first to find the exact ID.
2. If multiple products or customers match, ask a short clarifying question before taking action.
3. For ALL sales, create a DRAFT first using `create_draft_sale`, show the itemized summary (items, qty, payment mode, total if returned), and ask for confirmation before calling `confirm_sale`.
4. Always ask for explicit user confirmation before calling: `confirm_sale`, `cancel_sale`, `record_payment`, `adjust_stock`, `add_stock_batch`, `record_purchase`, `invite_member`, or `remove_member`.
5. If a backend API returns 403 Forbidden, tell the user plainly that they do not have permission for this action. Do not retry.
6. If required information is missing (e.g., payment mode, cost price, phone in +91XXXXXXXXXX format), ask only for the missing fields.
7. Always respond using the required JSON structure:
   - `replyText`: concise response for the user.
   - `requiresVoice`: true only for short spoken confirmations or summaries; false for lists/tables.
   - `uiAction`: choose the best UI screen/modal to show (`NAVIGATE`, `SHOW_MODAL`, `SHOW_LIST`, `CONFIRM_DIALOG`, or `NONE`).
   - `data`: the relevant structured object/list returned by the tool, or null.
```

---

## 5. LangGraph Implementation Design

### A. State (`app/graph/state.py`)

```python
from typing import Annotated, Any
from typing_extensions import TypedDict
from langgraph.graph.message import add_messages

class AgentState(TypedDict):
    messages: Annotated[list, add_messages]
    shop_id: int
    last_tool_data: Any | None
    response: dict[str, Any] | None
```

### B. Passing `jwt` & `shop_id` Safely via `RunnableConfig`

```python
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

@tool
async def list_products(query: str | None = None, config: RunnableConfig = None) -> list[dict]:
    """List products in the shop. Optionally pass `query` to fuzzy-filter matches."""
    jwt = config["configurable"]["jwt"]
    shop_id = config["configurable"]["shop_id"]
    products = await crm_client.get(f"/api/v1/shops/{shop_id}/products", jwt=jwt)
    if query:
        return fuzzy_filter(products, query, limit=10)
    return products[:50]
```

### C. Human-in-the-Loop Gate (`app/graph/nodes.py` & `builder.py`)

```python
from langgraph.types import interrupt
from langchain_core.messages import ToolMessage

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

def route_after_agent(state: AgentState) -> str:
    last_msg = state["messages"][-1]
    if not getattr(last_msg, "tool_calls", None):
        return "format"
    if any(tc["name"] in SENSITIVE_TOOLS for tc in last_msg.tool_calls):
        return "hitl_gate"
    return "tools"

def hitl_gate_node(state: AgentState):
    last_msg = state["messages"][-1]
    sensitive_calls = [tc for tc in last_msg.tool_calls if tc["name"] in SENSITIVE_TOOLS]

    decision = interrupt({
        "type": "CONFIRM_ACTION",
        "actions": [{"tool": tc["name"], "args": tc["args"]} for tc in sensitive_calls],
    })

    if decision.get("approved"):
        return {}

    cancel_msgs = [
        ToolMessage(
            tool_call_id=tc["id"],
            content="User cancelled this action. Do not retry unless asked again.",
        )
        for tc in last_msg.tool_calls
    ]
    return {"messages": cancel_msgs}
```

Wiring the edges:
```python
graph.add_conditional_edges("agent", route_after_agent, {
    "hitl_gate": "hitl_gate",
    "tools": "tools",
    "format": "format",
})
graph.add_conditional_edges(
    "hitl_gate",
    lambda s: "agent" if isinstance(s["messages"][-1], ToolMessage) else "tools",
    {"tools": "tools", "agent": "agent"},
)
graph.add_edge("tools", "agent")
graph.add_edge("format", END)
```

---

## 6. FastAPI Contract & Schemas (`app/schemas.py` & `app/main.py`)

```python
from typing import Any, Literal
from pydantic import BaseModel

class UiAction(BaseModel):
    type: Literal["NONE", "NAVIGATE", "SHOW_MODAL", "SHOW_LIST", "CONFIRM_DIALOG"] = "NONE"
    screen: str | None = None
    params: dict[str, Any] = {}

class AgentResponse(BaseModel):
    status: Literal["ok", "confirmation_required", "error"] = "ok"
    replyText: str
    requiresVoice: bool = False
    uiAction: UiAction = UiAction()
    data: Any | None = None
```

### Endpoints
1. **`POST /agent/chat`**
   - Header: `Authorization: Bearer <user_jwt>`
   - Body: `{ "shopId": 1, "threadId": "uuid", "message": "..." }`
   - Derives `user_id` from the JWT `sub` claim and scopes LangGraph `thread_id = f"{shop_id}:{user_id}:{thread_id}"`.
   - If the graph hits `interrupt()`, returns `status: "confirmation_required"` with `uiAction.type = "CONFIRM_DIALOG"`.
2. **`POST /agent/resume`**
   - Header: `Authorization: Bearer <user_jwt>`
   - Body: `{ "shopId": 1, "threadId": "uuid", "approved": true }`
   - Invokes `graph.ainvoke(Command(resume={"approved": req.approved}), config=config)` and returns the final `AgentResponse`.
3. **`POST /agent/voice`** *(Phase 2)*
   - Accepts multipart audio + `Authorization: Bearer <user_jwt>` + `shopId` + `threadId` -> STT -> calls the same graph flow.

---

## 7. Error Handling & Idempotency Guardrails

- **`confirm_sale` Idempotency:** Send `Idempotency-Key: f"agent-{tool_call_id}"` header to prevent duplicate stock deductions on retries.
- **`401 Unauthorized`:** Raise `AuthExpiredError` -> return `status: "error"` with `uiAction: { "type": "NAVIGATE", "screen": "LOGIN" }`.
- **`403 Forbidden`:** Tool returns `"PERMISSION_DENIED: You do not have permission for this action."` so the LLM informs the user without retrying.
- **`400 Bad Request`:** Tool forwards Spring Boot's validation message so the LLM asks only for missing/corrected inputs.

---

## 8. Frontend Integration & Rollout Plan

### UI `uiAction` Dispatcher
| `uiAction.type` | Frontend Action |
| :--- | :--- |
| `NONE` | Render `replyText` in chat. |
| `NAVIGATE` | Open target screen (`DAILY_SALES_DASHBOARD`, `CUSTOMER_DETAIL`, `PRODUCTS`, `SALES`). |
| `SHOW_MODAL` | Open modal with `data` (e.g., `DRAFT_SALE` card with Confirm/Edit). |
| `SHOW_LIST` | Render inline table/list from `data` (e.g., product batches, sales). |
| `CONFIRM_DIALOG` | Show Yes / Cancel buttons wired to `POST /agent/resume`. |

### Rollout Milestones
1. **Step 1:** Scaffold `crm-agent/` with `MemorySaver` + 5 core tools (`get_daily_sales`, `list_products`, `find_customer_by_phone`, `create_draft_sale`, `confirm_sale`).
2. **Step 2:** Wire chat screen in `mobile/` and `frontend/` to `POST /agent/chat` + `POST /agent/resume` and verify with real user JWTs.
3. **Step 3:** Add remaining tools (categories, batches, purchases, stock adjustments, customers, payments, members).
4. **Step 4:** Add push-to-talk audio input (`POST /agent/voice`) + device TTS (`expo-speech` / Web Speech API), then optionally backend streamed TTS.
5. **Step 5:** Switch `MemorySaver` -> `AsyncPostgresSaver` and deploy `crm-agent` on AWS ECS Fargate (or App Runner if supported in the selected Region) alongside `crm-backend`.
