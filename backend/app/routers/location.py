"""Location, Google Geocoding/Places proxy, Profile, and Address REST endpoints."""

from typing import Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.router import (
    confirm_delivery_location,
    delete_saved_address,
    get_me,
    list_saved_addresses,
    select_saved_address,
    update_me,
)
from app.auth.security import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import SavedAddress, User
from app.schemas.auth import (
    AddressConfirmRequest,
    ProfileUpdateRequest,
    SavedAddressResponse,
    UserProfileResponse,
)

profile_router = APIRouter(prefix="/api/profile", tags=["Profile"])
location_router = APIRouter(prefix="/api/location", tags=["Location"])
addresses_router = APIRouter(prefix="/api/addresses", tags=["Addresses"])


class ReverseGeocodeRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


@profile_router.get("", response_model=UserProfileResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    return get_me(current_user)


@profile_router.put("", response_model=UserProfileResponse)
def update_profile(
    req: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return update_me(req, current_user, db)


@location_router.post("/reverse-geocode")
def reverse_geocode(
    req: ReverseGeocodeRequest,
    current_user: User = Depends(get_current_user),
):
    """Reverse-geocode coordinates using Google Geocoding API (server-side key)."""
    api_key = (get_settings().google_maps_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Maps server API key is not configured.",
        )
    url = "https://maps.googleapis.com/maps/api/geocode/json"
    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(url, params={"latlng": f"{req.lat},{req.lng}", "key": api_key})
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Google Geocoding API.",
        ) from exc

    results = data.get("results") or []
    if not results:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No address found for coordinates.")

    top = results[0]
    comps = {t: c["long_name"] for c in top.get("address_components", []) for t in c.get("types", [])}
    return {
        "formatted_address": top.get("formatted_address", ""),
        "street": comps.get("route", ""),
        "locality": comps.get("sublocality_level_1") or comps.get("sublocality") or "",
        "city": comps.get("locality") or comps.get("administrative_area_level_2") or "",
        "state": comps.get("administrative_area_level_1", ""),
        "postal_code": comps.get("postal_code", ""),
        "country": comps.get("country", "India"),
        "lat": req.lat,
        "lng": req.lng,
    }


@location_router.get("/places")
def search_places(
    q: str = Query(..., min_length=2, max_length=200),
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    current_user: User = Depends(get_current_user),
):
    """Search places via Google Places Autocomplete API (server-side key)."""
    api_key = (get_settings().google_maps_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Maps server API key is not configured.",
        )
    params = {"input": q, "components": "country:in", "key": api_key}
    if lat is not None and lng is not None:
        params["location"] = f"{lat},{lng}"
        params["radius"] = 25000

    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(
                "https://maps.googleapis.com/maps/api/place/autocomplete/json",
                params=params,
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Google Places API.",
        ) from exc

    predictions = [
        {"place_id": p.get("place_id"), "description": p.get("description")}
        for p in (data.get("predictions") or [])
    ]
    return {"predictions": predictions}


@addresses_router.get("")
def get_addresses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_saved_addresses(current_user, db)


@addresses_router.post("", status_code=status.HTTP_201_CREATED)
def create_address(
    req: AddressConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return confirm_delivery_location(req, current_user, db)


@addresses_router.put("/{address_id}", response_model=SavedAddressResponse)
def update_address(
    address_id: str,
    req: AddressConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(SavedAddress)
        .filter(SavedAddress.id == address_id, SavedAddress.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved address not found.")
    addr.label = req.label
    addr.formatted_address = req.formatted_address
    addr.house_flat_no = req.house_flat_no
    addr.building_name = req.building_name
    addr.floor = req.floor
    addr.landmark = req.landmark
    addr.street = req.street
    addr.locality = req.locality
    addr.city = req.city
    addr.state = req.state
    addr.postal_code = req.postal_code
    addr.country = req.country
    addr.lat = req.lat
    addr.lng = req.lng
    db.commit()
    db.refresh(addr)
    return SavedAddressResponse(
        id=addr.id,
        label=addr.label,
        formatted_address=addr.formatted_address,
        house_flat_no=addr.house_flat_no,
        building_name=addr.building_name,
        floor=addr.floor,
        landmark=addr.landmark,
        street=addr.street,
        locality=addr.locality,
        city=addr.city,
        state=addr.state,
        postal_code=addr.postal_code,
        country=addr.country,
        lat=addr.lat,
        lng=addr.lng,
        is_default=addr.is_default,
    )


@addresses_router.delete("/{address_id}")
def remove_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return delete_saved_address(address_id, current_user, db)


@addresses_router.post("/{address_id}/select")
def choose_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return select_saved_address(address_id, current_user, db)
