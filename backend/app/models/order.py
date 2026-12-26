"""Order, OrderItem, and OrderEvent ORM models."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Order(Base):
    __tablename__ = "orders"

    id = Column(String(36), primary_key=True, default=lambda: f"ORD-{uuid.uuid4().hex[:10].upper()}")
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id"), nullable=False, index=True)
    confirmation_id = Column(String(64), unique=True, nullable=False)
    status = Column(String(32), nullable=False, default="PLACED", index=True)
    subtotal_paise = Column(Integer, nullable=False)
    delivery_fee_paise = Column(Integer, nullable=False)
    taxes_paise = Column(Integer, nullable=False)
    total_paise = Column(Integer, nullable=False)
    estimated_eta_minutes = Column(Integer, nullable=False)
    distance_km = Column(Float, nullable=True)
    payment_method = Column(String(32), nullable=False, default="UPI")
    delivery_address = Column(String(500), nullable=False, default="")
    delivery_address_snapshot = Column(JSON, nullable=True)
    city = Column(String(64), nullable=False, default="Bengaluru")
    placed_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)

    user = relationship("User", back_populates="orders")
    restaurant = relationship("Restaurant")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    events = relationship("OrderEvent", back_populates="order", cascade="all, delete-orphan", order_by="OrderEvent.created_at")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, autoincrement=True)
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    dish_id = Column(String(16), ForeignKey("dishes.id"), nullable=False)
    dish_name = Column(String(200), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_price_paise = Column(Integer, nullable=False)

    order = relationship("Order", back_populates="items")


class OrderEvent(Base):
    __tablename__ = "order_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), nullable=False)
    note = Column(String(255), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)

    order = relationship("Order", back_populates="events")
