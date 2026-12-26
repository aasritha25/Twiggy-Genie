"""Commerce API, ETA, IST hours, and cart safety tests."""

from datetime import datetime
from app.models import Dish, Restaurant
from app.services.geo import IST, calculate_eta_minutes, is_restaurant_open_now


def test_ist_overnight_opening_hours():
    dt_late = datetime(2026, 12, 24, 23, 30, tzinfo=IST)
    ok, _ = is_restaurant_open_now(True, "18:00-02:00", now_ist=dt_late)
    assert ok is True

    dt_morning = datetime(2026, 12, 24, 9, 0, tzinfo=IST)
    ok_closed, _ = is_restaurant_open_now(True, "18:00-02:00", now_ist=dt_morning)
    assert ok_closed is False

    ok_flag_off, _ = is_restaurant_open_now(False, "10:00-23:00", now_ist=datetime(2026, 12, 24, 14, 0, tzinfo=IST))
    assert ok_flag_off is False


def test_eta_haversine_and_fallback():
    eta, dist, mode = calculate_eta_minutes(15, 12.9716, 77.5946, 13.04221, 77.61355)
    assert mode == "haversine"
    assert dist is not None and dist > 0
    assert eta > 15

    eta_fb, dist_fb, mode_fb = calculate_eta_minutes(15, None, None, 13.0, 77.6)
    assert mode_fb == "fallback"
    assert dist_fb is None
    assert eta_fb == 30


def test_cart_rejects_unsafe_and_closed_dishes(client, db_session):
    tok = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Find a nonveg dish from a currently open restaurant
    open_rests = [
        r for r in db_session.query(Restaurant).filter(Restaurant.is_open.is_(True)).all()
        if is_restaurant_open_now(r.is_open, r.open_hours)[0]
    ]
    open_rest_ids = [r.id for r in open_rests]
    nonveg_dish = (
        db_session.query(Dish)
        .filter(Dish.veg_type == "nonveg", Dish.restaurant_id.in_(open_rest_ids))
        .first()
    )
    res = client.post("/api/cart/items", json={"dish_id": nonveg_dish.id, "quantity": 1}, headers=headers)
    assert res.status_code == 400
    assert "dietary" in res.json()["detail"].lower()

    # Find a closed restaurant dish (is_open == False)
    closed_rest = db_session.query(Restaurant).filter(Restaurant.is_open.is_(False)).first()
    if closed_rest:
        closed_dish = db_session.query(Dish).filter(Dish.restaurant_id == closed_rest.id).first()
        res_closed = client.post("/api/cart/items", json={"dish_id": closed_dish.id, "quantity": 1}, headers=headers)
        assert res_closed.status_code == 400
        assert "closed" in res_closed.json()["detail"].lower()
