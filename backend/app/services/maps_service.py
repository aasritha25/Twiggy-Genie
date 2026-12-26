"""Google Routes API integration with restaurant-level caching and Haversine fallback."""

import time
from dataclasses import dataclass
from typing import Dict, Optional, Tuple

import httpx

from app.config import get_settings
from app.services.geo import (
    AVERAGE_DELIVERY_SPEED_KMH,
    DEFAULT_FALLBACK_TRAVEL_MINUTES,
    HANDOFF_BUFFER_MINUTES,
    haversine_km,
)

ROUTE_CACHE_TTL_SECONDS = 900  # 15 minutes


@dataclass
class TravelEstimate:
    distance_km: Optional[float]
    travel_minutes: int
    eta_source: str  # "google_routes" | "haversine_estimated" | "fallback_estimated"
    is_estimated: bool


# In-memory cache keyed by rounded (user_lat, user_lng, rest_lat, rest_lng)
_ROUTE_CACHE: Dict[Tuple[float, float, float, float], Tuple[float, TravelEstimate]] = {}


def _cache_key(
    user_lat: float, user_lng: float, rest_lat: float, rest_lng: float
) -> Tuple[float, float, float, float]:
    return (
        round(user_lat, 4),
        round(user_lng, 4),
        round(rest_lat, 4),
        round(rest_lng, 4),
    )


def _haversine_estimate(
    rest_lat: Optional[float],
    rest_lng: Optional[float],
    user_lat: Optional[float],
    user_lng: Optional[float],
) -> TravelEstimate:
    if (
        rest_lat is not None
        and rest_lng is not None
        and user_lat is not None
        and user_lng is not None
    ):
        dist_km = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
        travel_minutes = max(
            HANDOFF_BUFFER_MINUTES,
            round((dist_km / AVERAGE_DELIVERY_SPEED_KMH) * 60.0) + HANDOFF_BUFFER_MINUTES,
        )
        return TravelEstimate(
            distance_km=round(dist_km, 2),
            travel_minutes=travel_minutes,
            eta_source="haversine_estimated",
            is_estimated=True,
        )
    return TravelEstimate(
        distance_km=None,
        travel_minutes=DEFAULT_FALLBACK_TRAVEL_MINUTES,
        eta_source="fallback_estimated",
        is_estimated=True,
    )


def _call_google_routes_api(
    api_key: str,
    user_lat: float,
    user_lng: float,
    rest_lat: float,
    rest_lng: float,
) -> Optional[TravelEstimate]:
    """Call Google Routes API v2 (computeRoutes) for a single restaurant-to-user leg."""
    url = "https://routes.googleapis.com/directions/v2:computeRoutes"
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
    }
    payload = {
        "origin": {
            "location": {"latLng": {"latitude": rest_lat, "longitude": rest_lng}}
        },
        "destination": {
            "location": {"latLng": {"latitude": user_lat, "longitude": user_lng}}
        },
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
    }
    try:
        with httpx.Client(timeout=3.5) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code != 200:
                return None
            data = resp.json()
            routes = data.get("routes") or []
            if not routes:
                return None
            route = routes[0]
            dist_m = route.get("distanceMeters")
            duration_str = route.get("duration", "")  # e.g. "642s"
            if dist_m is None or not duration_str.endswith("s"):
                return None
            seconds = float(duration_str[:-1])
            travel_minutes = max(
                HANDOFF_BUFFER_MINUTES,
                round(seconds / 60.0) + HANDOFF_BUFFER_MINUTES,
            )
            return TravelEstimate(
                distance_km=round(float(dist_m) / 1000.0, 2),
                travel_minutes=travel_minutes,
                eta_source="google_routes",
                is_estimated=False,
            )
    except Exception:
        return None


def get_restaurant_travel_estimate(
    rest_lat: Optional[float],
    rest_lng: Optional[float],
    user_lat: Optional[float],
    user_lng: Optional[float],
    use_routes_api: bool = True,
) -> TravelEstimate:
    """
    Return cached restaurant-level travel distance and duration.
    Uses Google Routes API when configured and available; falls back to Haversine
    with documented travel speed (20 km/h + 5 min handoff buffer) and marks
    `is_estimated = True`.
    """
    if (
        rest_lat is None
        or rest_lng is None
        or user_lat is None
        or user_lng is None
    ):
        return _haversine_estimate(rest_lat, rest_lng, user_lat, user_lng)

    key = _cache_key(user_lat, user_lng, rest_lat, rest_lng)
    now = time.time()
    cached = _ROUTE_CACHE.get(key)
    if cached and (now - cached[0]) < ROUTE_CACHE_TTL_SECONDS:
        return cached[1]

    settings = get_settings()
    api_key = (settings.google_maps_api_key or "").strip()
    estimate: Optional[TravelEstimate] = None
    if use_routes_api and api_key:
        estimate = _call_google_routes_api(api_key, user_lat, user_lng, rest_lat, rest_lng)

    if estimate is None:
        estimate = _haversine_estimate(rest_lat, rest_lng, user_lat, user_lng)

    _ROUTE_CACHE[key] = (now, estimate)
    return estimate
