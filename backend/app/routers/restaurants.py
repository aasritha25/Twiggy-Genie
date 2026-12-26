"""Restaurant discovery, filtering, and menu REST endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.auth import is_supported_city, try_normalize_city
from app.services.preference_service import get_safe_recommendations
from app.services.restaurant_service import get_restaurant_menu, search_restaurants_and_dishes

restaurants_router = APIRouter(prefix="/api/restaurants", tags=["Restaurants"])


@restaurants_router.get("")
def list_restaurants(
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    diet: Optional[str] = None,
    jain_only: bool = False,
    allergens: Optional[str] = Query(default=None, description="Comma-separated allergens"),
    spice_level_min: Optional[int] = Query(default=None, ge=0, le=5),
    spice_level_max: Optional[int] = Query(default=None, ge=0, le=5),
    max_price: Optional[float] = Query(default=None, gt=0),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    max_eta: Optional[int] = Query(default=None, gt=0),
    max_distance_km: Optional[float] = Query(default=None, gt=0),
    sort_by: str = Query(default="distance"),
    open_only: bool = True,
    all_cities: bool = False,
    limit: int = Query(default=20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_city = (city or current_user.city or "Bengaluru").strip()
    supported = True if all_cities else is_supported_city(target_city)
    if not supported:
        return {
            "restaurants": [],
            "count": 0,
            "city": target_city,
            "is_supported_city": False,
            "message": "Twiggy is not currently available at this location. Please select a supported delivery city.",
        }

    extra_allergens = [a.strip() for a in allergens.split(",")] if allergens else None
    results = search_restaurants_and_dishes(
        db,
        current_user,
        query=query,
        city=city,
        cuisine=cuisine,
        diet=diet,
        jain_only=jain_only,
        allergens=extra_allergens,
        spice_level_min=spice_level_min,
        spice_level_max=spice_level_max,
        max_price_rupees=max_price,
        min_rating=min_rating,
        max_eta_minutes=max_eta,
        max_distance_km=max_distance_km,
        sort_by=sort_by,
        open_only=open_only,
        all_cities=all_cities,
        limit=limit,
    )
    return {
        "restaurants": results,
        "count": len(results),
        "city": try_normalize_city(target_city) or target_city,
        "is_supported_city": True,
        "message": None,
    }


@restaurants_router.get("/nearby")
def nearby_restaurants(
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    diet: Optional[str] = None,
    jain_only: bool = False,
    allergens: Optional[str] = Query(default=None, description="Comma-separated allergens"),
    max_price: Optional[float] = Query(default=None, gt=0),
    max_eta: Optional[int] = Query(default=None, gt=0),
    max_distance_km: Optional[float] = Query(default=None, gt=0),
    limit: int = Query(default=20, ge=1, le=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_restaurants(
        query=query,
        city=city,
        cuisine=cuisine,
        diet=diet,
        jain_only=jain_only,
        allergens=allergens,
        spice_level_min=None,
        spice_level_max=None,
        max_price=max_price,
        min_rating=None,
        max_eta=max_eta,
        max_distance_km=max_distance_km,
        sort_by="distance",
        open_only=True,
        limit=limit,
        current_user=current_user,
        db=db,
    )


@restaurants_router.get("/recommendations/me")
def my_recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_safe_recommendations(db, current_user)


@restaurants_router.get("/{restaurant_id}/menu")
def restaurant_menu(
    restaurant_id: str,
    include_incompatible: bool = True,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_restaurant_menu(
            db,
            current_user,
            restaurant_id=restaurant_id,
            include_incompatible=include_incompatible,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
