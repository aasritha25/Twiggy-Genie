"""Authentication, profile management, and evaluation token endpoints."""

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.firebase import verify_firebase_id_token
from app.auth.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.config import get_settings
from app.database import get_db
from app.models import Cart, EmailOTP, SavedAddress, User
from app.schemas.auth import (
    CITY_DEFAULT_COORDS,
    AddressConfirmRequest,
    AuthResponse,
    EmailOTPSendRequest,
    EmailOTPSendResponse,
    EmailOTPVerifyRequest,
    EvalTokenRequest,
    EvalTokenResponse,
    FirebaseLoginRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    SavedAddressResponse,
    UserProfileResponse,
    is_supported_city,
    try_normalize_city,
)
from app.services.email_service import (
    EmailDeliveryError,
    EmailNotConfiguredError,
    send_email_otp,
)

auth_router = APIRouter(prefix="/api/auth", tags=["Authentication"])
eval_router = APIRouter(prefix="/api/eval", tags=["Evaluation"])


def _to_profile_response(user: User) -> UserProfileResponse:
    return UserProfileResponse(
        id=user.id,
        firebase_uid=user.firebase_uid,
        email=user.email,
        phone=user.phone,
        full_name=user.full_name,
        city=user.city,
        address=user.address,
        address_label=user.address_label or "Home",
        house_flat_no=user.house_flat_no or "",
        building_name=user.building_name or "",
        floor=user.floor or "",
        landmark=user.landmark or "",
        street=user.street or "",
        locality=user.locality or "",
        state=user.state or "",
        postal_code=user.postal_code or "",
        country=user.country or "India",
        lat=user.lat,
        lng=user.lng,
        location_accuracy_m=user.location_accuracy_m,
        location_timestamp=user.location_timestamp,
        location_confirmed=bool(user.location_confirmed),
        profile_completed=bool(user.profile_completed),
        is_supported_city=is_supported_city(user.city),
        diet=user.diet,
        allergens=user.allergens or [],
        default_budget=(
            round(user.default_budget_paise / 100.0, 2)
            if user.default_budget_paise is not None
            else None
        ),
        is_eval_user=user.is_eval_user,
    )


def _to_saved_address_response(addr: SavedAddress) -> SavedAddressResponse:
    return SavedAddressResponse(
        id=addr.id,
        label=addr.label,
        formatted_address=addr.formatted_address,
        house_flat_no=addr.house_flat_no or "",
        building_name=addr.building_name or "",
        floor=addr.floor or "",
        landmark=addr.landmark or "",
        street=addr.street or "",
        locality=addr.locality or "",
        city=addr.city or "",
        state=addr.state or "",
        postal_code=addr.postal_code or "",
        country=addr.country or "India",
        lat=addr.lat,
        lng=addr.lng,
        is_default=bool(addr.is_default),
    )


@auth_router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == req.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    if req.phone:
        existing_phone = db.query(User).filter(User.phone == req.phone).first()
        if existing_phone:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this mobile number already exists.",
            )

    default_lat, default_lng = CITY_DEFAULT_COORDS[req.city]
    raw_pw = req.password or uuid.uuid4().hex
    user = User(
        email=req.email,
        phone=req.phone,
        password_hash=hash_password(raw_pw),
        full_name=req.full_name,
        city=req.city,
        address=req.address or f"Central {req.city}",
        lat=req.lat if req.lat is not None else default_lat,
        lng=req.lng if req.lng is not None else default_lng,
        diet=req.diet,
        allergens=req.allergens,
        default_budget_paise=(
            int(round(req.default_budget * 100)) if req.default_budget is not None else None
        ),
        is_eval_user=False,
    )
    db.add(user)
    db.flush()
    db.add(Cart(user_id=user.id, version=1))
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email or user.id, is_eval=False)
    return AuthResponse(token=token, is_new_user=True, user=_to_profile_response(user))


@auth_router.post("/firebase-login", response_model=AuthResponse)
@auth_router.post("/firebase/verify", response_model=AuthResponse)
def firebase_login(req: FirebaseLoginRequest, db: Session = Depends(get_db)):
    """
    Verify a Firebase Phone Auth ID token via Firebase Admin SDK,
    create or look up the user by `firebase_uid`, and issue a Twiggy JWT.
    """
    claims = verify_firebase_id_token(req.id_token)
    firebase_uid = claims.get("uid") or claims.get("sub")
    if not firebase_uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase token missing user identifier.",
        )

    phone_number = claims.get("phone_number")
    email = claims.get("email")

    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user and phone_number:
        user = db.query(User).filter(User.phone == phone_number).first()
        if user:
            user.firebase_uid = firebase_uid

    is_new_user = False
    if not user:
        is_new_user = True
        user = User(
            firebase_uid=firebase_uid,
            email=email.strip().lower() if email else None,
            phone=phone_number,
            password_hash=hash_password(uuid.uuid4().hex),
            full_name=claims.get("name") or "Twiggy User",
            city="Bengaluru",
            address="",
            lat=None,
            lng=None,
            diet="veg",
            allergens=[],
            profile_completed=False,
            location_confirmed=False,
            is_eval_user=False,
        )
        db.add(user)
        db.flush()
        db.add(Cart(user_id=user.id, version=1))
        db.commit()
        db.refresh(user)
    else:
        if phone_number and not user.phone:
            user.phone = phone_number
        db.commit()
        db.refresh(user)

    token = create_access_token(
        user.id,
        user.email or user.phone or user.id,
        is_eval=user.is_eval_user,
    )
    return AuthResponse(
        token=token,
        is_new_user=is_new_user or not user.profile_completed,
        user=_to_profile_response(user),
    )


@auth_router.post("/login", response_model=AuthResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    if req.identifier and req.password:
        ident = req.identifier.strip()
        ident_digits = "".join(ch for ch in ident if ch.isdigit())
        ident_10 = ident_digits[-10:] if len(ident_digits) >= 10 else ident_digits
        user = (
            db.query(User)
            .filter(
                (User.email == ident.lower())
                | (User.phone == ident_digits if ident_digits else False)
                | (User.phone == ident_10 if ident_10 else False)
            )
            .first()
        )
        if not user or not verify_password(req.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email/mobile number or password.",
            )
    elif req.identifier and req.full_name:
        ident = req.identifier.strip()
        ident_digits = "".join(ch for ch in ident if ch.isdigit())
        user = (
            db.query(User)
            .filter(
                (User.email == ident.lower())
                | (User.phone == ident_digits if ident_digits else False)
            )
            .first()
        )
        if not user or user.full_name.strip().lower() != req.full_name.strip().lower():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid name or email/mobile number.",
            )
    elif req.email and req.password:
        user = db.query(User).filter(User.email == req.email).first()
        if not user or not verify_password(req.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide name and email/mobile number to login.",
        )

    token = create_access_token(user.id, user.email, is_eval=user.is_eval_user)
    return AuthResponse(token=token, user=_to_profile_response(user))


def _hash_email_otp(email: str, otp: str) -> str:
    secret = get_settings().jwt_secret_key.encode("utf-8")
    msg = f"{email.strip().lower()}:{otp.strip()}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@auth_router.post("/email-otp/send", response_model=EmailOTPSendResponse)
def send_login_email_otp(req: EmailOTPSendRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    now = datetime.now(timezone.utc)

    latest = (
        db.query(EmailOTP)
        .filter(EmailOTP.email == req.email)
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if latest and not latest.used:
        elapsed = (now - _as_utc(latest.created_at)).total_seconds()
        if elapsed < settings.email_otp_cooldown_seconds:
            wait_sec = int(settings.email_otp_cooldown_seconds - elapsed) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_sec}s before requesting another OTP.",
            )

    otp = f"{secrets.randbelow(900000) + 100000}"
    otp_record = EmailOTP(
        email=req.email,
        otp_hash=_hash_email_otp(req.email, otp),
        expires_at=now + timedelta(seconds=settings.email_otp_ttl_seconds),
        attempts=0,
        used=False,
    )
    db.add(otp_record)
    db.commit()

    try:
        send_email_otp(req.email, otp)
    except EmailNotConfiguredError as exc:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except EmailDeliveryError as exc:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return EmailOTPSendResponse(
        message=f"OTP sent to {req.email}.",
        expires_in_seconds=settings.email_otp_ttl_seconds,
        resend_after_seconds=settings.email_otp_cooldown_seconds,
    )


@auth_router.post("/email-otp/verify", response_model=AuthResponse)
def verify_login_email_otp(req: EmailOTPVerifyRequest, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    record = (
        db.query(EmailOTP)
        .filter(EmailOTP.email == req.email, EmailOTP.used == False)  # noqa: E712
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found for this email. Please request a new OTP.",
        )
    if _as_utc(record.expires_at) < now:
        record.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new one.",
        )
    if record.attempts >= 5:
        record.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect OTP attempts. Please request a new OTP.",
        )

    expected_hash = _hash_email_otp(req.email, req.otp)
    if not hmac.compare_digest(record.otp_hash, expected_hash):
        record.attempts += 1
        db.commit()
        remaining = max(0, 5 - record.attempts)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Incorrect OTP. {remaining} attempt(s) remaining.",
        )

    record.used = True
    user = db.query(User).filter(User.email == req.email).first()
    is_new_user = False
    if not user:
        is_new_user = True
        default_city = "Bengaluru"
        default_lat, default_lng = CITY_DEFAULT_COORDS[default_city]
        inferred_name = req.email.split("@")[0].replace(".", " ").replace("_", " ").strip().title() or "Twiggy User"
        user = User(
            email=req.email,
            password_hash=hash_password(uuid.uuid4().hex),
            full_name=inferred_name[:120],
            city=default_city,
            address=f"Central {default_city}",
            lat=default_lat,
            lng=default_lng,
            diet="veg",
            allergens=[],
            is_eval_user=False,
        )
        db.add(user)
        db.flush()
        db.add(Cart(user_id=user.id, version=1))

    db.commit()
    db.refresh(user)

    token = create_access_token(
        user.id,
        user.email or user.id,
        is_eval=user.is_eval_user,
    )
    return AuthResponse(
        token=token,
        is_new_user=is_new_user,
        user=_to_profile_response(user),
    )


@auth_router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    # Stateless JWT logout; client discards token.
    return {"message": "Logged out successfully.", "user_id": current_user.id}


@auth_router.get("/me", response_model=UserProfileResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return _to_profile_response(current_user)


@auth_router.put("/me", response_model=UserProfileResponse)
def update_me(
    req: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if req.full_name is not None:
        current_user.full_name = req.full_name
    if req.phone is not None and req.phone.strip():
        digits = "".join(ch for ch in req.phone.strip() if ch.isdigit())
        if len(digits) >= 7:
            existing_phone = (
                db.query(User)
                .filter(User.phone == digits, User.id != current_user.id)
                .first()
            )
            if existing_phone:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This mobile number is already linked to another account.",
                )
            current_user.phone = digits
    if req.email is not None:
        existing_email = (
            db.query(User)
            .filter(User.email == req.email, User.id != current_user.id)
            .first()
        )
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        current_user.email = req.email
    if req.city is not None:
        current_user.city = req.city
        if req.lat is None and req.lng is None:
            default_lat, default_lng = CITY_DEFAULT_COORDS[req.city]
            current_user.lat = default_lat
            current_user.lng = default_lng
    if req.address is not None:
        current_user.address = req.address
    if req.address_label is not None:
        current_user.address_label = req.address_label
    if req.house_flat_no is not None:
        current_user.house_flat_no = req.house_flat_no
    if req.building_name is not None:
        current_user.building_name = req.building_name
    if req.floor is not None:
        current_user.floor = req.floor
    if req.landmark is not None:
        current_user.landmark = req.landmark
    if req.street is not None:
        current_user.street = req.street
    if req.locality is not None:
        current_user.locality = req.locality
    if req.state is not None:
        current_user.state = req.state
    if req.postal_code is not None:
        current_user.postal_code = req.postal_code
    if req.country is not None:
        current_user.country = req.country
    if req.lat is not None:
        current_user.lat = req.lat
    if req.lng is not None:
        current_user.lng = req.lng
    if req.location_accuracy_m is not None:
        current_user.location_accuracy_m = req.location_accuracy_m
    if req.location_timestamp is not None:
        current_user.location_timestamp = req.location_timestamp
    if req.location_confirmed is not None:
        current_user.location_confirmed = req.location_confirmed
    if req.profile_completed is not None:
        current_user.profile_completed = req.profile_completed
    if req.diet is not None:
        current_user.diet = req.diet
    if req.allergens is not None:
        current_user.allergens = req.allergens
    if req.default_budget is not None:
        current_user.default_budget_paise = int(round(req.default_budget * 100))

    db.commit()
    db.refresh(current_user)
    return _to_profile_response(current_user)


@auth_router.get("/addresses")
def list_saved_addresses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addresses = (
        db.query(SavedAddress)
        .filter(SavedAddress.user_id == current_user.id)
        .order_by(SavedAddress.is_default.desc(), SavedAddress.created_at.desc())
        .all()
    )
    return {"addresses": [_to_saved_address_response(a) for a in addresses]}


@auth_router.post("/addresses/confirm")
def confirm_delivery_location(
    req: AddressConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Confirm the user's delivery address and coordinates.
    If the city is one of the 6 supported dataset cities, normalizes it;
    otherwise marks `is_supported_city = False` and returns a clear message.
    """
    canonical_city = try_normalize_city(req.city)
    supported = canonical_city is not None
    final_city = canonical_city or req.city.strip()

    full_parts = [
        p.strip()
        for p in [req.house_flat_no, req.building_name, req.floor, req.formatted_address]
        if p and p.strip()
    ]
    combined_address = ", ".join(full_parts) if full_parts else req.formatted_address

    current_user.address = combined_address[:500]
    current_user.address_label = req.label
    current_user.house_flat_no = req.house_flat_no
    current_user.building_name = req.building_name
    current_user.floor = req.floor
    current_user.landmark = req.landmark
    current_user.street = req.street
    current_user.locality = req.locality
    current_user.city = final_city
    current_user.state = req.state
    current_user.postal_code = req.postal_code
    current_user.country = req.country
    current_user.lat = req.lat
    current_user.lng = req.lng
    current_user.location_accuracy_m = req.location_accuracy_m
    current_user.location_timestamp = req.location_timestamp
    current_user.location_confirmed = True

    saved_addr_resp = None
    if req.save_address:
        if req.set_as_default:
            db.query(SavedAddress).filter(SavedAddress.user_id == current_user.id).update(
                {"is_default": False}
            )
        saved_addr = SavedAddress(
            user_id=current_user.id,
            label=req.label,
            formatted_address=req.formatted_address,
            house_flat_no=req.house_flat_no,
            building_name=req.building_name,
            floor=req.floor,
            landmark=req.landmark,
            street=req.street,
            locality=req.locality,
            city=final_city,
            state=req.state,
            postal_code=req.postal_code,
            country=req.country,
            lat=req.lat,
            lng=req.lng,
            is_default=req.set_as_default,
        )
        db.add(saved_addr)
        db.flush()
        saved_addr_resp = _to_saved_address_response(saved_addr)

    db.commit()
    db.refresh(current_user)

    return {
        "user": _to_profile_response(current_user),
        "saved_address": saved_addr_resp,
        "is_supported_city": supported,
        "message": (
            "Delivery location confirmed."
            if supported
            else "Twiggy is not currently available at this location. Please select a supported delivery city."
        ),
    }


@auth_router.post("/addresses/{address_id}/select")
def select_saved_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(SavedAddress)
        .filter(SavedAddress.id == address_id, SavedAddress.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved address not found.",
        )

    db.query(SavedAddress).filter(SavedAddress.user_id == current_user.id).update(
        {"is_default": False}
    )
    addr.is_default = True

    full_parts = [
        p.strip()
        for p in [addr.house_flat_no, addr.building_name, addr.floor, addr.formatted_address]
        if p and p.strip()
    ]
    current_user.address = (", ".join(full_parts) if full_parts else addr.formatted_address)[:500]
    current_user.address_label = addr.label
    current_user.house_flat_no = addr.house_flat_no
    current_user.building_name = addr.building_name
    current_user.floor = addr.floor
    current_user.landmark = addr.landmark
    current_user.street = addr.street
    current_user.locality = addr.locality
    current_user.city = addr.city
    current_user.state = addr.state
    current_user.postal_code = addr.postal_code
    current_user.country = addr.country
    current_user.lat = addr.lat
    current_user.lng = addr.lng
    current_user.location_confirmed = True

    db.commit()
    db.refresh(current_user)
    return {
        "user": _to_profile_response(current_user),
        "saved_address": _to_saved_address_response(addr),
        "is_supported_city": is_supported_city(current_user.city),
    }


@auth_router.delete("/addresses/{address_id}")
def delete_saved_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(SavedAddress)
        .filter(SavedAddress.id == address_id, SavedAddress.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved address not found.",
        )
    db.delete(addr)
    db.commit()
    return {"deleted": True, "address_id": address_id}


@eval_router.post("/token", response_model=EvalTokenResponse, status_code=status.HTTP_201_CREATED)
def create_eval_token(req: EvalTokenRequest, db: Session = Depends(get_db)):
    """
    Create a fresh, isolated evaluation user and return a Bearer JWT token
    that works across the Commerce REST API, Genie Agent, and /mcp endpoint.
    """
    uid = uuid.uuid4().hex[:12]
    email = f"eval-{uid}@twiggy.local"
    default_lat, default_lng = CITY_DEFAULT_COORDS[req.city]

    user = User(
        email=email,
        password_hash=hash_password(uuid.uuid4().hex),
        full_name=f"Eval User {uid}",
        city=req.city,
        address=f"Central {req.city}",
        lat=default_lat,
        lng=default_lng,
        diet=req.diet,
        allergens=req.allergens,
        default_budget_paise=int(round(req.budget * 100)) if req.budget is not None else None,
        is_eval_user=True,
    )
    db.add(user)
    db.flush()
    db.add(Cart(user_id=user.id, version=1))
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email, is_eval=True)
    return EvalTokenResponse(token=token)
