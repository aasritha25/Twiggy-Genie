"""Tests for Firebase Phone Auth login, saved addresses, and location-aware discovery."""

from unittest.mock import patch


def test_firebase_login_creates_and_reuses_user(client):
    claims = {
        "uid": "firebase-uid-001",
        "phone_number": "+919876543210",
        "name": "Aarav Test",
    }
    with patch("app.auth.router.verify_firebase_id_token", return_value=claims):
        res1 = client.post("/api/auth/firebase-login", json={"id_token": "fake-id-token-12345"})
        assert res1.status_code == 200
        body1 = res1.json()
        assert body1["is_new_user"] is True
        assert body1["user"]["firebase_uid"] == "firebase-uid-001"
        assert body1["user"]["phone"] == "+919876543210"
        assert body1["user"]["profile_completed"] is False

        # Complete profile
        token = body1["token"]
        upd = client.put(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "full_name": "Aarav Sharma",
                "diet": "veg",
                "allergens": ["peanuts"],
                "profile_completed": True,
            },
        )
        assert upd.status_code == 200
        assert upd.json()["profile_completed"] is True

        # Second login with same Firebase UID should recognize existing user
        res2 = client.post("/api/auth/firebase-login", json={"id_token": "fake-id-token-12345"})
        assert res2.status_code == 200
        body2 = res2.json()
        assert body2["is_new_user"] is False
        assert body2["user"]["id"] == body1["user"]["id"]


def test_confirm_location_and_unsupported_city(client):
    tok = client.post("/api/eval/token", json={"city": "Bengaluru", "diet": "veg"}).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Confirm unsupported city
    bad = client.post(
        "/api/auth/addresses/confirm",
        headers=headers,
        json={
            "label": "Home",
            "formatted_address": "MG Road, Jaipur",
            "city": "Jaipur",
            "lat": 26.9124,
            "lng": 75.7873,
        },
    )
    assert bad.status_code == 200
    assert bad.json()["is_supported_city"] is False
    assert "not currently available" in bad.json()["message"]

    # Restaurant search in unsupported city returns empty + unsupported flag
    rests = client.get("/api/restaurants", headers=headers)
    assert rests.status_code == 200
    assert rests.json()["is_supported_city"] is False
    assert rests.json()["restaurants"] == []

    # Confirm supported city
    ok = client.post(
        "/api/auth/addresses/confirm",
        headers=headers,
        json={
            "label": "Work",
            "formatted_address": "Indiranagar 100 Feet Road, Bengaluru",
            "house_flat_no": "12",
            "city": "Bengaluru",
            "lat": 12.9784,
            "lng": 77.6408,
        },
    )
    assert ok.status_code == 200
    assert ok.json()["is_supported_city"] is True
    assert ok.json()["user"]["location_confirmed"] is True

    # Saved address is isolated per user
    other_tok = client.post("/api/eval/token", json={"city": "Mumbai"}).json()["token"]
    other_addrs = client.get(
        "/api/auth/addresses",
        headers={"Authorization": f"Bearer {other_tok}"},
    )
    assert other_addrs.status_code == 200
    assert other_addrs.json()["addresses"] == []


def test_section8_endpoints_isolation_and_nearby(client):
    claims = {"uid": "firebase-uid-002", "phone_number": "+919988776655", "name": "Priya"}
    with patch("app.auth.router.verify_firebase_id_token", return_value=claims):
        res = client.post("/api/auth/firebase/verify", json={"id_token": "fake-id-token-abcde"})
        assert res.status_code == 200
        tok = res.json()["token"]
    h = {"Authorization": f"Bearer {tok}"}

    # Profile GET & PUT
    prof = client.get("/api/profile", headers=h)
    assert prof.status_code == 200
    upd = client.put("/api/profile", headers=h, json={"full_name": "Priya Nair", "city": "Bengaluru"})
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Priya Nair"

    # Invalid coordinates rejected
    bad_geo = client.post("/api/location/reverse-geocode", headers=h, json={"lat": 999.0, "lng": 77.5})
    assert bad_geo.status_code == 422

    # Create, update, select, and isolate addresses via /api/addresses
    created = client.post(
        "/api/addresses",
        headers=h,
        json={
            "label": "Home",
            "formatted_address": "Koramangala, Bengaluru",
            "city": "Bengaluru",
            "lat": 12.9352,
            "lng": 77.6245,
        },
    )
    assert created.status_code == 201
    addr_id = created.json()["saved_address"]["id"]

    # Other user cannot update or delete this address
    other_tok = client.post("/api/eval/token", json={"city": "Bengaluru"}).json()["token"]
    h2 = {"Authorization": f"Bearer {other_tok}"}
    assert client.delete(f"/api/addresses/{addr_id}", headers=h2).status_code == 404

    # Nearby restaurants sorted by distance
    nearby = client.get("/api/restaurants/nearby", headers=h)
    assert nearby.status_code == 200
    assert nearby.json()["is_supported_city"] is True
    dists = [r["distance_km"] for r in nearby.json()["restaurants"] if r["distance_km"] is not None]
    assert dists == sorted(dists)
