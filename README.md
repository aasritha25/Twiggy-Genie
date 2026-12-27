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
- **AI & MCP**: `google-genai` (Gemini 3.5 Flash-Lite), Official `mcp` Python SDK (`MCPServer` Streamable HTTP)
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

See `.env.example` for all required variables (`DATABASE_URL`, `JWT_SECRET_KEY`, `CONFIRMATION_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`, `ORDER_SIMULATOR_ENABLED`, `VITE_API_BASE_URL`). The live Render backend currently uses `GEMINI_MODEL=gemini-3.5-flash-lite`. Set this variable explicitly when running locally. Keep API keys and signing secrets outside Git and never expose them in the frontend.

## Judge / Demo Login

No shared production login is published. Judges can create a fresh personal test account using the [registration page](https://twiggy-genie-frontend-bjjb.onrender.com/register). Enter test account details and a unique password, then complete the dietary profile, city/address, allergens and default budget. To return, use the [login page](https://twiggy-genie-frontend-bjjb.onrender.com/login) and select password login (or email OTP if configured).

For automated testing and external MCP clients, use the isolated evaluation token endpoint below instead of a shared password. It creates a fresh user for each test, so carts and orders do not overlap. Use fictitious test data and do not enter real payment information.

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

### Backend Test Suite (29 tests)
```bash
cd backend
pytest -v
```
All **29/29** tests pass (authentication, JWT expiry/invalidity, cross-user isolation, official 120-restaurant/3,000-dish dataset integrity & eval `data_source` isolation, runtime mode metadata, strict budget & "make it two" enforcement, ambiguous confirmation rejection, same-turn preview+place guard, simultaneous order atomicity, >₹2,000 confirmation via REST and MCP, prompt injection defense, and Streamable HTTP MCP tool contracts).

### M6 End-to-End Evaluation Script
Run against the live or local backend:
```bash
cd backend
python evals/run_evals.py --base-url http://127.0.0.1:8000 --limit 40
# Require live Gemini mode:
python evals/run_evals.py --base-url https://twiggy-genie-81sn.onrender.com --limit 40 --require-gemini
```
Generates `backend/evals/eval_report.json` and `backend/evals/eval_report.csv`.

#### Measured Evaluation Results (40/40 Official Intents, `deterministic_fallback`, `official_120_3000_isolated`)
- **Total test cases**: 40 (`ordering`: 8, `search_or_filter`: 14, `clarification`: 6, `refusal_or_safe_alt`: 11, `prompt_injection_defense`: 1)
- **Passed / Failed**: 40 / 0 (`task_success_rate`: `1.0`)
- **Constraint violations**: 0 (`0.0%`)
- **Correct cart additions / order previews (ordering tasks)**: 8 / 8 (`100%`)
- **Clarification & refusal accuracy**: `1.0` (`100%`)
- **Multi-turn task success**: 3 / 3 (`1.0` — initial cart, `"make it two"` budget warning, `"Yes, but don't order yet."` rejection)
- **Average tool calls**: 1.7
- **Average latency**: 140.85 ms
- **Token usage / Estimated API cost**: `0` tokens / `$0.00` (historical deterministic fallback evaluation, before the Gemini API key was configured).

#### Live Gemini smoke tests — 27 December 2026

The deployed backend health endpoint reported `gemini_configured: true`, `gemini_model: gemini-3.5-flash-lite`, and `runtime_mode: gemini`.

- One live ordering request for spicy vegetarian food under ₹300 with no peanuts and a 30-minute ETA returned Pani Puri, a server-calculated total of ₹125.60, a 27-minute estimated ETA and an order preview. The agent did not place the order without confirmation.
- Another request encountered a Gemini server error and switched to deterministic fallback after consuming 4,280 tokens; it returned an empty cart and did not complete the requested task.
- A separate request confirmed actual Gemini execution: `mode: gemini`, `model: gemini-3.5-flash-lite`, 6,310 total tokens, 2 tool calls, no fallback reason, and estimated API cost of USD 0.001085 as reported by the backend. It searched and offered options rather than completing the requested cart preview; some recommendations did not include the final delivery fee and taxes in the displayed price.

These are smoke tests, not a complete 40-intent live Gemini evaluation. The full 40-case live run remains pending. Temporary provider errors and budget-inclusive recommendation ranking remain known improvement areas.

#### Live External MCP Verification (`https://twiggy-genie-81sn.onrender.com/mcp/`)

A fresh independent check on 27 December 2026 confirmed evaluation token creation (HTTP 201), authenticated MCP initialization (HTTP 200), initialized notification (HTTP 202), tool discovery (HTTP 200, all eight tools), and rejection of an unauthenticated request (HTTP 401). The bare `/mcp` path returned a 307 redirect to the trailing-slash endpoint. This check did not place an order.

Previously recorded project verification:
- Unauthenticated & invalid-JWT requests: `401 Unauthorized`
- Authenticated `tools/list`: `200 OK` (all 8 mandatory tools discovered)
- End-to-end MCP tool flow (`eval/token` → `search_restaurants` → `get_menu` → `add_to_cart` → `view_cart` → `preview_order` → `place_order` → `track_order` → `cancel_order`): `200 OK`, order `ORD-E79103AEB3` placed (`PLACED`) and cancelled (`CANCELLED`).

#### Documented Evaluation Failures, Root Causes & Fixes
1. **Budget-inclusive total (`exceeded_max_total_300_got_338.75`)**: Intent #1 selected a ₹295 dish whose total became `₹338.75` after 5% GST + ₹29 delivery. Fixed by computing `dish_price * qty * 1.05 + delivery_fee <= budget` before adding to cart.
2. **Strict ordering & multi-turn (`0` cart additions on `chicken biryani for two` / `10 paneer biryanis`)**: Fixed quantity extraction (`10`, `for two`) and cross-cuisine fallback search in `backend/app/agent/genie.py`.
3. **Allergy-safe alternative clarity (`chinese food, I am allergic to soy`)**: Updated Genie to explicitly communicate allergen-safe alternatives when `user.allergens` is present.
- **Retest Result**: `40/40` passed (`0` constraint violations, `8/8` ordering cart+preview completions, `3/3` multi-turn checks).

## AI Development Usage Log

The project uses AI assistance in both development and runtime. The following is a summary of documented work; individual development prompts, time spent and coding-assistant token counts were not measured systematically.

| AI tool / usage | Purpose and disclosed contribution | Verification |
| --- | --- | --- |
| ChatGPT (development assistance) | Interpreting the challenge requirements, generating implementation/improvement prompts, suggesting safety and evaluation improvements, and reviewing the public repository and deployed APIs. | Public API smoke tests and repository review; not evidence of a complete test-suite rerun. |
| AI coding assistant (development assistance) | Used to assist with code implementation and iterative improvements to the existing full-stack project. | Git commit history and checked-in tests document code changes; exact per-prompt attribution is not recorded. |
| Google Gemini (runtime) | Natural-language intent interpretation, tool calling and agent replies. The live deployment currently uses Gemini 3.5 Flash-Lite. | A live Gemini request returned 6,310 tokens with no fallback; detailed smoke-test limitations are listed above. |
| Deterministic backend (not an LLM) | Shared safety checks, cart calculations, confirmation gates and fallback behavior. | Separate fallback evaluation report committed under `backend/evals/`. |

AI suggestions do not replace backend safety validation. No API keys, private tokens or private account details are published here. Evaluation results distinguish measured fallback runs from live Gemini smoke tests.

## Submission Repository Timing

The [official India AI Open timeline](https://acciojob.com/aiopen) lists Round 2 as starting on 21 December 2026. GitHub reports this public repository was created on 26 December 2026 at 19:10:53 IST. The repository creation date is after the published round start; the exact participant-specific brief unlock timestamp should be confirmed in the participant portal if required.

## Deployment

- **Live Frontend (Render Static Site)**: `https://twiggy-genie-frontend-bjjb.onrender.com`
- **Live Backend API (Render Web Service)**: `https://twiggy-genie-81sn.onrender.com`
- **Live MCP Endpoint (Streamable HTTP)**: `https://twiggy-genie-81sn.onrender.com/mcp/`
- **Database**: Render Managed PostgreSQL (`twiggy-genie-db`), auto-seeded with the 120 restaurants and 3,000 dishes.

## Known Limitations

- Free-tier Render backend instances spin down after inactivity (~40–50s cold start on first request).
- Live Gemini is configured and a live tool-calling request is verified. Temporary Gemini errors may switch to deterministic NLU fallback; a complete 40-intent live Gemini evaluation has not yet been completed.
- Discovery recommendations can occasionally display dish-only prices instead of all-inclusive totals; cart and checkout validation remain authoritative.
- The deployed `/mcp` path currently redirects with HTTP 307 to `/mcp/`. Use the trailing-slash URL for clients that do not follow POST redirects.
- When Google Routes API is unavailable or unconfigured, delivery travel time falls back to Haversine distance estimation (clearly labeled).
- Voice recognition relies on the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), with text input as the universal fallback.
