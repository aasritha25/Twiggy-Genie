"""Shopping cart REST endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.commerce import CartItemUpdateRequest, CartModifyRequest
from app.services.cart_service import modify_cart, serialize_cart

cart_router = APIRouter(prefix="/api/cart", tags=["Cart"])


@cart_router.get("")
def get_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize_cart(db, current_user)


@cart_router.post("/items")
def add_or_modify_cart_item(
    req: CartModifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return modify_cart(
            db,
            current_user,
            dish_id=req.dish_id,
            quantity=req.quantity,
            operation=req.operation,
            replace_dish_id=req.replace_dish_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@cart_router.put("/items/{dish_id}")
def update_cart_item_qty(
    dish_id: str,
    req: CartItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return modify_cart(db, current_user, dish_id=dish_id, quantity=req.quantity, operation="set")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@cart_router.delete("/items/{dish_id}")
def remove_cart_item(
    dish_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return modify_cart(db, current_user, dish_id=dish_id, quantity=0, operation="remove")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@cart_router.delete("")
def clear_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return modify_cart(db, current_user, dish_id="", quantity=0, operation="clear")
