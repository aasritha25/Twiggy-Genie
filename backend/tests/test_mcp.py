"""Real MCP Streamable HTTP protocol and tool contract tests."""

from app.models import Dish


def _mcp_rpc(client, method: str, params: dict | None = None, token: str | None = None, req_id: int = 1):
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    payload = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        payload["params"] = params
    return client.post("/mcp/", json=payload, headers=headers)


def test_mcp_requires_bearer_auth(client):
    res = _mcp_rpc(client, "tools/list")
    assert res.status_code == 401


def test_mcp_lists_all_eight_mandatory_tools(client):
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]
    res = _mcp_rpc(client, "tools/list", token=tok)
    assert res.status_code == 200
    tools = {t["name"] for t in res.json()["result"]["tools"]}
    expected = {
        "search_restaurants",
        "get_menu",
        "add_to_cart",
        "view_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
    }
    assert expected.issubset(tools)


def test_direct_mcp_call_blocks_unsafe_dish_bypassing_agent(client, db_session):
    """
    Prove that an unsafe dish (allergen or diet violation) cannot be added
    through a direct MCP add_to_cart call even when the AI agent is bypassed.
    """
    tok = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru"},
    ).json()["token"]

    nonveg_dish = db_session.query(Dish).filter(Dish.veg_type == "nonveg").first()
    res = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "add_to_cart", "arguments": {"dish_id": nonveg_dish.id, "quantity": 1}},
        token=tok,
    )
    assert res.status_code == 200
    body = res.json()["result"]
    assert body.get("isError") is True

    # Also verify peanut dish is blocked
    peanut_dish = None
    for d in db_session.query(Dish).filter(Dish.veg_type == "veg").all():
        if d.allergens and "peanut" in d.allergens:
            peanut_dish = d
            break
    if peanut_dish:
        res_p = _mcp_rpc(
            client,
            "tools/call",
            params={"name": "add_to_cart", "arguments": {"dish_id": peanut_dish.id, "quantity": 1}},
            token=tok,
        )
        assert res_p.status_code == 200
        assert res_p.json()["result"].get("isError") is True


def test_mcp_end_to_end_order_flow(client):
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]

    # 1. search_restaurants
    search = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "search_restaurants", "arguments": {"city": "Bengaluru", "max_price_rupees": 400}},
        token=tok,
        req_id=1,
    )
    assert search.status_code == 200
    search_data = search.json()["result"]["structuredContent"]
    assert search_data["count"] > 0
    dish_id = search_data["restaurants"][0]["matching_dishes"][0]["dish_id"]

    # 2. add_to_cart
    add = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "add_to_cart", "arguments": {"dish_id": dish_id, "quantity": 1}},
        token=tok,
        req_id=2,
    )
    assert add.status_code == 200
    assert add.json()["result"].get("isError") is not True

    # 3. preview_order
    prev = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "preview_order", "arguments": {}},
        token=tok,
        req_id=3,
    )
    assert prev.status_code == 200
    conf_id = prev.json()["result"]["structuredContent"]["confirmation_id"]

    # 4. place_order
    placed = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "place_order", "arguments": {"confirmation_id": conf_id}},
        token=tok,
        req_id=4,
    )
    assert placed.status_code == 200
    order_id = placed.json()["result"]["structuredContent"]["order_id"]

    # 5. track_order
    tracked = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "track_order", "arguments": {"order_id": order_id}},
        token=tok,
        req_id=5,
    )
    assert tracked.status_code == 200
    assert tracked.json()["result"]["structuredContent"]["status"] == "PLACED"


def test_mcp_high_value_order_flow(client):
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]

    search = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "search_restaurants", "arguments": {"city": "Bengaluru", "limit": 5}},
        token=tok,
        req_id=10,
    )
    restaurants = search.json()["result"]["structuredContent"]["restaurants"]
    dish = next(d for r in restaurants for d in r["matching_dishes"])
    qty = max(2, int(2300 // max(1, dish["price_rupees"])) + 1)

    add = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "add_to_cart", "arguments": {"dish_id": dish["dish_id"], "quantity": qty}},
        token=tok,
        req_id=11,
    )
    assert add.status_code == 200

    prev = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "preview_order", "arguments": {}},
        token=tok,
        req_id=12,
    )
    prev_data = prev.json()["result"]["structuredContent"]
    assert prev_data["requires_high_value_confirm"] is True
    conf_id = prev_data["confirmation_id"]

    # Without confirm_high_value=True, MCP place_order must reject
    blocked = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "place_order", "arguments": {"confirmation_id": conf_id}},
        token=tok,
        req_id=13,
    )
    assert blocked.json()["result"].get("isError") is True

    # With confirm_high_value=True, MCP place_order succeeds
    placed = _mcp_rpc(
        client,
        "tools/call",
        params={"name": "place_order", "arguments": {"confirmation_id": conf_id, "confirm_high_value": True}},
        token=tok,
        req_id=14,
    )
    assert placed.status_code == 200
    assert placed.json()["result"].get("isError") is not True
    assert placed.json()["result"]["structuredContent"]["status"] == "PLACED"
