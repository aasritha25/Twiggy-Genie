"""Order preview, confirmation, placement, tracking, cancellation, and SSE stream."""

import asyncio
import json
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.auth import get_current_user, get_user_from_token
from app.database import get_db
from app.models import User
from app.schemas.commerce import (
    CancelOrderRequest,
    HighValueConfirmRequest,
    OrderPreviewRequest,
    PlaceOrderRequest,
)
from app.services.confirmation_service import create_order_preview, record_high_value_confirmation
from app.services.order_service import cancel_order, list_user_orders, place_order_atomic, track_order
from app.services.order_simulator import subscribe_order_events, unsubscribe_order_events

orders_router = APIRouter(prefix="/api/orders", tags=["Orders"])


@orders_router.post("/preview")
def preview_order(
    req: OrderPreviewRequest = OrderPreviewRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return create_order_preview(db, current_user, budget_rupees=req.budget_rupees)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@orders_router.post("/confirm-high-value")
def confirm_high_value_order(
    req: HighValueConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return record_high_value_confirmation(db, current_user, req.confirmation_id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@orders_router.post("", status_code=status.HTTP_201_CREATED)
def create_order(
    req: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return place_order_atomic(
            db,
            current_user,
            confirmation_id=req.confirmation_id,
            delivery_address=req.delivery_address,
            payment_method=req.payment_method,
            approve_budget_override=req.approve_budget_override,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@orders_router.get("")
def get_order_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orders = list_user_orders(db, current_user)
    return {"orders": orders, "count": len(orders)}


@orders_router.get("/{order_id}")
def get_order_status(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return track_order(db, current_user, order_id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@orders_router.post("/{order_id}/cancel")
def cancel_user_order(
    order_id: str,
    req: CancelOrderRequest = CancelOrderRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return cancel_order(db, current_user, order_id, reason=req.reason)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@orders_router.get("/{order_id}/events")
async def stream_order_events(
    order_id: str,
    request: Request,
    token: Optional[str] = Query(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    """Authenticated SSE stream for live order status updates."""
    raw_token = token
    if not raw_token and authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization[7:].strip()
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token.")

    user = get_user_from_token(raw_token, db)
    try:
        initial = track_order(db, user, order_id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    q = subscribe_order_events(order_id)

    async def event_generator():
        try:
            yield {"event": "order_update", "data": json.dumps(initial)}
            while True:
                if await request.is_disconnected():
                    break
                try:
                    data = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield {"event": "order_update", "data": data}
                except asyncio.TimeoutError:
                    yield {"event": "ping", "data": "{}"}
        finally:
            unsubscribe_order_events(order_id, q)

    return EventSourceResponse(event_generator())
