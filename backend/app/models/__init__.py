"""Export all ORM models for SQLAlchemy metadata discovery and Alembic."""

from app.models.user import EmailOTP, SavedAddress, User, UserPreference
from app.models.restaurant import Restaurant, Dish
from app.models.cart import Cart, CartItem, OrderConfirmation
from app.models.order import Order, OrderItem, OrderEvent
from app.models.chat import ChatSession, ChatMessage

__all__ = [
    "User",
    "SavedAddress",
    "UserPreference",
    "EmailOTP",
    "Restaurant",
    "Dish",
    "Cart",
    "CartItem",
    "OrderConfirmation",
    "Order",
    "OrderItem",
    "OrderEvent",
    "ChatSession",
    "ChatMessage",
]
