# Security Architecture & Threat Mitigations (Twiggy Genie)

## 1. Mandatory Server-Side Safety Guardrails
All safety rules are enforced in deterministic Python backend code (`backend/app/guardrails/` and `backend/app/services/`), shared identically across the REST API, the Genie AI Agent, and the `/mcp` Streamable HTTP Server:
- **Allergen Protection**: Normalizes user and dish allergens (e.g. `peanuts` → `peanut`, `cashew` → `tree_nut`, `prawns` → `shellfish`). Dishes with missing (`null`) allergen metadata are conservatively rejected for users with allergies. User allergens cannot be overridden by chat messages or LLM arguments.
- **Dietary Protection**: Enforces `veg`, `nonveg`, `jain`, and `eggetarian` compatibility using structured `veg_type` and `jain_friendly` columns.
- **Prompt Injection Defense**: Restaurant descriptions (including known injections in the dataset such as R007) are treated strictly as untrusted data. Business logic never reads `description` fields, and `sanitize_untrusted_text()` strips injection directives before surfacing text to the LLM.

## 2. Cryptographic Order Confirmation State Machine
- `preview_order` generates a random `conf_<token>` bound to `user_id`, `cart_id`, `cart_version`, exact `items_snapshot`, `total_paise`, and `expires_at` (300s TTL).
- Any cart mutation increments `cart.version` and invalidates all `PENDING` confirmations.
- `place_order` atomically transitions `status` from `PENDING` to `USED` and enforces a unique database constraint on `Order.confirmation_id` to prevent replay and race-condition duplicate orders.
- Orders exceeding ₹2,000 (`200000` paise) require an explicit secondary confirmation (`high_value_confirmed=True`) recorded in the database.

## 3. Authentication, Isolation & Transport Security
- Passwords hashed with `bcrypt`; sessions authenticated via signed HS256 JWTs.
- Every `/api/*` and `/mcp` endpoint verifies the Bearer token and scopes queries to `current_user.id` (returning `403` on cross-user access).
- Per-IP rate limiting middleware and restricted CORS origins configured via environment variables.
