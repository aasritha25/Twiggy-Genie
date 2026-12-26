"""Geolocation (Haversine ETA) and IST opening-hours calculations."""

import math
from datetime import datetime, time
from typing import Optional, Tuple
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
DEFAULT_FALLBACK_TRAVEL_MINUTES = 15
AVERAGE_DELIVERY_SPEED_KMH = 20.0
HANDOFF_BUFFER_MINUTES = 5


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in kilometers between two coordinates."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return r * c


def calculate_eta_minutes(
    prep_minutes: int,
    rest_lat: Optional[float],
    rest_lng: Optional[float],
    user_lat: Optional[float],
    user_lng: Optional[float],
) -> Tuple[int, Optional[float], str]:
    """
    Compute total delivery ETA = prep_minutes + travel_time.
    Uses Haversine distance when both restaurant and user coordinates exist;
    otherwise falls back to DEFAULT_FALLBACK_TRAVEL_MINUTES.
    Returns (eta_minutes, distance_km_or_None, calculation_mode).
    """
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
        return prep_minutes + travel_minutes, round(dist_km, 2), "haversine"

    return prep_minutes + DEFAULT_FALLBACK_TRAVEL_MINUTES, None, "fallback"


def _parse_hhmm(value: str) -> time:
    parts = value.strip().split(":")
    return time(hour=int(parts[0]), minute=int(parts[1]))


def is_restaurant_open_now(
    is_open_flag: bool,
    open_hours: str,
    now_ist: Optional[datetime] = None,
) -> Tuple[bool, str]:
    """
    Determine whether a restaurant is open right now in Indian Standard Time (IST).
    Supports overnight windows such as '18:00-02:00'.
    """
    if not is_open_flag:
        return False, "Restaurant is marked closed."

    if not open_hours or "-" not in open_hours:
        return True, "Open"

    try:
        start_str, end_str = open_hours.split("-", 1)
        start_t = _parse_hhmm(start_str)
        end_t = _parse_hhmm(end_str)
    except (ValueError, IndexError):
        return True, "Open"

    current = (now_ist or datetime.now(IST)).timetz().replace(tzinfo=None)

    if start_t <= end_t:
        is_within = start_t <= current <= end_t
    else:
        # Overnight window (e.g. 18:00-02:00)
        is_within = current >= start_t or current <= end_t

    if not is_within:
        return False, f"Restaurant is closed right now (open hours: {open_hours} IST)."
    return True, "Open"
