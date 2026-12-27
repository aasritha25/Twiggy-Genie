"""Official dataset integrity (120 restaurants, 3,000 dishes) and eval isolation tests."""

from app.models import Dish, Restaurant
from app.seed import seed_database


def test_official_dataset_counts_and_eval_isolation(client, db_session):
    # Verify exact official counts
    official_r = db_session.query(Restaurant).filter(Restaurant.data_source == "official").count()
    official_d = db_session.query(Dish).filter(Dish.data_source == "official").count()
    assert official_r == 120
    assert official_d == 3000

    # Seed supplemental data into the test DB alongside official data
    seed_database(db_session, include_supplemental=True)
    assert db_session.query(Restaurant).filter(Restaurant.data_source == "official").count() == 120
    assert db_session.query(Dish).filter(Dish.data_source == "official").count() == 3000
    supp_r = db_session.query(Restaurant).filter(Restaurant.data_source == "supplemental").first()
    supp_d = db_session.query(Dish).filter(Dish.data_source == "supplemental").first()
    assert supp_r is not None and supp_d is not None

    # Eval user must NOT see or add supplemental restaurants/dishes
    tok = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": supp_r.city},
    ).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}

    res = client.get(f"/api/restaurants?city={supp_r.city}&limit=200&open_only=false", headers=h).json()
    returned_ids = {r["restaurant_id"] for r in res["restaurants"]}
    assert supp_r.id not in returned_ids

    menu_res = client.get(f"/api/restaurants/{supp_r.id}/menu", headers=h)
    assert menu_res.status_code == 404

    cart_res = client.post("/api/cart/items", json={"dish_id": supp_d.id, "quantity": 1}, headers=h)
    assert cart_res.status_code == 400


def test_health_and_agent_runtime_mode_metadata(client):
    health = client.get("/health").json()
    assert health["status"] == "ok"
    assert health["runtime_mode"] in ("gemini", "deterministic_fallback")

    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Delhi"}).json()["token"]
    chat = client.post(
        "/api/agent/chat",
        json={"message": "something nice"},
        headers={"Authorization": f"Bearer {tok}"},
    ).json()
    assert chat["usage"]["mode"] in ("gemini", "deterministic_fallback")
    assert "estimated_cost_usd" in chat["usage"]
