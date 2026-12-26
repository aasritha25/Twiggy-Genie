"""Pydantic schemas for authentication, user profile, and evaluation tokens."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

from app.guardrails import normalize_allergen_list, normalize_diet

SUPPORTED_CITIES = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "mumbai": "Mumbai",
    "delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "chennai": "Chennai",
    "pune": "Pune",
}

CITY_DEFAULT_COORDS = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}


def normalize_city(raw_city: str) -> str:
    key = (raw_city or "").strip().lower()
    if key in SUPPORTED_CITIES:
        return SUPPORTED_CITIES[key]
    raise ValueError(
        f"Unsupported city '{raw_city}'. Must be one of: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune."
    )


def try_normalize_city(raw_city: Optional[str]) -> Optional[str]:
    """Return canonical supported city name or None if unsupported."""
    key = (raw_city or "").strip().lower()
    return SUPPORTED_CITIES.get(key)


def is_supported_city(raw_city: Optional[str]) -> bool:
    return try_normalize_city(raw_city) is not None


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=20)
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)
    full_name: str = Field(default="Twiggy User", min_length=1, max_length=120)
    city: str = Field(default="Bengaluru")
    address: str = Field(default="", max_length=500)
    lat: Optional[float] = None
    lng: Optional[float] = None
    diet: str = Field(default="nonveg")
    allergens: List[str] = Field(default_factory=list)
    default_budget: Optional[float] = Field(default=None, gt=0)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        digits = "".join(ch for ch in v.strip() if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            raise ValueError("Invalid mobile number")
        return digits

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Invalid email address")
        return v

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return normalize_city(v)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str) -> str:
        return normalize_diet(v)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: List[str]) -> List[str]:
        return normalize_allergen_list(v)


class LoginRequest(BaseModel):
    email: Optional[str] = Field(default=None, min_length=3, max_length=255)
    password: Optional[str] = Field(default=None, min_length=1, max_length=128)
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    identifier: Optional[str] = Field(default=None, min_length=3, max_length=255)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        return v.strip().lower() if v is not None else None


class FirebaseLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=10)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=20)
    city: Optional[str] = None
    address: Optional[str] = Field(default=None, max_length=500)
    address_label: Optional[Literal["Home", "Work", "Other"]] = None
    house_flat_no: Optional[str] = Field(default=None, max_length=120)
    building_name: Optional[str] = Field(default=None, max_length=120)
    floor: Optional[str] = Field(default=None, max_length=64)
    landmark: Optional[str] = Field(default=None, max_length=255)
    street: Optional[str] = Field(default=None, max_length=255)
    locality: Optional[str] = Field(default=None, max_length=120)
    state: Optional[str] = Field(default=None, max_length=120)
    postal_code: Optional[str] = Field(default=None, max_length=32)
    country: Optional[str] = Field(default=None, max_length=64)
    lat: Optional[float] = None
    lng: Optional[float] = None
    location_accuracy_m: Optional[float] = None
    location_timestamp: Optional[datetime] = None
    location_confirmed: Optional[bool] = None
    profile_completed: Optional[bool] = None
    diet: Optional[str] = None
    allergens: Optional[List[str]] = None
    default_budget: Optional[float] = Field(default=None, gt=0)

    @field_validator("email")
    @classmethod
    def validate_optional_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Invalid email address")
        return cleaned

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: Optional[str]) -> Optional[str]:
        return normalize_city(v) if v is not None else None

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: Optional[str]) -> Optional[str]:
        return normalize_diet(v) if v is not None else None

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        return normalize_allergen_list(v) if v is not None else None


class AddressConfirmRequest(BaseModel):
    label: Literal["Home", "Work", "Other"] = "Home"
    formatted_address: str = Field(..., min_length=1, max_length=500)
    house_flat_no: str = Field(default="", max_length=120)
    building_name: str = Field(default="", max_length=120)
    floor: str = Field(default="", max_length=64)
    landmark: str = Field(default="", max_length=255)
    street: str = Field(default="", max_length=255)
    locality: str = Field(default="", max_length=120)
    city: str = Field(..., min_length=1, max_length=64)
    state: str = Field(default="", max_length=120)
    postal_code: str = Field(default="", max_length=32)
    country: str = Field(default="India", max_length=64)
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    location_accuracy_m: Optional[float] = None
    location_timestamp: Optional[datetime] = None
    save_address: bool = True
    set_as_default: bool = True


class SavedAddressResponse(BaseModel):
    id: str
    label: str
    formatted_address: str
    house_flat_no: str
    building_name: str
    floor: str
    landmark: str
    street: str
    locality: str
    city: str
    state: str
    postal_code: str
    country: str
    lat: Optional[float]
    lng: Optional[float]
    is_default: bool


class UserProfileResponse(BaseModel):
    id: str
    firebase_uid: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    full_name: str
    city: str
    address: str
    address_label: str = "Home"
    house_flat_no: str = ""
    building_name: str = ""
    floor: str = ""
    landmark: str = ""
    street: str = ""
    locality: str = ""
    state: str = ""
    postal_code: str = ""
    country: str = "India"
    lat: Optional[float]
    lng: Optional[float]
    location_accuracy_m: Optional[float] = None
    location_timestamp: Optional[datetime] = None
    location_confirmed: bool = False
    profile_completed: bool = False
    is_supported_city: bool = True
    diet: str
    allergens: List[str]
    default_budget: Optional[float]
    is_eval_user: bool


class AuthResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    is_new_user: bool = False
    user: UserProfileResponse


class EvalTokenRequest(BaseModel):
    diet: str = Field(default="nonveg")
    allergens: List[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: Optional[float] = Field(default=None, gt=0)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str) -> str:
        return normalize_diet(v)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return normalize_city(v)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: List[str]) -> List[str]:
        return normalize_allergen_list(v)


class EvalTokenResponse(BaseModel):
    token: str


class EmailOTPSendRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = (v or "").strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class EmailOTPSendResponse(BaseModel):
    message: str
    expires_in_seconds: int
    resend_after_seconds: int


class EmailOTPVerifyRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    otp: str = Field(..., min_length=6, max_length=6)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = (v or "").strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        cleaned = (v or "").strip()
        if not cleaned.isdigit() or len(cleaned) != 6:
            raise ValueError("OTP must be a 6-digit number.")
        return cleaned
