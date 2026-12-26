"""Confirmation state machine, replay, expiry, high-value, concurrency, and order lifecycle tests."""

from datetime import datetime, timedelta, timezone
from app.models import Dish, OrderConfirmation, Restaurant
from app.services.geo import is_restaurant_open_now


def _get_safe_open_dish(db_session, city="Bengaluru", veg_type="veg"):
    rests = db_session.query(Restaurant).filter(Restaurant.city == city, Restaurant.is_open.is_(True)).all()
    for r in rests:
        if not is_restaurant_open_now(r.is_open, r.open_hours)[0]:
            continue
        dish = (
            db_session.query(Dish)
            .filter(Dish.restaurant_id == r.id, Dish.veg_type == veg_type)
            .first()
        )
        if dish and not dish.allergens:
            return dish
    raise AssertionError("No safe open dish found")


def test_confirmation_invalidation_replay_expiry_and_cross_user(client, db_session):
    t1 = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    t2 = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    dish = _get_safe_open_dish(db_session)
    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": 1}, headers=h1).status_code == 200

    # Preview
    prev = client.post("/api/orders/preview", json={}, headers=h1).json()
    conf_id = prev["confirmation_id"]

    # Cross-user confirmation rejected
    cross = client.post("/api/orders", json={"confirmation_id": conf_id}, headers=h2)
    assert cross.status_code == 403

    # Modify cart -> invalidates confirmation
    assert client.put(f"/api/cart/items/{dish.id}", json={"quantity": 2}, headers=h1).status_code == 200
    stale = client.post("/api/orders", json={"confirmation_id": conf_id}, headers=h1)
    assert stale.status_code == 400

    # Fresh preview -> expire it manually -> rejected
    prev2 = client.post("/api/orders/preview", json={}, headers=h1).json()
    conf2_id = prev2["confirmation_id"]
    row = db_session.query(OrderConfirmation).filter(OrderConfirmation.id == conf2_id).first()
    row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
    db_session.commit()
    expired = client.post("/api/orders", json={"confirmation_id": conf2_id}, headers=h1)
    assert expired.status_code == 400
    assert "expired" in expired.json()["detail"].lower()

    # Valid preview -> place order -> replay rejected
    prev3 = client.post("/api/orders/preview", json={}, headers=h1).json()
    conf3_id = prev3["confirmation_id"]
    placed = client.post("/api/orders", json={"confirmation_id": conf3_id}, headers=h1)
    assert placed.status_code == 201
    order_id = placed.json()["order_id"]

    replay = client.post("/api/orders", json={"confirmation_id": conf3_id}, headers=h1)
    assert replay.status_code == 400

    # Cross-user order tracking rejected
    assert client.get(f"/api/orders/{order_id}", headers=h2).status_code == 403

    # Cancel eligible PLACED order
    cancelled = client.post(f"/api/orders/{order_id}/cancel", json={"reason": "Changed mind"}, headers=h1)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"


def test_high_value_order_requires_secondary_confirmation(client, db_session):
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    dish = _get_safe_open_dish(db_session)
    qty = max(10, (250000 // dish.price_paise) + 1)
    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": qty}, headers=headers).status_code == 200

    prev = client.post("/api/orders/preview", json={}, headers=headers).json()
    assert prev["requires_high_value_confirm"] is True
    conf_id = prev["confirmation_id"]

    # Attempting to place without secondary high-value confirmation fails
    blocked = client.post("/api/orders", json={"confirmation_id": conf_id}, headers=headers)
    assert blocked.status_code == 400
    assert "HIGH_VALUE_CONFIRMATION_REQUIRED" in blocked.json()["detail"]

    # Record secondary confirmation, then place succeeds
    hv = client.post("/api/orders/confirm-high-value", json={"confirmation_id": conf_id}, headers=headers)
    assert hv.status_code == 200
    assert hv.json()["high_value_confirmed"] is True

    placed = client.post("/api/orders", json={"confirmation_id": conf_id}, headers=headers)
    assert placed.status_code == 201
