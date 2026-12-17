"""Booked lodgings: 쏘타스위트 부산 서면 (12/17–19) and 경주 아벤타 호텔 (12/19–20)

Adds both hotels as 숙소 places and makes them the 출발 숙소 of the days that start there
(부산: the 2nd and 3rd day, 경주: the 4th). A day that already has a lodging keeps it; a hotel
already registered under its name is reused. A trip without dates gets the booked dates (12/17–12/20).
Booking numbers, PINs and the guest name stay out of this file (the repository is public).

Revision ID: 0009
Revises: 0008
"""
import uuid
from datetime import date, datetime, timedelta, timezone

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None

START = date(2026, 12, 17)

BUSAN = {
    "key": "쏘타스위트", "name": "쏘타스위트 부산 서면", "city": "busan",
    # building at 중앙대로 654 (OSM way 1355097573)
    "latitude": 35.1510222, "longitude": 129.0596393, "coordinate_source": "OSM_NOMINATIM", "osm_ref": "way/1355097573",
    "memo": "체크인 12/17(목) 15:00 이후 · 체크아웃 12/19(토) 11:00 전\n"
            "디럭스 퀸 룸 · 더블 침대 1개 · 2인\n"
            "조식 포함: 12/18 · 12/19 (2인)\n"
            "결제 완료 206,198원 (트립닷컴)\n"
            "주소: 부산 부산진구 중앙대로 654 · ☎ 051-817-7707\n"
            "취소: 12/14 이후 환불 불가",
    "days": [2, 3],
}
GYEONGJU = {
    "key": "아벤타", "name": "경주 아벤타 호텔", "city": "gyeongju",
    # 태종로685번길 28 isn't in OSM: across from no. 27/29-1, near 경주고속버스터미널
    "latitude": 35.8406, "longitude": 129.2031, "coordinate_source": "OSM_SEED", "osm_ref": None,
    "memo": "체크인 12/19(토) 16:00~22:00 · 체크아웃 12/20(일) 12:00\n"
            "스탠다드 더블 · 킹 침대 1개 · 2인 · 식사 불포함\n"
            "결제 완료 159,904원 (트립닷컴)\n"
            "주소: 경북 경주시 태종로685번길 28 (경주고속버스터미널 근처) · ☎ 010-3999-3812\n"
            "취소: 12/18 23:59까지 무료, 이후 환불 불가\n"
            "위치는 주소 기준 근사치예요 — 다르면 지도에서 옮겨 주세요",
    "days": [4],
}

_PLACE_COLS = ("id", "trip_id", "name", "city", "category", "latitude", "longitude", "coordinate_source", "osm_ref",
               "provider", "memo", "stay_minutes", "version", "created_at", "updated_at")


def upgrade() -> None:
    conn = op.get_bind()
    now = datetime.now(timezone.utc)
    places = sa.table("places", *(sa.column(c) for c in _PLACE_COLS))

    # the shared trip(s) of this itinerary: 부산 → 부산 → 경주 → 포항
    trips = []
    for t in conn.execute(sa.text("SELECT id, start_date FROM trips ORDER BY created_at")).all():
        cities = list(conn.scalars(sa.text("SELECT primary_city FROM trip_days WHERE trip_id = :t ORDER BY day_number"),
                                   {"t": t.id}))
        if cities[:3] == ["busan", "busan", "gyeongju"]:
            trips.append(t)

    for t in trips:
        if t.start_date is None:
            n = conn.scalar(sa.text("SELECT count(*) FROM trip_days WHERE trip_id = :t"), {"t": t.id})
            conn.execute(sa.text("UPDATE trips SET start_date = :s, end_date = :e, version = version + 1 WHERE id = :t"),
                         {"s": START, "e": START + timedelta(days=n - 1), "t": t.id})
            conn.execute(sa.text("UPDATE trip_days SET travel_date = :s + (day_number - 1) WHERE trip_id = :t"),
                         {"s": START, "t": t.id})
        for h in (BUSAN, GYEONGJU):
            place_id = conn.scalar(sa.text(
                "SELECT id FROM places WHERE trip_id = :t AND replace(name, ' ', '') LIKE :k ORDER BY created_at LIMIT 1"),
                {"t": t.id, "k": f"%{h['key']}%"})
            if place_id is None:
                place_id = uuid.uuid4().hex
                op.bulk_insert(places, [{
                    "id": place_id, "trip_id": t.id, "name": h["name"], "city": h["city"], "category": "LODGING",
                    "latitude": h["latitude"], "longitude": h["longitude"], "coordinate_source": h["coordinate_source"],
                    "osm_ref": h["osm_ref"], "provider": "SEED", "memo": h["memo"], "stay_minutes": 0, "version": 1,
                    "created_at": now, "updated_at": now}])
            conn.execute(sa.text(
                "UPDATE trip_days SET lodging_place_id = :p, version = version + 1 "
                "WHERE trip_id = :t AND lodging_place_id IS NULL AND day_number = ANY(:d)"),
                {"p": place_id, "t": t.id, "d": h["days"]})


def downgrade() -> None:
    pass  # the places belong to the users once added; they can delete them in the app
