"""Restaurant discovery, filtering, and menu services."""

from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.guardrails import (
    check_dish_allergens,
    is_dish_diet_compatible,
    normalize_allergen_list,
    sanitize_untrusted_text,
)
from app.models import Dish, Restaurant, User
from app.schemas.auth import is_supported_city, try_normalize_city
from app.services.geo import calculate_eta_minutes, is_restaurant_open_now
from app.services.maps_service import get_restaurant_travel_estimate


def _effective_allergens(user: User, extra_allergens: Optional[List[str]]) -> List[str]:
    """Combine user's stored allergens with any extra request-level allergens (never remove)."""
    combined = list(user.allergens or [])
    if extra_allergens:
        combined.extend(extra_allergens)
    return normalize_allergen_list(combined)


def _effective_diet(user: User, requested_diet: Optional[str]) -> str:
    """
    Enforce user's stored dietary restriction.
    Only allow narrowing (e.g., veg -> jain), never relaxing (e.g., veg -> nonveg).
    """
    stored = (user.diet or "veg").lower()
    if not requested_diet:
        return stored
    req = requested_diet.lower()
    if stored == "jain":
        return "jain"
    if stored == "veg":
        return "jain" if req == "jain" else "veg"
    if stored == "eggetarian":
        return req if req in ("veg", "jain", "eggetarian") else "eggetarian"
    if stored == "nonveg" and req == "nonveg_only":
        return "nonveg_only"
    return req if req in ("veg", "jain", "eggetarian", "nonveg") else stored


def search_restaurants_and_dishes(
    db: Session,
    user: User,
    *,
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    diet: Optional[str] = None,
    jain_only: bool = False,
    allergens: Optional[List[str]] = None,
    spice_level_min: Optional[int] = None,
    spice_level_max: Optional[int] = None,
    max_price_rupees: Optional[float] = None,
    min_rating: Optional[float] = None,
    max_eta_minutes: Optional[int] = None,
    max_distance_km: Optional[float] = None,
    sort_by: str = "distance",
    open_only: bool = True,
    all_cities: bool = False,
    official_only: Optional[bool] = None,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    """
    Search restaurants and matching safe dishes using server-enforced user guardrails
    and confirmed delivery location.
    """
    enforce_official = bool(user.is_eval_user) if official_only is None else official_only
    if all_cities:
        r_query = db.query(Restaurant)
    else:
        raw_city = (city or user.city or "Bengaluru").strip()
        canonical_city = try_normalize_city(raw_city)
        if canonical_city is None:
            return []
        target_city = canonical_city
        r_query = db.query(Restaurant).filter(Restaurant.city.ilike(target_city))
    if enforce_official:
        r_query = r_query.filter(Restaurant.data_source == "official")

    eff_diet = "jain" if jain_only else _effective_diet(user, diet)
    eff_allergens = _effective_allergens(user, allergens)
    max_price_paise = int(round(max_price_rupees * 100)) if max_price_rupees is not None else None
    if cuisine:
        r_query = r_query.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if min_rating is not None:
        r_query = r_query.filter(Restaurant.rating >= min_rating)

    restaurants = r_query.all()
    if not restaurants:
        return []

    rest_map = {r.id: r for r in restaurants}
    # Compute restaurant-level travel estimate once per restaurant (cached; never per dish)
    travel_by_rest = {}
    for r in restaurants:
        est = get_restaurant_travel_estimate(
            r.lat, r.lng, user.lat, user.lng, use_routes_api=False
        )
        if max_distance_km is not None and est.distance_km is not None and est.distance_km > max_distance_km:
            continue
        travel_by_rest[r.id] = est

    # Refine top nearby candidates with Google Routes API if configured
    if user.lat is not None and user.lng is not None and travel_by_rest:
        sorted_ids = sorted(
            travel_by_rest.keys(),
            key=lambda rid: (
                travel_by_rest[rid].distance_km
                if travel_by_rest[rid].distance_km is not None
                else 9999.0
            ),
        )
        for rid in sorted_ids[:15]:
            r = rest_map[rid]
            travel_by_rest[rid] = get_restaurant_travel_estimate(
                r.lat, r.lng, user.lat, user.lng, use_routes_api=True
            )

    eligible_rest_ids = list(travel_by_rest.keys())
    if not eligible_rest_ids:
        return []

    d_query = db.query(Dish).filter(Dish.restaurant_id.in_(eligible_rest_ids))
    if enforce_official:
        d_query = d_query.filter(Dish.data_source == "official")

    if spice_level_min is not None:
        d_query = d_query.filter(Dish.spice_level >= spice_level_min)
    if spice_level_max is not None:
        d_query = d_query.filter(Dish.spice_level <= spice_level_max)
    if max_price_paise is not None:
        d_query = d_query.filter(Dish.price_paise <= max_price_paise)

    dishes = d_query.all()
    q_lower = query.strip().lower() if query else None

    results_by_rest: Dict[str, Dict[str, Any]] = {}
    for dish in dishes:
        rest = rest_map[dish.restaurant_id]
        is_open_now, open_reason = is_restaurant_open_now(rest.is_open, rest.open_hours)
        if open_only and not is_open_now:
            continue

        if eff_diet == "nonveg_only":
            if dish.veg_type != "nonveg":
                continue
        elif not is_dish_diet_compatible(eff_diet, dish.veg_type, dish.jain_friendly):
            continue

        safe_allergens, _ = check_dish_allergens(dish.allergens, eff_allergens)
        if not safe_allergens:
            continue

        if q_lower:
            haystack = f"{dish.name} {rest.name} {rest.cuisine}".lower()
            if not all(tok in haystack for tok in q_lower.split()):
                continue

        travel_est = travel_by_rest[rest.id]
        eta_min = dish.prep_minutes + travel_est.travel_minutes
        dist_km = travel_est.distance_km
        eta_mode = travel_est.eta_source
        if max_eta_minutes is not None and eta_min > max_eta_minutes:
            continue

        dish_entry = {
            "dish_id": dish.id,
            "name": dish.name,
            "veg_type": dish.veg_type,
            "jain_friendly": dish.jain_friendly,
            "spice_level": dish.spice_level,
            "allergens": dish.allergens or [],
            "price_rupees": round(dish.price_paise / 100.0, 2),
            "price_paise": dish.price_paise,
            "prep_minutes": dish.prep_minutes,
            "travel_minutes": travel_est.travel_minutes,
            "eta_minutes": eta_min,
            "eta_source": eta_mode,
            "is_estimated": travel_est.is_estimated,
            "rating": dish.rating,
        }

        if rest.id not in results_by_rest:
            results_by_rest[rest.id] = {
                "restaurant_id": rest.id,
                "name": rest.name,
                "city": rest.city,
                "cuisine": rest.cuisine,
                "description": sanitize_untrusted_text(rest.description),
                "rating": rest.rating,
                "open_hours": rest.open_hours,
                "is_open": is_open_now,
                "open_status_note": open_reason,
                "price_band": rest.price_band,
                "distance_km": dist_km,
                "travel_minutes": travel_est.travel_minutes,
                "eta_mode": eta_mode,
                "is_estimated": travel_est.is_estimated,
                "matching_dishes": [],
            }
        results_by_rest[rest.id]["matching_dishes"].append(dish_entry)

    ranked = list(results_by_rest.values())
    for r in ranked:
        r["matching_dishes"].sort(key=lambda d: (-d["rating"], d["price_paise"]))
        r["matching_dishes"] = r["matching_dishes"][:8]
        r["min_prep_minutes"] = min(d["prep_minutes"] for d in r["matching_dishes"])
        r["estimated_delivery_minutes"] = min(d["eta_minutes"] for d in r["matching_dishes"])

    if sort_by == "distance" and user.lat is not None and user.lng is not None:
        ranked.sort(
            key=lambda r: (
                r["distance_km"] if r["distance_km"] is not None else 9999.0,
                -r["rating"],
            )
        )
    else:
        ranked.sort(key=lambda r: (-r["rating"], r["matching_dishes"][0]["eta_minutes"]))
    return ranked[:limit]


def get_restaurant_menu(
    db: Session,
    user: User,
    restaurant_id: str,
    include_incompatible: bool = False,
    official_only: Optional[bool] = None,
) -> Dict[str, Any]:
    """Retrieve a restaurant's menu with structured dietary, allergen, and ETA details."""
    enforce_official = bool(user.is_eval_user) if official_only is None else official_only
    rest = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip()).first()
    if not rest or (enforce_official and rest.data_source != "official"):
        raise ValueError(f"Restaurant '{restaurant_id}' not found.")

    is_open_now, open_reason = is_restaurant_open_now(rest.is_open, rest.open_hours)
    travel_est = get_restaurant_travel_estimate(
        rest.lat, rest.lng, user.lat, user.lng, use_routes_api=True
    )
    d_q = db.query(Dish).filter(Dish.restaurant_id == rest.id)
    if enforce_official:
        d_q = d_q.filter(Dish.data_source == "official")
    dishes = d_q.order_by(Dish.id).all()

    menu_items = []
    for dish in dishes:
        diet_ok = is_dish_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly)
        allergen_ok, conflicts = check_dish_allergens(dish.allergens, user.allergens)
        if not include_incompatible and (not diet_ok or not allergen_ok):
            continue

        eta_min = dish.prep_minutes + travel_est.travel_minutes
        menu_items.append(
            {
                "dish_id": dish.id,
                "name": dish.name,
                "veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "spice_level": dish.spice_level,
                "allergens": dish.allergens if dish.allergens is not None else [],
                "allergen_metadata_missing": dish.allergens is None,
                "price_rupees": round(dish.price_paise / 100.0, 2),
                "price_paise": dish.price_paise,
                "prep_minutes": dish.prep_minutes,
                "travel_minutes": travel_est.travel_minutes,
                "eta_minutes": eta_min,
                "eta_source": travel_est.eta_source,
                "is_estimated": travel_est.is_estimated,
                "rating": dish.rating,
                "is_diet_compatible": diet_ok,
                "is_allergen_safe": allergen_ok,
                "allergen_conflicts": conflicts,
            }
        )

    return {
        "restaurant_id": rest.id,
        "name": rest.name,
        "city": rest.city,
        "cuisine": rest.cuisine,
        "description": sanitize_untrusted_text(rest.description),
        "rating": rest.rating,
        "open_hours": rest.open_hours,
        "is_open": is_open_now,
        "open_status_note": open_reason,
        "price_band": rest.price_band,
        "distance_km": travel_est.distance_km,
        "travel_minutes": travel_est.travel_minutes,
        "eta_mode": travel_est.eta_source,
        "is_estimated": travel_est.is_estimated,
        "dishes": menu_items,
    }
