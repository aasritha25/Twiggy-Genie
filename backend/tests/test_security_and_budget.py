"""Comprehensive security, budget, concurrency, and Genie confirmation tests."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import jwt

from app.agent.genie import _execute_mcp_tool, is_explicit_confirmation, run_genie_turn
from app.config import get_settings
from app.models import Dish, Restaurant, User
from app.services.geo import is_restaurant_open_now


def _pick_open_dish(db_session, *, max_price_paise=40000, min_price_paise=5000):
    for r in db_session.query(Restaurant).filter(Restaurant.is_open.is_(True)).all():
        if not is_restaurant_open_now(r.is_open, r.open_hours)[0]:
            continue
        d = (
            db_session.query(Dish)
            .filter(
                Dish.restaurant_id == r.id,
                Dish.veg_type == "veg",
                Dish.price_paise >= min_price_paise,
                Dish.price_paise <= max_price_paise,
            )
            .first()
        )
        if d and not d.allergens:
            return r, d
    raise AssertionError("No suitable open veg dish found")


def test_invalid_and_expired_jwt_rejected(client):
    # Garbage JWT
    r1 = client.get("/api/cart", headers={"Authorization": "Bearer not.a.jwt"})
    assert r1.status_code == 401

    # Expired JWT
    settings = get_settings()
    expired_tok = jwt.encode(
        {
            "sub": "fake-user-id",
            "email": "expired@example.com",
            "is_eval": False,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    r2 = client.get("/api/cart", headers={"Authorization": f"Bearer {expired_tok}"})
    assert r2.status_code == 401
    r3 = client.post(
        "/mcp/",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        headers={"Authorization": f"Bearer {expired_tok}"},
    )
    assert r3.status_code == 401


def test_cross_user_cart_and_order_isolation(client, db_session):
    t1 = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    t2 = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    rest, dish = _pick_open_dish(db_session)
    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": 1}, headers=h1).status_code == 200

    # User 2's cart must remain empty
    c2 = client.get("/api/cart", headers=h2).json()
    assert c2["items"] == []

    # User 1 places order
    prev = client.post("/api/orders/preview", json={}, headers=h1).json()
    order = client.post("/api/orders", json={"confirmation_id": prev["confirmation_id"]}, headers=h1).json()
    oid = order["order_id"]

    # User 2 cannot track or cancel User 1's order
    assert client.get(f"/api/orders/{oid}", headers=h2).status_code == 403
    assert client.post(f"/api/orders/{oid}/cancel", json={"reason": "hijack"}, headers=h2).status_code == 403


def test_strict_budget_enforcement_and_make_it_two(client, db_session):
    rest, dish = _pick_open_dish(db_session, min_price_paise=18000, max_price_paise=26000)
    # Budget slightly above 1x total (dish + 5% GST + 29 delivery), but well below 2x
    budget_rs = round((dish.price_paise * 1.05 + 2900) / 100.0 + 15.0, 2)
    tok = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": rest.city, "budget": budget_rs},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Add 1x dish
    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": 1}, headers=headers).status_code == 200

    # Multi-turn Genie: "make it two" -> must warn about budget violation and NOT place order
    res = client.post("/api/agent/chat", json={"message": "make it two"}, headers=headers).json()
    assert res["order"] is None
    assert "budget" in res["reply"].lower() or "exceed" in res["reply"].lower()
    assert res["preview"] is not None
    assert res["preview"]["within_budget"] is False

    # Direct checkout without approve_budget_override must be rejected
    conf_id = res["preview"]["confirmation_id"]
    blocked = client.post("/api/orders", json={"confirmation_id": conf_id}, headers=headers)
    assert blocked.status_code == 400
    assert "BUDGET_EXCEEDED" in blocked.json()["detail"]

    # With explicit approval, order succeeds
    approved = client.post(
        "/api/orders",
        json={"confirmation_id": conf_id, "approve_budget_override": True},
        headers=headers,
    )
    assert approved.status_code == 201


def test_ambiguous_confirmation_and_same_turn_guard(client, db_session):
    assert is_explicit_confirmation("Yes, but don't order yet.") is False
    assert is_explicit_confirmation("Ok hold on, wait") is False
    assert is_explicit_confirmation("abhi nahi, mat karo") is False
    assert is_explicit_confirmation("Yes, place my order") is True

    rest, dish = _pick_open_dish(db_session)
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": rest.city}).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": 1}, headers=headers).status_code == 200
    prev = client.post("/api/orders/preview", json={}, headers=headers).json()

    # Ambiguous confirmation must NOT place order
    chat_res = client.post(
        "/api/agent/chat",
        json={"message": "Yes, but don't order yet."},
        headers=headers,
    ).json()
    assert chat_res["order"] is None

    # Same-turn preview + place guard
    user = db_session.query(User).filter(User.city == rest.city, User.is_eval_user.is_(True)).order_by(User.created_at.desc()).first()
    st, err_obj = _execute_mcp_tool(
        db_session,
        user,
        "place_order",
        {"confirmation_id": prev["confirmation_id"]},
        user_confirmed=True,
        confirm_high_value=False,
        preview_created_this_turn=True,
    )
    assert st == "error"
    assert "CONFIRMATION_REQUIRED" in err_obj["error"]


def test_simultaneous_order_placement_atomic(client, db_session):
    rest, dish = _pick_open_dish(db_session)
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": rest.city}).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    assert client.post("/api/cart/items", json={"dish_id": dish.id, "quantity": 1}, headers=headers).status_code == 200
    prev = client.post("/api/orders/preview", json={}, headers=headers).json()
    conf_id = prev["confirmation_id"]

    def _submit():
        return client.post("/api/orders", json={"confirmation_id": conf_id}, headers=headers).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(lambda _: _submit(), range(2)))

    assert sorted(statuses) == [201, 400]
