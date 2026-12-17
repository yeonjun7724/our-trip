from app.config import get_settings


def test_open_map_pick_name_and_shared_trip(app, client, client2, monkeypatch):
    from fastapi.testclient import TestClient
    info = client.get("/api/bootstrap").json()
    assert info["access_code_required"] is False
    base_members = len(info["members"])
    r = client.post("/api/bootstrap", json={"nickname": "연준"})
    assert r.status_code == 200
    trip_id = r.json()["trip_id"]
    # second phone joins the same shared trip
    r2 = client2.post("/api/bootstrap", json={"nickname": "민수"})
    assert r2.json()["trip_id"] == trip_id
    assert len(client.get(f"/api/trips/{trip_id}").json()["members"]) == base_members + 2
    # seeded once, shared
    assert len(client2.get(f"/api/trips/{trip_id}/places").json()) >= 42
    # third device picks an existing name instead of duplicating
    with TestClient(app) as c3:
        mid = r2.json()["member"]["id"]
        assert c3.post("/api/bootstrap", json={"member_id": mid}).json()["member"]["nickname"] == "민수"
    assert client.get("/api/bootstrap").json()["members"][-1]["nickname"] == "민수"
    # no name at all → the shared traveller (oldest member), not a new one
    shared = client.post("/api/bootstrap", json={}).json()["member"]
    assert shared["id"] == client.get("/api/bootstrap").json()["members"][0]["id"]


def test_no_login_uses_shared_traveller(app):
    from fastapi.testclient import TestClient
    with TestClient(app) as a, TestClient(app) as b:
        ma, mb = a.get("/api/me").json(), b.get("/api/me").json()
        assert ma["authenticated"] and ma["member"]["id"] == mb["member"]["id"]
        tid = ma["trip_id"]
        assert len(a.get(f"/api/trips/{tid}/places").json()) >= 42
        r = a.post(f"/api/trips/{tid}/expenses", json={"title": "밀면", "amount": 9000, "category": "FOOD"})
        assert r.status_code == 201
        assert b.get(f"/api/trips/{tid}/expenses").json()["total"] == 9000


def test_access_code_still_gates_anonymous(app, monkeypatch):
    from fastapi.testclient import TestClient
    monkeypatch.setenv("ACCESS_CODE", "busan2026")
    get_settings.cache_clear()
    try:
        with TestClient(app) as c:
            assert c.get("/api/me").json()["authenticated"] is False
            assert c.post("/api/bootstrap", json={}).status_code == 403
            assert c.post("/api/bootstrap", json={"access_code": "busan2026"}).status_code == 200
            assert c.get("/api/me").json()["authenticated"] is True
    finally:
        monkeypatch.delenv("ACCESS_CODE")
        get_settings.cache_clear()


def test_access_code(client, monkeypatch):
    monkeypatch.setenv("ACCESS_CODE", "busan2026")
    get_settings.cache_clear()
    assert client.get("/api/bootstrap").json()["access_code_required"] is True
    assert client.post("/api/bootstrap", json={"nickname": "x"}).status_code == 403
    assert client.post("/api/bootstrap", json={"nickname": "x", "access_code": "busan2026"}).status_code == 200
