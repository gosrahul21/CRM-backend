# CRM LangGraph Agent (`crm-agent`)

FastAPI + LangGraph AI assistant service for `crm-backend`.

## Setup

```bash
cd crm-agent
uv venv --python 3.12
source .venv/bin/activate
uv pip install -e ".[dev]"
cp .env.example .env
# Edit .env with your GOOGLE_API_KEY and CRM_BASE_URL
```

## Run

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

- Health check: `GET http://localhost:8001/health`
- Swagger UI: `http://localhost:8001/docs`
- Chat: `POST http://localhost:8001/agent/chat` (with `Authorization: Bearer <user_jwt>`)
- Confirm / Reject HITL action: `POST http://localhost:8001/agent/resume`

## Test

```bash
pytest
```
