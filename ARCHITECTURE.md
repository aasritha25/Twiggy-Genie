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
