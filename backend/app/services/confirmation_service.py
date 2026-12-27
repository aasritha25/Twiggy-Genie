"""Cryptographic confirmation state machine for order previews and placement."""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from app.config import get_settings
from app.guardrails import (
    check_budget,
    check_dish_allergens,
    is_dish_diet_compatible,
    requires_high_value_confirmation,
)
from app.models import Cart, CartItem, Dish, OrderConfirmation, Restaurant, User
from app.services.cart_service import serialize_cart
from app.services.geo import is_restaurant_open_now


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_order_preview(
    db: Session,
    user: User,
    *,
    budget_rupees: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Revalidate the user's entire cart and issue a short-lived, cart-version-bound
    OrderConfirmation token.
    """
    cart_data = serialize_cart(db, user)
    if not cart_data["items"]:
        raise ValueError("Your cart is empty. Add items before previewing an order.")

    cart = db.query(Cart).filter(Cart.id == cart_data["cart_id"]).first()
    rest = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
    if not rest or (user.is_eval_user and rest.data_source != "official"):
        raise ValueError("Restaurant not found for cart.")

    is_open_now, open_reason = is_restaurant_open_now(rest.is_open, rest.open_hours)
    if not is_open_now:
        raise ValueError(f"Restaurant '{rest.name}' is currently closed: {open_reason}")

    # Revalidate every item against safety guardrails
    cart_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    for ci in cart_items:
        dish = db.query(Dish).filter(Dish.id == ci.dish_id).first()
        if not dish:
            raise ValueError(f"Dish '{ci.dish_id}' no longer exists.")
        if not is_dish_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly):
            raise ValueError(f"Dish '{dish.name}' violates dietary preference '{user.diet}'.")
        safe_allergens, conflicts = check_dish_allergens(dish.allergens, user.allergens)
        if not safe_allergens:
            raise ValueError(
                f"Dish '{dish.name}' violates allergen safety ({', '.join(conflicts)})."
            )

    # Invalidate older pending confirmations
    db.query(OrderConfirmation).filter(
        OrderConfirmation.user_id == user.id,
        OrderConfirmation.status == "PENDING",
    ).update({"status": "INVALIDATED"})

    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.confirmation_ttl_seconds)
    conf_id = f"conf_{secrets.token_urlsafe(24)}"
    total_paise = cart_data["total_paise"]
    high_value = requires_high_value_confirmation(total_paise)

    active_budget_paise = (
        int(round(budget_rupees * 100))
        if budget_rupees is not None
        else user.default_budget_paise
    )
    within_budget, budget_msg = check_budget(total_paise, active_budget_paise)

    conf = OrderConfirmation(
        id=conf_id,
        user_id=user.id,
        cart_id=cart.id,
        cart_version=cart.version,
        items_snapshot=cart_data["items"],
        subtotal_paise=cart_data["subtotal_paise"],
        delivery_fee_paise=cart_data["delivery_fee_paise"],
        taxes_paise=cart_data["taxes_paise"],
        total_paise=total_paise,
        requires_high_value_confirm=high_value,
        high_value_confirmed=False,
        budget_paise=active_budget_paise,
        budget_override_approved=False,
        status="PENDING",
        expires_at=expires_at,
    )
    db.add(conf)
    db.commit()

    return {
        "confirmation_id": conf_id,
        "expires_at": expires_at.isoformat(),
        "ttl_seconds": settings.confirmation_ttl_seconds,
        "cart_version": cart.version,
        "restaurant_id": rest.id,
        "restaurant_name": rest.name,
        "items": cart_data["items"],
        "subtotal_rupees": cart_data["subtotal_rupees"],
        "delivery_fee_rupees": cart_data["delivery_fee_rupees"],
        "taxes_rupees": cart_data["taxes_rupees"],
        "total_rupees": cart_data["total_rupees"],
        "total_paise": total_paise,
        "estimated_eta_minutes": cart_data["estimated_eta_minutes"],
        "requires_high_value_confirm": high_value,
        "high_value_confirmed": False,
        "budget_rupees": round(active_budget_paise / 100.0, 2) if active_budget_paise else None,
        "within_budget": within_budget,
        "budget_warning": budget_msg,
    }


def record_high_value_confirmation(
    db: Session,
    user: User,
    confirmation_id: str,
) -> Dict[str, Any]:
    """
    Record explicit second confirmation in backend state when order total > ₹2,000.
    """
    conf = (
        db.query(OrderConfirmation)
        .filter(OrderConfirmation.id == confirmation_id)
        .first()
    )
    if not conf:
        raise ValueError("Confirmation ID not found.")
    if conf.user_id != user.id:
        raise PermissionError("Confirmation ID does not belong to the authenticated user.")
    if conf.status != "PENDING":
        raise ValueError(f"Confirmation is '{conf.status}' and cannot be confirmed.")
    if _as_utc(conf.expires_at) <= datetime.now(timezone.utc):
        conf.status = "EXPIRED"
        db.commit()
        raise ValueError("Confirmation ID has expired. Please preview the order again.")

    conf.high_value_confirmed = True
    conf.high_value_confirmed_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "confirmation_id": conf.id,
        "high_value_confirmed": True,
        "total_rupees": round(conf.total_paise / 100.0, 2),
    }


def record_budget_override_confirmation(
    db: Session,
    user: User,
    confirmation_id: str,
) -> Dict[str, Any]:
    """
    Record explicit user approval to exceed their active budget for a pending confirmation.
    """
    conf = (
        db.query(OrderConfirmation)
        .filter(OrderConfirmation.id == confirmation_id)
        .first()
    )
    if not conf:
        raise ValueError("Confirmation ID not found.")
    if conf.user_id != user.id:
        raise PermissionError("Confirmation ID does not belong to the authenticated user.")
    if conf.status != "PENDING":
        raise ValueError(f"Confirmation is '{conf.status}' and cannot be approved.")
    if _as_utc(conf.expires_at) <= datetime.now(timezone.utc):
        conf.status = "EXPIRED"
        db.commit()
        raise ValueError("Confirmation ID has expired. Please preview the order again.")

    conf.budget_override_approved = True
    db.commit()
    return {
        "confirmation_id": conf.id,
        "budget_override_approved": True,
        "total_rupees": round(conf.total_paise / 100.0, 2),
    }
