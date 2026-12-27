"""Pydantic schemas for Commerce REST APIs."""

from typing import Optional
from pydantic import BaseModel, Field


class CartModifyRequest(BaseModel):
    dish_id: str = Field(..., min_length=1, max_length=32)
    quantity: int = Field(default=1, ge=0, le=50)
    operation: str = Field(default="add")  # add, set, remove, replace, clear
    replace_dish_id: Optional[str] = None


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class OrderPreviewRequest(BaseModel):
    budget_rupees: Optional[float] = Field(default=None, gt=0)


class HighValueConfirmRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=5)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=5)
    delivery_address: Optional[str] = Field(default=None, max_length=500)
    payment_method: str = Field(default="UPI", max_length=32)
    approve_budget_override: bool = False


class CancelOrderRequest(BaseModel):
    reason: str = Field(default="", max_length=255)
