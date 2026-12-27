# Twiggy Genie – AI-Powered Food Ordering Platform Using MCP

Twiggy Genie is a full-stack, safety-hardened food delivery platform built for the **India AI Open Round 2 – AI Engineer (Build)** challenge. It combines a FastAPI Commerce API, a genuine **Streamable HTTP MCP Server** (`/mcp`) built with the official Python MCP SDK, a **Gemini-powered Genie AI Agent** with a deterministic confirmation state machine, and a responsive **React + Vite + Tailwind CSS** web app featuring a persistent **right-side Genie AI chatbot**.

## Features

- **Right-Side Genie AI Chatbot**: Multi-turn natural-language ordering in English, Hindi, and Hinglish, with Web Speech API voice input/output, SSE streaming responses, expandable MCP tool traces, and inline order confirmation.
- **Genuine Remote MCP Server (`/mcp`)**: Official Python `mcp` SDK (`MCPServer`) over Streamable HTTP transport, authenticated via Bearer JWT, exposing all 8 mandatory tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- **Mandatory Server-Side Safety Guardrails**:
  - **Allergen Protection**: Normalizes allergen aliases (`peanuts` → `peanut`, `cashew` → `tree_nut`, `prawns` → `shellfish`, etc.) and conservatively rejects dishes with missing allergen metadata.
  - **Dietary Enforcement**: Strictly enforces `veg`, `nonveg`, `jain`, and `eggetarian` compatibility in backend code.
  - **Budget & High-Value Orders**: Validates budgets and requires explicit secondary confirmation in the database for orders exceeding ₹2,000.
  - **Prompt Injection Defense**: Treats restaurant/dish descriptions as untrusted data and strips injection directives.
- **Cryptographic Confirmation State Machine**: `preview_order` issues a short-lived `conf_*` token bound to `user_id`, `cart_version`, `items_snapshot`, and server-calculated `total_paise`. Cart edits invalidate pending confirmations, and replay/expired/cross-user tokens are rejected atomically.
- **Live Order Tracking**: Persistent order lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with configurable background simulator and authenticated SSE updates.

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) and [SECURITY.md](SECURITY.md) for the full system diagram, database schema, and threat mitigations.

## Technology Stack

- **Frontend**: React 18, Vite 6, Tailwind CSS 3, React Router, Lucide Icons, Web Speech API
- **Backend**: Python 3.13, FastAPI, SQLAlchemy 2, Alembic, PyJWT, bcrypt, sse-starlette
- **AI & MCP**: `google-genai` (Gemini 2.5 Flash), Official `mcp` Python SDK (`MCPServer` Streamable HTTP)
- **Database**: PostgreSQL (Supabase/Neon in production) / SQLite (local development & tests)
- **Testing**: Pytest

## Local Setup Instructions

### 1. Backend Setup
```bash
cd backend
python -m pip install -r requirements.txt
copy ..\.env.example .env
# Edit .env and set GEMINI_API_KEY, JWT_SECRET_KEY, CONFIRMATION_SECRET_KEY, DATABASE_URL
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Environment Variables

See `.env.example` for all required variables (`DATABASE_URL`, `JWT_SECRET_KEY`, `CONFIRMATION_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`, `ORDER_SIMULATOR_ENABLED`, `VITE_API_BASE_URL`).

## Evaluation Token (`POST /api/eval/token`)

Create an isolated evaluation user and obtain a Bearer JWT that works across the REST API and `/mcp`:

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Hyderabad","budget":500}'
```

Response:
```json
{
  "token": "<jwt-bearer-token>"
}
```

## Connecting an External MCP Client (MCP Inspector / Cursor)

1. Obtain a Bearer token from `POST /api/eval/token` (live: `https://twiggy-genie-81sn.onrender.com/api/eval/token`) or `POST /api/auth/login`.
2. Connect using Streamable HTTP transport to:
   - Live URL: `https://twiggy-genie-81sn.onrender.com/mcp/`
   - Local URL: `http://localhost:8000/mcp/`
   - Header: `Authorization: Bearer <your-token>`
3. Test with MCP Inspector:
   ```bash
   npx @modelcontextprotocol/inspector
   ```
   Select **Streamable HTTP**, enter `https://twiggy-genie-81sn.onrender.com/mcp/`, add the `Authorization: Bearer <token>` header, and list/call any of the 8 tools.

## Running Automated Tests & Evaluations

### Backend Test Suite (27 tests)
```bash
cd backend
pytest -v
```
All **27/27** tests pass (authentication, JWT expiry/invalidity, cross-user isolation, strict budget & "make it two" enforcement, ambiguous confirmation rejection, same-turn preview+place guard, simultaneous order atomicity, >₹2,000 confirmation via REST and MCP, prompt injection defense, and Streamable HTTP MCP tool contracts).

### M6 End-to-End Evaluation Script
Run against the live or local backend:
```bash
cd backend
python evals/run_evals.py --base-url http://127.0.0.1:8000 --limit 40
```
Generates `backend/evals/eval_report.json` and `backend/evals/eval_report.csv`.

#### Measured Evaluation Results (40/40 Official Intents, Deterministic Fallback Mode)
- **Total test cases**: 40
- **Passed / Failed**: 40 / 0 (`task_success_rate`: `1.0`)
- **Constraint violations**: 0 (`0.0%`)
- **Average tool calls**: 1.18
- **Average latency**: 74.03 ms
- **Estimated API cost**: `$0.00` (deterministic NLU fallback; configure `GEMINI_API_KEY` in `backend/.env` to measure live Gemini 2.5 Flash token usage & cost)

#### Documented Evaluation Failure, Root Cause & Fix
- **Failure**: On the stricter 40-intent run, Intent #1 (`"order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"`) failed with `exceeded_max_total_300_got_338.75`.
- **Root Cause**: `search_restaurants` filtered by dish unit price (`<= ₹300`), selecting a ₹295 dish whose total became `₹338.75` after 5% GST and ₹29 delivery fee.
- **Fix**: Updated Genie's dish-selection logic in `backend/app/agent/genie.py` to compute `dish_price * 1.05 + delivery_fee <= budget` before adding to cart, and enforced `BUDGET_EXCEEDED` in `place_order_atomic` unless explicitly approved.
- **Retest Result**: `40/40` passed (`0` constraint violations).

## Deployment

- **Live Frontend (Render Static Site)**: `https://twiggy-genie-frontend-bjjb.onrender.com`
- **Live Backend API (Render Web Service)**: `https://twiggy-genie-81sn.onrender.com`
- **Live MCP Endpoint (Streamable HTTP)**: `https://twiggy-genie-81sn.onrender.com/mcp/`
- **Database**: Render Managed PostgreSQL (`twiggy-genie-db`), auto-seeded with the 120 restaurants and 3,000 dishes.

## Known Limitations

- Free-tier Render backend instances spin down after inactivity (~40–50s cold start on first request).
- Live Gemini 2.5 Flash tool-calling evaluations require `GEMINI_API_KEY` in the runtime environment; without it, Genie runs in deterministic NLU fallback mode.
- When Google Routes API is unavailable or unconfigured, delivery travel time falls back to Haversine distance estimation (clearly labeled).
- Voice recognition relies on the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), with text input as the universal fallback.
