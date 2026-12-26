"""Preference memory service (G2) for personalized recommendations."""

from typing import Any, Dict, List
from sqlalchemy.orm import Session

from app.guardrails import check_dish_allergens, is_dish_diet_compatible
from app.models import Dish, Order, Restaurant, User, UserPreference
from app.services.geo import is_restaurant_open_now


def record_order_preferences(db: Session, user: User, order: Order) -> None:
    """Update user's learned preferences after a successful order."""
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        pref = UserPreference(
            user_id=user.id,
            favorite_cuisines={},
            favorite_restaurants={},
            favorite_dishes={},
        )
        db.add(pref)
        db.flush()

    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    cuisines = dict(pref.favorite_cuisines or {})
    restaurants = dict(pref.favorite_restaurants or {})
    dishes = dict(pref.favorite_dishes or {})

    if rest:
        cuisines[rest.cuisine] = cuisines.get(rest.cuisine, 0) + 1
        restaurants[rest.id] = restaurants.get(rest.id, 0) + 1

    spice_levels = []
    for item in order.items:
        dishes[item.dish_id] = dishes.get(item.dish_id, 0) + item.quantity
        dish = db.query(Dish).filter(Dish.id == item.dish_id).first()
        if dish:
            spice_levels.append(dish.spice_level)

    pref.favorite_cuisines = cuisines
    pref.favorite_restaurants = restaurants
    pref.favorite_dishes = dishes
    if spice_levels:
        pref.preferred_spice_level = round(sum(spice_levels) / len(spice_levels))


def get_safe_recommendations(db: Session, user: User, limit: int = 5) -> Dict[str, Any]:
    """
    Return personalized dish/cuisine suggestions revalidated against current
    dietary restrictions, allergens, restaurant availability, and budget.
    """
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref or not pref.favorite_dishes:
        return {"has_history": False, "preferred_cuisines": [], "usual_dishes": []}

    sorted_dishes = sorted(
        (pref.favorite_dishes or {}).items(),
        key=lambda kv: -kv[1],
    )
    usual_dishes: List[Dict[str, Any]] = []
    for dish_id, count in sorted_dishes:
        dish = db.query(Dish).filter(Dish.id == dish_id).first()
        if not dish:
            continue
        rest = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
        if not rest or rest.city.lower() != (user.city or "").lower():
            continue
        is_open_now, _ = is_restaurant_open_now(rest.is_open, rest.open_hours)
        if not is_open_now:
            continue
        if not is_dish_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly):
            continue
        safe, _ = check_dish_allergens(dish.allergens, user.allergens)
        if not safe:
            continue
        if user.default_budget_paise and dish.price_paise > user.default_budget_paise:
            continue

        usual_dishes.append(
            {
                "dish_id": dish.id,
                "name": dish.name,
                "restaurant_id": rest.id,
                "restaurant_name": rest.name,
                "price_rupees": round(dish.price_paise / 100.0, 2),
                "times_ordered": count,
            }
        )
        if len(usual_dishes) >= limit:
            break

    top_cuisines = [
        k for k, _ in sorted((pref.favorite_cuisines or {}).items(), key=lambda kv: -kv[1])[:3]
    ]
    return {
        "has_history": True,
        "preferred_cuisines": top_cuisines,
        "preferred_spice_level": pref.preferred_spice_level,
        "usual_dishes": usual_dishes,
    }
