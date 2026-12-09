import httpx
import respx

from conftest import make_trip
from app.services import geocode

NOMINATIM = "https://nominatim.openstreetmap.org/search"


def _hit(name, lat, lon, osm_id=1):
    return {"name": name, "display_name": f"{name}, 부산광역시, 대한민국", "lat": str(lat), "lon": str(lon),
            "osm_type": "node", "osm_id": osm_id, "category": "tourism", "type": "attraction"}


def _clear():
    geocode._cache.clear()
    geocode._last = 0.0


@respx.mock
def test_auto_locate_sets_only_matching_names(client):
    _clear()
    t = make_trip(client)["trip"]
    a = client.post(f"/api/trips/{t['id']}/places", json={"name": "개금밀면 본점", "city": "busan", "category": "FOOD"}).json()["place"]
    b = client.post(f"/api/trips/{t['id']}/places", json={"name": "우리 숙소", "city": "busan", "category": "LODGING"}).json()["place"]

    def answer(request):
        q = request.url.params["q"]
        assert request.url.params["bounded"] == "1"  # always scoped to the place's city
        if q == "개금밀면":
            return httpx.Response(200, json=[_hit("개금밀면", 35.15, 129.02, 7)])
        if "숙소" in q:
            return httpx.Response(200, json=[_hit("해운대 그랜드호텔", 35.16, 129.16)])  # not the same name -> ignored
        return httpx.Response(200, json=[])
    respx.get(NOMINATIM).mock(side_effect=answer)

    r = client.post(f"/api/trips/{t['id']}/places/auto-locate", json={})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [x["id"] for x in body["located"]] == [a["id"]]
    assert [x["id"] for x in body["missing"]] == [b["id"]]
    places = {p["id"]: p for p in client.get(f"/api/trips/{t['id']}/places").json()}
    assert places[a["id"]]["has_location"] and places[a["id"]]["coordinate_source"] == "OSM_NOMINATIM"
    assert places[a["id"]]["osm_ref"] == "node/7"
    assert not places[b["id"]]["has_location"]


@respx.mock
def test_recommendations_add_and_mark_in_trip(client):
    _clear()
    t = make_trip(client)["trip"]
    respx.get(NOMINATIM).mock(return_value=httpx.Response(200, json=[_hit("태종대", 35.05, 129.08, 9)]))
    recs = client.get(f"/api/trips/{t['id']}/recommendations", params={"city": "busan"}).json()["items"]
    assert any(r["key"] == "taejongdae" and r["place_id"] is None for r in recs)
    r = client.post(f"/api/trips/{t['id']}/recommendations/taejongdae")
    assert r.status_code == 201 and r.json()["located"] is True
    assert r.json()["place"]["has_location"]
    again = client.post(f"/api/trips/{t['id']}/recommendations/taejongdae")
    assert again.status_code == 409
    recs = client.get(f"/api/trips/{t['id']}/recommendations").json()["items"]
    assert next(x for x in recs if x["key"] == "taejongdae")["place_id"] == r.json()["place"]["id"]


def test_expense_linked_to_place(client):
    t = make_trip(client)["trip"]
    p = client.post(f"/api/trips/{t['id']}/places", json={"name": "자갈치시장", "city": "busan", "category": "FOOD"}).json()["place"]
    r = client.post(f"/api/trips/{t['id']}/expenses", json={"title": "회", "amount": 40000, "category": "FOOD", "place_id": p["id"]})
    assert r.status_code == 201 and r.json()["place_name"] == "자갈치시장"
    other = make_trip(client)["trip"]  # client now belongs to the new trip
    bad = client.post(f"/api/trips/{other['id']}/expenses", json={"title": "x", "amount": 1000, "place_id": p["id"]})
    assert bad.status_code == 422
