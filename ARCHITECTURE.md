# Twiggy Genie Architecture

## System Overview

Twiggy Genie is composed of three independently identifiable components backed by a single PostgreSQL/SQLAlchemy database and shared deterministic business logic & safety guardrails:

1. **Twiggy Commerce API (`backend/app/routers/`, `backend/app/auth/`)**:
   - FastAPI REST API for authentication, user profiles, evaluation tokens (`POST /api/eval/token`), restaurant discovery, cart management, order placement, order history, and SSE live order tracking.
2. **Twiggy MCP Server (`backend/app/mcp_server/server.py`)**:
   - Genuine remote MCP server built with the official Python `mcp` SDK using **Streamable HTTP** transport mounted at `/mcp`.
   - Protected by the same JWT Bearer authentication middleware.
   - Exposes all 8 mandatory tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) calling the exact same `services/` and `guardrails/` modules.
3. **Genie AI Web Application (`frontend/` + `backend/app/agent/genie.py`)**:
   - React + Vite + Tailwind CSS SPA with a persistent **right-side Genie AI chatbot panel**, orange/white/charcoal theme, Web Speech API voice support, streaming SSE responses, and expandable tool traces.
   - The Genie agent uses Gemini tool calling wired to the MCP tool contracts and a deterministic confirmation state machine.

```mermaid
flowchart LR
    UI["React Frontend (Right-Side Genie Chat + Commerce UI)"]
    EXT["External MCP Clients (MCP Inspector / Cursor)"]
    API["Twiggy Commerce REST API (/api/*)"]
    MCP["Twiggy MCP Server (/mcp Streamable HTTP)"]
    AGENT["Genie AI Agent (Gemini + State Machine)"]
    SVC["Shared Services & Mandatory Guardrails"]
    DB[("PostgreSQL / SQLite DB")]

    UI -->|REST + JWT| API
    UI -->|SSE Chat| AGENT
    AGENT -->|Calls MCP Tools| SVC
    EXT -->|Bearer JWT| MCP
    API --> SVC
    MCP --> SVC
    SVC --> DB
```

## Database Schema

- `users`: Authenticated users & isolated evaluation users (`diet`, `allergens`, `city`, `address`, `lat`, `lng`, `default_budget_paise`).
- `user_preferences`: Learned user preferences (favorite cuisines, restaurants, dishes, spice level) for G2.
- `restaurants`: 120 seeded restaurants (`R001`–`R120`) with coordinates, IST `open_hours`, `is_open`, rating, price band.
- `dishes`: 3,000 seeded dishes (`D0001`–`D3000`) with `veg_type`, `jain_friendly`, `spice_level`, `allergens` JSON, `price_paise` (integer paise), `prep_minutes`.
- `carts` & `cart_items`: One cart per user with monotonic `version` counter. Any cart mutation increments `version`, invalidating prior confirmations.
- `order_confirmations`: Cryptographically random confirmation tokens bound to `user_id`, `cart_id`, `cart_version`, `items_snapshot`, `total_paise`, `expires_at`, and `high_value_confirmed` flag (required when `total_paise > 200000`).
- `orders`, `order_items`, `order_events`: Persistent order lifecycle (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED` or `CANCELLED`) with `confirmation_id` unique constraint preventing replay.
- `chat_sessions` & `chat_messages`: Multi-turn conversation persistence per user.


## Design Decisions and Trade-offs

| Decision | Benefit | Trade-off / limitation |
| --- | --- | --- |
| Gemini with deterministic NLU fallback | Gemini interprets flexible natural-language requests and calls tools; fallback keeps the platform available during provider errors. | Live Gemini can experience quota or transient server errors; fallback has narrower language and intent coverage. Mode and token usage are reported separately. A full live evaluation is still pending. |
| Shared service layer and server-side guardrails | REST, external MCP and Genie share authorization, diet/allergen checks, price calculations and confirmation logic rather than trusting a model prompt. | More validation and state management are required; every entry point must use the shared service layer. |
| PostgreSQL in production and SQLite locally | PostgreSQL supports persistent shared data and transaction-based consistency; SQLite simplifies local tests and onboarding. | SQLite has different concurrency behavior from PostgreSQL; passing local tests does not by itself prove production concurrency behavior. |
| Estimated delivery ETA and simulated order events | Dish preparation time plus distance-based travel yields useful estimates; the simulator demonstrates the full order lifecycle without real dispatch infrastructure. | Haversine travel estimates are approximate; simulated tracking is not actual GPS tracking or a real courier feed. |
| Short-lived, cart-bound confirmation IDs | Prevents accidental placement, stale-cart checkout, cross-user reuse and replay. | Additional preview/confirmation steps introduce intentional friction, especially for high-value orders. |
| Render-hosted frontend and backend | Separately deployable services simplify demonstrations and allow a public MCP endpoint. | Free-tier backend cold starts may delay the first request; live latency depends on hosting and provider availability. |

Operational note: the deployed Streamable HTTP endpoint supports authenticated requests at `/mcp/`; the bare `/mcp` path currently redirects to it. Use a client that follows HTTP 307 redirects or the trailing-slash URL. The official dataset is isolated for evaluation users. The latest full committed report is fallback-mode testing; successful live Gemini smoke tests are documented in README.md, not represented as full live-mode evaluation results.
