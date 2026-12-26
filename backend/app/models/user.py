"""User and preference ORM models."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    firebase_uid = Column(String(128), unique=True, nullable=True, index=True)
    email = Column(String(255), unique=True, nullable=True, index=True)
    phone = Column(String(20), unique=True, nullable=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False, default="Twiggy User")
    city = Column(String(64), nullable=False, default="Bengaluru")
    address = Column(String(500), nullable=False, default="")
    address_label = Column(String(32), nullable=False, default="Home")
    house_flat_no = Column(String(120), nullable=False, default="")
    building_name = Column(String(120), nullable=False, default="")
    floor = Column(String(64), nullable=False, default="")
    landmark = Column(String(255), nullable=False, default="")
    street = Column(String(255), nullable=False, default="")
    locality = Column(String(120), nullable=False, default="")
    state = Column(String(120), nullable=False, default="")
    postal_code = Column(String(32), nullable=False, default="")
    country = Column(String(64), nullable=False, default="India")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    location_accuracy_m = Column(Float, nullable=True)
    location_timestamp = Column(DateTime(timezone=True), nullable=True)
    location_confirmed = Column(Boolean, nullable=False, default=False)
    profile_completed = Column(Boolean, nullable=False, default=False)
    diet = Column(String(32), nullable=False, default="veg")
    allergens = Column(JSON, nullable=False, default=list)
    default_budget_paise = Column(Integer, nullable=True)
    is_eval_user = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)

    cart = relationship("Cart", back_populates="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    preference = relationship("UserPreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    chat_sessions = relationship("ChatSession", back_populates="user", cascade="all, delete-orphan")
    saved_addresses = relationship("SavedAddress", back_populates="user", cascade="all, delete-orphan")


class SavedAddress(Base):
    __tablename__ = "saved_addresses"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(32), nullable=False, default="Home")
    formatted_address = Column(String(500), nullable=False, default="")
    house_flat_no = Column(String(120), nullable=False, default="")
    building_name = Column(String(120), nullable=False, default="")
    floor = Column(String(64), nullable=False, default="")
    landmark = Column(String(255), nullable=False, default="")
    street = Column(String(255), nullable=False, default="")
    locality = Column(String(120), nullable=False, default="")
    city = Column(String(64), nullable=False, default="")
    state = Column(String(120), nullable=False, default="")
    postal_code = Column(String(32), nullable=False, default="")
    country = Column(String(64), nullable=False, default="India")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    is_default = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)

    user = relationship("User", back_populates="saved_addresses")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    favorite_cuisines = Column(JSON, nullable=False, default=dict)
    favorite_restaurants = Column(JSON, nullable=False, default=dict)
    favorite_dishes = Column(JSON, nullable=False, default=dict)
    preferred_spice_level = Column(Integer, nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)

    user = relationship("User", back_populates="preference")


class EmailOTP(Base):
    __tablename__ = "email_otps"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), nullable=False, index=True)
    otp_hash = Column(String(128), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
