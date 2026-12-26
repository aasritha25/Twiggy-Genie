"""Authentication, profile, user isolation, and eval token tests."""


def test_register_login_and_profile(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "asha@example.com",
            "password": "password123",
            "full_name": "Asha Rao",
            "city": "Bengaluru",
            "diet": "veg",
            "allergens": ["peanuts", "Cashew"],
            "default_budget": 450,
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["user"]["diet"] == "veg"
    assert data["user"]["allergens"] == ["peanut", "tree_nut"]
    token = data["token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "asha@example.com"

    login = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "password123"},
    )
    assert login.status_code == 200
    assert login.json()["token"]


def test_register_with_phone_and_login_by_name_and_identifier(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Ravi Kumar",
            "email": "ravi@example.com",
            "phone": "9876543210",
            "city": "Hyderabad",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["phone"] == "9876543210"
    assert reg.json()["user"]["diet"] == "nonveg"

    # Login with name + mobile number
    login_phone = client.post(
        "/api/auth/login",
        json={"full_name": "Ravi Kumar", "identifier": "9876543210"},
    )
    assert login_phone.status_code == 200
    assert login_phone.json()["token"]

    # Login with name + email
    login_email = client.post(
        "/api/auth/login",
        json={"full_name": "ravi kumar", "identifier": "ravi@example.com"},
    )
    assert login_email.status_code == 200
    assert login_email.json()["token"]


def test_eval_token_creates_isolated_users(client):
    r1 = client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": ["peanuts"], "city": "Hyderabad", "budget": 500},
    )
    r2 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["dairy"], "city": "Hyderabad", "budget": 500},
    )
    assert r1.status_code == 201
    assert r2.status_code == 201
    t1 = r1.json()["token"]
    t2 = r2.json()["token"]
    assert t1 != t2

    u1 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {t1}"}).json()
    u2 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {t2}"}).json()
    assert u1["id"] != u2["id"]
    assert u1["diet"] == "jain"
    assert u1["allergens"] == ["peanut"]
    assert u2["diet"] == "veg"
    assert u2["allergens"] == ["dairy"]


def test_eval_token_rejects_invalid_diet_or_city(client):
    bad_diet = client.post(
        "/api/eval/token",
        json={"diet": "keto", "allergens": [], "city": "Hyderabad", "budget": 500},
    )
    assert bad_diet.status_code == 422

    bad_city = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Atlantis", "budget": 500},
    )
    assert bad_city.status_code == 422
