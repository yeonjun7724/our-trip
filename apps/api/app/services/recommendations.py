"""Hand-picked sights per city for the "추천 명소" list.

Only names, a one-line reason and a tip live here. Positions are looked up in OSM (Nominatim)
when a person adds one, so no coordinate is hard-coded.
"""
from __future__ import annotations

RECS: dict[str, list[dict]] = {
    "busan": [
        {"key": "haeundae", "name": "해운대해수욕장", "category": "ATTRACTION", "area": "해운대",
         "why": "부산 하면 떠오르는 바다. 백사장 산책만으로도 좋아요.", "tip": "해 질 무렵 동백섬까지 걸어 보세요.", "when": "오후~저녁"},
        {"key": "gwangalli", "name": "광안리해수욕장", "category": "ATTRACTION", "area": "수영",
         "why": "광안대교 야경이 정면으로 보이는 해변.", "tip": "토요일 밤엔 드론쇼가 열릴 때가 많아요.", "when": "밤"},
        {"key": "bluelinepark", "name": "해운대 블루라인파크", "category": "ATTRACTION", "area": "해운대·송정",
         "why": "바다 바로 옆을 달리는 해변열차·스카이캡슐.", "tip": "스카이캡슐은 미리 예약해야 해요.", "when": "오전"},
        {"key": "cheongsapo", "name": "청사포 다릿돌전망대", "category": "ATTRACTION", "area": "해운대",
         "why": "바다 위로 뻗은 투명 전망대.", "tip": "블루라인파크 청사포 정거장에서 내리면 가까워요.", "when": "오전~오후"},
        {"key": "yonggungsa", "name": "해동용궁사", "category": "ATTRACTION", "area": "기장",
         "why": "바닷가 바위 위에 지은 절. 풍경이 압도적이에요.", "tip": "주말엔 붐벼요. 아침 일찍 가는 게 좋아요.", "when": "오전"},
        {"key": "gamcheon", "name": "감천문화마을", "category": "ATTRACTION", "area": "사하",
         "why": "알록달록한 계단식 마을, 골목 사진 명소.", "tip": "언덕길이라 편한 신발 필수.", "when": "오전~오후"},
        {"key": "huinnyeoul", "name": "흰여울문화마을", "category": "ATTRACTION", "area": "영도",
         "why": "절벽 위 하얀 집들과 바다 산책로.", "tip": "해안 터널 포토존은 줄이 생겨요.", "when": "오후"},
        {"key": "taejongdae", "name": "태종대", "category": "ATTRACTION", "area": "영도",
         "why": "기암절벽과 등대가 있는 바다 공원.", "tip": "다누비 열차를 타면 편하게 한 바퀴 돌아요.", "when": "오전~오후"},
        {"key": "oryukdo", "name": "오륙도 스카이워크", "category": "ATTRACTION", "area": "남구",
         "why": "유리 바닥 아래로 바다가 보이는 전망대.", "tip": "이기대 해안산책로와 이어서 걷기 좋아요.", "when": "오전"},
        {"key": "igidae", "name": "이기대 해안산책로", "category": "ATTRACTION", "area": "남구",
         "why": "광안대교를 바라보며 걷는 해안 절벽길.", "tip": "오륙도에서 출발해 광안리 방향으로 걸으면 편해요.", "when": "오전~오후"},
        {"key": "songdo", "name": "송도해상케이블카", "category": "ATTRACTION", "area": "서구",
         "why": "바다 위를 건너는 케이블카.", "tip": "크리스탈 캐빈은 바닥이 투명해요.", "when": "오후"},
        {"key": "jagalchi", "name": "자갈치시장", "category": "FOOD", "area": "중구",
         "why": "부산 대표 수산시장. 회·조개구이를 바로 먹어요.", "tip": "남포동·국제시장과 묶어서 다니기 좋아요.", "when": "점심~저녁"},
        {"key": "gukje", "name": "국제시장", "category": "SHOPPING", "area": "중구",
         "why": "먹거리 골목과 오래된 시장 구경.", "tip": "건너편 BIFF광장 씨앗호떡도 꼭.", "when": "오후"},
        {"key": "kkangtong", "name": "부평깡통시장", "category": "FOOD", "area": "중구",
         "why": "저녁엔 야시장이 열리는 먹거리 시장.", "tip": "야시장은 저녁 7시 이후가 활기차요.", "when": "저녁"},
        {"key": "busantower", "name": "부산타워", "category": "ATTRACTION", "area": "중구 용두산공원",
         "why": "원도심과 항구가 한눈에 보이는 전망대.", "tip": "남포동에서 에스컬레이터로 금방 올라가요.", "when": "저녁"},
        {"key": "jeonpo", "name": "전포카페거리", "category": "CAFE", "area": "서면",
         "why": "개성 있는 카페가 모인 골목.", "tip": "서면역에서 걸어갈 수 있어요.", "when": "오후"},
        {"key": "haeridan", "name": "해리단길", "category": "CAFE", "area": "해운대",
         "why": "옛 해운대역 뒤편의 아기자기한 골목.", "tip": "해운대 해변과 묶어서 다니기 좋아요.", "when": "오후"},
        {"key": "dadaepo", "name": "다대포해수욕장", "category": "ATTRACTION", "area": "사하",
         "why": "부산 최고의 일몰 명소.", "tip": "썰물 때 갯벌 반영 사진이 예뻐요.", "when": "해질녘"},
        {"key": "cheongsapo_village", "name": "청사포", "category": "FOOD", "area": "해운대",
         "why": "조개구이·장어구이 가게가 모인 작은 포구.", "tip": "쌍둥이 등대가 포토존이에요.", "when": "저녁"},
        {"key": "museum", "name": "국립해양박물관", "category": "ATTRACTION", "area": "영도",
         "why": "무료로 즐기는 대형 해양 박물관.", "tip": "비 오는 날 대안으로 좋아요.", "when": "언제든"},
    ],
}
