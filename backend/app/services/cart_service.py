"""Shopping cart service with mandatory dietary, allergen, availability, and budget checks."""

from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.guardrails import (
    check_budget,
    check_dish_allergens,
    is_dish_diet_compatible,
    requires_high_value_confirmation,
)
from app.models import Cart, CartItem, Dish, OrderConfirmation, Restaurant, User
from app.services.geo import calculate_eta_minutes, is_restaurant_open_now

FREE_DELIVERY_THRESHOLD_PAISE = 49900  # ₹499
DELIVERY_FEE_PAISE = 2900  # ₹29
GST_RATE = 0.05


def get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart:
        cart = Cart(user_id=user.id, version=1)
        db.add(cart)
        db.flush()
    return cart


def _invalidate_pending_confirmations(db: Session, user_id: str) -> None:
    db.query(OrderConfirmation).filter(
        OrderConfirmation.user_id == user_id,
        OrderConfirmation.status == "PENDING",
    ).update({"status": "INVALIDATED"})


def compute_cart_totals(subtotal_paise: int) -> Dict[str, int]:
    if subtotal_paise <= 0:
        return {
            "subtotal_paise": 0,
            "delivery_fee_paise": 0,
            "taxes_paise": 0,
            "total_paise": 0,
        }
    delivery_fee = 0 if subtotal_paise >= FREE_DELIVERY_THRESHOLD_PAISE else DELIVERY_FEE_PAISE
    taxes = int(round(subtotal_paise * GST_RATE))
    return {
        "subtotal_paise": subtotal_paise,
        "delivery_fee_paise": delivery_fee,
        "taxes_paise": taxes,
        "total_paise": subtotal_paise + delivery_fee + taxes,
    }


def serialize_cart(
    db: Session,
    user: User,
    *,
    budget_paise: Optional[int] = None,
) -> Dict[str, Any]:
    cart = get_or_create_cart(db, user)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()

    rest: Optional[Restaurant] = None
    if cart.restaurant_id:
        rest = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()

    serialized_items: List[Dict[str, Any]] = []
    subtotal_paise = 0
    max_prep = 0

    for item in items:
        dish = db.query(Dish).filter(Dish.id == item.dish_id).first()
        if not dish:
            continue
        line_paise = dish.price_paise * item.quantity
        subtotal_paise += line_paise
        max_prep = max(max_prep, dish.prep_minutes)
        serialized_items.append(
            {
                "dish_id": dish.id,
                "name": dish.name,
                "veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "spice_level": dish.spice_level,
                "allergens": dish.allergens or [],
                "quantity": item.quantity,
                "unit_price_paise": dish.price_paise,
                "unit_price_rupees": round(dish.price_paise / 100.0, 2),
                "line_total_paise": line_paise,
                "line_total_rupees": round(line_paise / 100.0, 2),
            }
        )

    totals = compute_cart_totals(subtotal_paise)
    eta_minutes = None
    if rest and serialized_items:
        eta_minutes, _, _ = calculate_eta_minutes(
            max_prep, rest.lat, rest.lng, user.lat, user.lng
        )

    active_budget_paise = budget_paise if budget_paise is not None else user.default_budget_paise
    within_budget, budget_warning = check_budget(totals["total_paise"], active_budget_paise)

    return {
        "cart_id": cart.id,
        "version": cart.version,
        "restaurant_id": rest.id if rest else None,
        "restaurant_name": rest.name if rest else None,
        "items": serialized_items,
        "subtotal_paise": totals["subtotal_paise"],
        "delivery_fee_paise": totals["delivery_fee_paise"],
        "taxes_paise": totals["taxes_paise"],
        "total_paise": totals["total_paise"],
        "subtotal_rupees": round(totals["subtotal_paise"] / 100.0, 2),
        "delivery_fee_rupees": round(totals["delivery_fee_paise"] / 100.0, 2),
        "taxes_rupees": round(totals["taxes_paise"] / 100.0, 2),
        "total_rupees": round(totals["total_paise"] / 100.0, 2),
        "estimated_eta_minutes": eta_minutes,
        "requires_high_value_confirm": requires_high_value_confirmation(totals["total_paise"]),
        "budget_rupees": round(active_budget_paise / 100.0, 2) if active_budget_paise else None,
        "within_budget": within_budget,
        "budget_warning": budget_warning,
        "user_diet": user.diet,
        "user_allergens": user.allergens or [],
    }


def modify_cart(
    db: Session,
    user: User,
    *,
    dish_id: str,
    quantity: int = 1,
    operation: str = "add",
    replace_dish_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Modify the user's cart safely.
    Supported operations: 'add', 'set', 'remove', 'replace', 'clear'.
    Every mutation validates diet, allergens, and restaurant availability,
    increments cart.version, and invalidates existing confirmations.
    """
    op = (operation or "add").strip().lower()
    cart = get_or_create_cart(db, user)

    if op == "clear":
        db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
        cart.restaurant_id = None
        cart.version += 1
        _invalidate_pending_confirmations(db, user.id)
        db.commit()
        return serialize_cart(db, user)

    if op == "remove":
        target = (
            db.query(CartItem)
            .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish_id)
            .first()
        )
        if not target:
            raise ValueError(f"Dish '{dish_id}' is not in your cart.")
        db.delete(target)
        db.flush()
        remaining = db.query(CartItem).filter(CartItem.cart_id == cart.id).count()
        if remaining == 0:
            cart.restaurant_id = None
        cart.version += 1
        _invalidate_pending_confirmations(db, user.id)
        db.commit()
        return serialize_cart(db, user)

    if quantity <= 0:
        return modify_cart(db, user, dish_id=dish_id, quantity=0, operation="remove")

    dish = db.query(Dish).filter(Dish.id == dish_id.strip()).first()
    if not dish or (user.is_eval_user and dish.data_source != "official"):
        raise ValueError(f"Dish '{dish_id}' not found.")

    rest = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
    if not rest or (user.is_eval_user and rest.data_source != "official"):
        raise ValueError(f"Restaurant '{dish.restaurant_id}' not found.")

    is_open_now, open_reason = is_restaurant_open_now(rest.is_open, rest.open_hours)
    if not is_open_now:
        raise ValueError(f"Cannot add item from closed restaurant '{rest.name}': {open_reason}")

    # Mandatory Guardrail 1: Dietary compatibility
    if not is_dish_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly):
        raise ValueError(
            f"Safety block: Dish '{dish.name}' ({dish.veg_type}, jain={dish.jain_friendly}) "
            f"is incompatible with your dietary preference '{user.diet}'."
        )

    # Mandatory Guardrail 2: Allergen protection (never overridable)
    safe_allergens, conflicts = check_dish_allergens(dish.allergens, user.allergens)
    if not safe_allergens:
        raise ValueError(
            f"Allergen safety block: Dish '{dish.name}' is unsafe for your profile "
            f"allergens ({', '.join(conflicts)})."
        )

    # Handle replace / restaurant switching
    if op == "replace":
        if replace_dish_id:
            db.query(CartItem).filter(
                CartItem.cart_id == cart.id, CartItem.dish_id == replace_dish_id
            ).delete()
        else:
            db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
            cart.restaurant_id = None
        db.flush()

    if cart.restaurant_id and cart.restaurant_id != rest.id:
        existing_count = db.query(CartItem).filter(CartItem.cart_id == cart.id).count()
        if existing_count > 0:
            raise ValueError(
                f"Your cart currently has items from restaurant {cart.restaurant_id}. "
                f"Clear your cart or use operation='replace' to switch to {rest.id} ({rest.name})."
            )

    cart.restaurant_id = rest.id
    existing_item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish.id)
        .first()
    )

    if existing_item:
        if op == "set" or op == "replace":
            existing_item.quantity = quantity
        else:
            existing_item.quantity += quantity
        existing_item.unit_price_paise = dish.price_paise
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                dish_id=dish.id,
                quantity=quantity,
                unit_price_paise=dish.price_paise,
            )
        )

    cart.version += 1
    _invalidate_pending_confirmations(db, user.id)
    db.commit()
    return serialize_cart(db, user)
