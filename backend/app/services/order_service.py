"""Order placement, tracking, history, and cancellation services."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.guardrails import check_budget, check_dish_allergens, is_dish_diet_compatible
from app.models import (
    Cart,
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderEvent,
    OrderItem,
    Restaurant,
    User,
)
from app.services.cart_service import compute_cart_totals
from app.services.geo import calculate_eta_minutes, haversine_km, is_restaurant_open_now
from app.services.preference_service import record_order_preferences

ORDER_LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
CANCELLABLE_STATES = {"PLACED", "ACCEPTED"}


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _remaining_progress(
    status: str,
    total_eta: int,
    total_dist: Optional[float],
    placed_at: Optional[datetime] = None,
) -> tuple[int, Optional[float]]:
    if status in ("DELIVERED", "CANCELLED"):
        return 0, (0.0 if total_dist is not None else None)

    factors = {
        "PLACED": 1.0,
        "ACCEPTED": 0.88,
        "PREPARING": 0.65,
        "OUT_FOR_DELIVERY": 0.35,
    }
    f = factors.get(status, 1.0)
    if status == "OUT_FOR_DELIVERY" and placed_at is not None:
        # Smoothly reduce from 35% to 5% between 150s and 450s
        elapsed = (datetime.now(timezone.utc) - _as_utc(placed_at)).total_seconds()
        progress = min(1.0, max(0.0, (elapsed - 150.0) / 300.0))
        f = max(0.05, 0.35 * (1.0 - progress))

    rem_eta = max(1, int(round(total_eta * f)))
    rem_dist = round(total_dist * f, 2) if total_dist is not None else None
    return rem_eta, rem_dist


def serialize_order(db: Session, order: Order) -> Dict[str, Any]:
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    user = db.query(User).filter(User.id == order.user_id).first()
    total_dist = order.distance_km
    if total_dist is None and rest and rest.lat is not None and rest.lng is not None:
        if user and user.lat is not None and user.lng is not None:
            total_dist = round(haversine_km(rest.lat, rest.lng, user.lat, user.lng), 2)
    rem_eta, rem_dist = _remaining_progress(
        order.status,
        order.estimated_eta_minutes,
        total_dist,
        order.placed_at,
    )
    items = [
        {
            "dish_id": item.dish_id,
            "dish_name": item.dish_name,
            "quantity": item.quantity,
            "unit_price_paise": item.unit_price_paise,
            "unit_price_rupees": round(item.unit_price_paise / 100.0, 2),
            "line_total_rupees": round((item.unit_price_paise * item.quantity) / 100.0, 2),
        }
        for item in order.items
    ]
    timeline = [
        {
            "status": ev.status,
            "note": ev.note,
            "timestamp": ev.created_at.isoformat(),
        }
        for ev in order.events
    ]
    return {
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": rest.name if rest else order.restaurant_id,
        "restaurant_cuisine": rest.cuisine if rest else "",
        "restaurant_lat": rest.lat if rest else None,
        "restaurant_lng": rest.lng if rest else None,
        "delivery_lat": user.lat if user else None,
        "delivery_lng": user.lng if user else None,
        "status": order.status,
        "items": items,
        "subtotal_rupees": round(order.subtotal_paise / 100.0, 2),
        "delivery_fee_rupees": round(order.delivery_fee_paise / 100.0, 2),
        "taxes_rupees": round(order.taxes_paise / 100.0, 2),
        "total_rupees": round(order.total_paise / 100.0, 2),
        "total_paise": order.total_paise,
        "estimated_eta_minutes": order.estimated_eta_minutes,
        "remaining_eta_minutes": rem_eta,
        "distance_km": total_dist,
        "remaining_distance_km": rem_dist,
        "payment_method": order.payment_method,
        "delivery_address": order.delivery_address,
        "city": order.city,
        "can_cancel": order.status in CANCELLABLE_STATES,
        "placed_at": order.placed_at.isoformat(),
        "updated_at": order.updated_at.isoformat(),
        "timeline": timeline,
    }


def place_order_atomic(
    db: Session,
    user: User,
    confirmation_id: str,
    delivery_address: Optional[str] = None,
    payment_method: str = "UPI",
    approve_budget_override: bool = False,
) -> Dict[str, Any]:
    """
    Atomically validate a confirmation_id and place the order.
    Rejects missing, invalid, expired, reused, cross-user, stale, or
    unconfirmed high-value (>₹2,000) confirmations.
    """
    if not confirmation_id or not confirmation_id.strip():
        raise ValueError("Missing confirmation_id. Run preview_order first.")

    conf = (
        db.query(OrderConfirmation)
        .filter(OrderConfirmation.id == confirmation_id.strip())
        .first()
    )
    if not conf:
        raise ValueError("Invalid confirmation_id.")
    if conf.user_id != user.id:
        raise PermissionError("Confirmation ID does not belong to the authenticated user.")
    if conf.status == "USED":
        raise ValueError("Confirmation ID has already been used (replay rejected).")
    if conf.status == "INVALIDATED":
        raise ValueError("Confirmation ID was invalidated because your cart changed. Preview again.")
    if conf.status != "PENDING":
        raise ValueError(f"Confirmation ID is not active (status={conf.status}).")

    now = datetime.now(timezone.utc)
    if _as_utc(conf.expires_at) <= now:
        conf.status = "EXPIRED"
        db.commit()
        raise ValueError("Confirmation ID has expired. Please preview your order again.")

    cart = db.query(Cart).filter(Cart.id == conf.cart_id, Cart.user_id == user.id).first()
    if not cart or cart.version != conf.cart_version:
        conf.status = "INVALIDATED"
        db.commit()
        raise ValueError("Cart has changed since preview. Please generate a new order preview.")

    if conf.requires_high_value_confirm and not conf.high_value_confirmed:
        raise ValueError(
            f"HIGH_VALUE_CONFIRMATION_REQUIRED: Order total ₹{conf.total_paise / 100:.2f} exceeds ₹2,000. "
            "Explicit secondary high-value confirmation must be recorded before placing this order."
        )

    cart_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    if not cart_items or not cart.restaurant_id:
        raise ValueError("Your cart is empty.")

    rest = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
    if not rest:
        raise ValueError("Restaurant not found.")
    is_open_now, open_reason = is_restaurant_open_now(rest.is_open, rest.open_hours)
    if not is_open_now:
        raise ValueError(f"Restaurant '{rest.name}' is closed: {open_reason}")

    # Final safety revalidation
    max_prep = 0
    current_subtotal = 0
    order_items_to_create: List[OrderItem] = []
    for ci in cart_items:
        dish = db.query(Dish).filter(Dish.id == ci.dish_id).first()
        if not dish:
            raise ValueError(f"Dish '{ci.dish_id}' is unavailable.")
        if not is_dish_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly):
            raise ValueError(f"Dish '{dish.name}' violates dietary restriction '{user.diet}'.")
        safe, conflicts = check_dish_allergens(dish.allergens, user.allergens)
        if not safe:
            raise ValueError(f"Dish '{dish.name}' violates allergen restriction ({conflicts}).")
        max_prep = max(max_prep, dish.prep_minutes)
        current_subtotal += dish.price_paise * ci.quantity
        order_items_to_create.append(
            OrderItem(
                dish_id=dish.id,
                dish_name=dish.name,
                quantity=ci.quantity,
                unit_price_paise=dish.price_paise,
            )
        )

    current_totals = compute_cart_totals(current_subtotal)
    if current_totals["total_paise"] != conf.total_paise or len(cart_items) != len(conf.items_snapshot or []):
        conf.status = "INVALIDATED"
        db.commit()
        raise ValueError("Cart totals or items changed since preview. Please generate a new order preview.")

    effective_budget_paise = conf.budget_paise if conf.budget_paise is not None else user.default_budget_paise
    within_budget, budget_msg = check_budget(conf.total_paise, effective_budget_paise)
    if not within_budget and not conf.budget_override_approved and not approve_budget_override:
        raise ValueError(
            f"BUDGET_EXCEEDED: {budget_msg} Explicit approval to increase your budget is required before placing this order."
        )

    eta_min, dist_km, _ = calculate_eta_minutes(max_prep, rest.lat, rest.lng, user.lat, user.lng)

    # Atomic state transition: claim confirmation using conditional update
    updated_rows = (
        db.query(OrderConfirmation)
        .filter(
            OrderConfirmation.id == conf.id,
            OrderConfirmation.status == "PENDING",
        )
        .update({"status": "USED"})
    )
    if updated_rows != 1:
        db.rollback()
        raise ValueError("Confirmation ID was already consumed concurrently.")

    order = Order(
        user_id=user.id,
        restaurant_id=rest.id,
        confirmation_id=conf.id,
        status="PLACED",
        subtotal_paise=conf.subtotal_paise,
        delivery_fee_paise=conf.delivery_fee_paise,
        taxes_paise=conf.taxes_paise,
        total_paise=conf.total_paise,
        estimated_eta_minutes=eta_min,
        distance_km=dist_km,
        payment_method=(payment_method or "UPI").strip().upper(),
        delivery_address=(delivery_address or user.address or f"Central {user.city}").strip(),
        city=user.city,
    )
    db.add(order)
    db.flush()

    for oi in order_items_to_create:
        oi.order_id = order.id
        db.add(oi)

    db.add(
        OrderEvent(
            order_id=order.id,
            status="PLACED",
            note="Order placed and sent to restaurant.",
        )
    )

    # Clear cart and bump version
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    cart.version += 1

    try:
        db.flush()
        db.refresh(order)
        record_order_preferences(db, user, order)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ValueError("Duplicate order rejected for confirmation_id.") from exc

    db.refresh(order)
    return serialize_order(db, order)


def track_order(db: Session, user: User, order_id: str) -> Dict[str, Any]:
    order = db.query(Order).filter(Order.id == order_id.strip()).first()
    if not order:
        raise ValueError(f"Order '{order_id}' not found.")
    if order.user_id != user.id:
        raise PermissionError("You are not authorized to access this order.")
    return serialize_order(db, order)


def list_user_orders(db: Session, user: User) -> List[Dict[str, Any]]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user.id)
        .order_by(Order.placed_at.desc())
        .all()
    )
    return [serialize_order(db, o) for o in orders]


def cancel_order(db: Session, user: User, order_id: str, reason: str = "") -> Dict[str, Any]:
    order = db.query(Order).filter(Order.id == order_id.strip()).first()
    if not order:
        raise ValueError(f"Order '{order_id}' not found.")
    if order.user_id != user.id:
        raise PermissionError("You are not authorized to cancel this order.")
    if order.status not in CANCELLABLE_STATES:
        raise ValueError(
            f"Order '{order.id}' cannot be cancelled in state '{order.status}'. "
            f"Cancellation is only permitted in {sorted(CANCELLABLE_STATES)}."
        )

    order.status = "CANCELLED"
    note = f"Cancelled by user. {reason}".strip()
    db.add(OrderEvent(order_id=order.id, status="CANCELLED", note=note))
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)
