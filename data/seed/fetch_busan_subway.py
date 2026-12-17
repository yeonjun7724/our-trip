"""Fetch Busan urban rail lines (route relations) from OSM Overpass and write a compact GeoJSON.

usage: python -I subway.py OUT.geojson
"""
import json
import sys
import time
import urllib.parse
import urllib.request

HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
         "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
BBOX = "34.95,128.75,35.45,129.35"  # 부산 + 김해 + 동해선(일광·태화강 방면 일부)
Q = f"""[out:json][timeout:120];
rel["type"="route"]["route"~"^(subway|light_rail|train)$"]({BBOX})->.r;
.r out body;
way(r.r);
out geom;
node(r.r)["railway"="station"];
out;
node(r.r)["public_transport"="stop_position"];
out;
"""

# official line colours (fallback when the relation has no colour tag)
COLORS = [("1호선", "#F06A00"), ("2호선", "#81BF48"), ("3호선", "#BB8C00"), ("4호선", "#217DCB"),
          ("김해", "#8652A1"), ("동해", "#0054A6")]


def fetch():
    for attempt in range(6):
        host = HOSTS[attempt % len(HOSTS)]
        try:
            req = urllib.request.Request(host, data=urllib.parse.urlencode({"data": Q}).encode(),
                                         headers={"User-Agent": "our-trip-dev/1.0"})
            return json.load(urllib.request.urlopen(req, timeout=180))
        except Exception as e:  # flaky public servers
            print("retry", host, e, file=sys.stderr)
            time.sleep(8)
    raise SystemExit("overpass unavailable")


def main(out):
    data = fetch()
    els = data["elements"]
    ways = {e["id"]: e for e in els if e["type"] == "way"}
    nodes = {e["id"]: e for e in els if e["type"] == "node"}
    lines: dict[str, dict] = {}
    for r in (e for e in els if e["type"] == "relation"):
        t = r.get("tags", {})
        name = t.get("name:ko") or t.get("name") or ""
        ref = t.get("ref", "")
        label = None
        for key, col in COLORS:
            if key in name or key in ref or (key[0].isdigit() and ref == key[0]):
                label = key
                color = t.get("colour") or col
                break
        if label is None:
            continue  # KTX/일반열차 등 — 도시철도만
        ln = lines.setdefault(label, {"color": color, "ways": set(), "stations": {}})
        for m in r.get("members", []):
            if m["type"] == "way" and m["ref"] in ways and m.get("role", "") in ("", "forward", "backward"):
                ln["ways"].add(m["ref"])
            if m["type"] == "node" and m["ref"] in nodes:
                n = nodes[m["ref"]]
                nm = n.get("tags", {}).get("name:ko") or n.get("tags", {}).get("name")
                if nm:
                    nm = nm.split("(")[0].strip()
                    if not nm.endswith("역"):
                        nm += "역"
                    ln["stations"].setdefault(nm, (round(n["lon"], 5), round(n["lat"], 5)))
    feats = []
    nice = {"1호선": "1호선", "2호선": "2호선", "3호선": "3호선", "4호선": "4호선", "김해": "부산김해경전철", "동해": "동해선"}
    for label, ln in lines.items():
        coords = [[[round(p["lon"], 5), round(p["lat"], 5)] for p in ways[w]["geometry"]] for w in sorted(ln["ways"])]
        feats.append({"type": "Feature", "properties": {"kind": "line", "line": nice[label], "color": ln["color"]},
                      "geometry": {"type": "MultiLineString", "coordinates": coords}})
    seen: dict[str, dict] = {}
    for label, ln in lines.items():
        for nm, (lon, lat) in ln["stations"].items():
            s = seen.get(nm)
            if s:  # 환승역: keep one dot, remember every line
                if nice[label] not in s["properties"]["lines"]:
                    s["properties"]["lines"].append(nice[label])
                    s["properties"]["transfer"] = True
                continue
            seen[nm] = {"type": "Feature", "properties": {"kind": "station", "name": nm, "color": ln["color"],
                                                          "lines": [nice[label]], "transfer": False},
                        "geometry": {"type": "Point", "coordinates": [lon, lat]}}
    feats += list(seen.values())
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False, separators=(",", ":"))
    for label, ln in lines.items():
        print(nice[label], ln["color"], len(ln["ways"]), "ways", len(ln["stations"]), "stations")


if __name__ == "__main__":
    main(sys.argv[1])
