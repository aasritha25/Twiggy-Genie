"""FastAPI application entrypoint mounting Commerce API, Genie Agent, and /mcp server."""

import asyncio
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.auth import auth_router, eval_router
from app.config import get_settings
from app.database import Base, SessionLocal, engine, ensure_schema_columns
from app.mcp_server.server import create_mcp_asgi_app, mcp_server
from app.models import Restaurant
from app.routers.agent import agent_router
from app.routers.cart import cart_router
from app.routers.location import addresses_router, location_router, profile_router
from app.routers.orders import orders_router
from app.routers.restaurants import restaurants_router
from app.seed import seed_database
from app.services.order_simulator import order_simulator_loop

settings = get_settings()

# Simple in-memory per-IP rate limiter
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    try:
        with SessionLocal() as db:
            if db.query(Restaurant).count() == 0:
                import os
                include_supp = os.getenv("SEED_SUPPLEMENTAL", "true").strip().lower() in ("1", "true", "yes")
                seed_database(db, include_supplemental=include_supp)
    except Exception:
        pass
    stop_event = asyncio.Event()
    sim_task = None
    if settings.order_simulator_enabled:
        sim_task = asyncio.create_task(order_simulator_loop(stop_event))

    async with mcp_server.session_manager.run():
        yield

    stop_event.set()
    if sim_task:
        sim_task.cancel()
        try:
            await sim_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Twiggy Genie API",
    description="AI-Powered Food Ordering Platform with Commerce API, Genie Agent, and Streamable HTTP MCP Server",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"https://.*\.(onrender\.com|vercel\.app)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next) -> Response:
    if request.url.path == "/health":
        return await call_next(request)
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window = _RATE_BUCKETS[client_ip]
    window[:] = [ts for ts in window if now - ts < 60.0]
    if len(window) >= settings.rate_limit_per_minute:
        return JSONResponse(
            status_code=429,
            content={"detail": "Rate limit exceeded. Please retry shortly."},
        )
    window.append(now)
    return await call_next(request)


@app.get("/health", tags=["Health"])
def health_check():
    gemini_ok = bool(settings.gemini_api_key.strip())
    return {
        "status": "ok",
        "service": "twiggy-genie",
        "gemini_configured": gemini_ok,
        "gemini_model": settings.gemini_model,
        "runtime_mode": "gemini" if gemini_ok else "deterministic_fallback",
    }


app.include_router(auth_router)
app.include_router(eval_router)
app.include_router(profile_router)
app.include_router(location_router)
app.include_router(addresses_router)
app.include_router(restaurants_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(agent_router)

# Mount the genuine Streamable HTTP MCP Server at /mcp
app.mount("/mcp", create_mcp_asgi_app())
