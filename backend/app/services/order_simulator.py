"""Configurable order-status simulator and SSE event broadcaster."""

import asyncio
import json
from datetime import datetime, timezone
from typing import Dict, Set
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import Order, OrderEvent
from app.services.order_service import ORDER_LIFECYCLE, serialize_order

# Elapsed seconds from placed_at for each lifecycle transition:
# 0-30s: PLACED | 30-60s: ACCEPTED | 60-150s: PREPARING | 150-450s: OUT_FOR_DELIVERY | 450s+: DELIVERED
STAGE_THRESHOLDS_SECONDS = {
    "ACCEPTED": 30,
    "PREPARING": 60,
    "OUT_FOR_DELIVERY": 150,
    "DELIVERED": 450,
}

# In-memory SSE subscriber queues keyed by order_id
_ORDER_SUBSCRIBERS: Dict[str, Set[asyncio.Queue]] = {}

STEP_NOTES = {
    "ACCEPTED": "Restaurant accepted your order.",
    "PREPARING": "Chef is preparing your food.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order.",
    "DELIVERED": "Order delivered. Enjoy your meal!",
}


def subscribe_order_events(order_id: str) -> asyncio.Queue:
    q: asyncio.Queue = asyncio.Queue()
    _ORDER_SUBSCRIBERS.setdefault(order_id, set()).add(q)
    return q


def unsubscribe_order_events(order_id: str, q: asyncio.Queue) -> None:
    subs = _ORDER_SUBSCRIBERS.get(order_id)
    if subs and q in subs:
        subs.remove(q)
        if not subs:
            _ORDER_SUBSCRIBERS.pop(order_id, None)


async def publish_order_update(order_id: str, payload: dict) -> None:
    subs = list(_ORDER_SUBSCRIBERS.get(order_id, set()))
    data = json.dumps(payload)
    for q in subs:
        await q.put(data)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def advance_active_orders_once(db: Session) -> list[tuple[str, dict]]:
    """Advance active orders whose elapsed time has reached the next lifecycle threshold."""
    active_states = ORDER_LIFECYCLE[:-1]
    orders = db.query(Order).filter(Order.status.in_(active_states)).all()
    updates: list[tuple[str, dict]] = []
    now = datetime.now(timezone.utc)

    for order in orders:
        idx = ORDER_LIFECYCLE.index(order.status)
        next_status = ORDER_LIFECYCLE[idx + 1]
        required_elapsed = STAGE_THRESHOLDS_SECONDS.get(next_status, 30)
        elapsed = (now - _as_utc(order.placed_at)).total_seconds()
        if elapsed < required_elapsed:
            continue

        order.status = next_status
        db.add(
            OrderEvent(
                order_id=order.id,
                status=next_status,
                note=STEP_NOTES.get(next_status, f"Status updated to {next_status}"),
            )
        )
        db.flush()
        db.refresh(order)
        updates.append((order.id, serialize_order(db, order)))

    if updates:
        db.commit()
    return updates


async def order_simulator_loop(stop_event: asyncio.Event) -> None:
    """Background task checking active orders every 5s and advancing stages on schedule."""
    interval = 5
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
            break
        except asyncio.TimeoutError:
            pass

        with SessionLocal() as db:
            updates = advance_active_orders_once(db)
        for order_id, payload in updates:
            await publish_order_update(order_id, payload)
