import { useEffect, useRef } from "react";
import maplibregl, { type Map as MLMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// Base map: OpenFreeMap vector tiles (OpenMapTiles schema, OSM data — free, no key) restyled with a warm,
// Naver-like palette and Korean labels. If the vector style can't load, fall back to OSM standard raster tiles.
const VECTOR_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19, attribution: OSM_ATTR } },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

const C = {
  land: "#F7F6F2", residential: "#F1EFEA", park: "#CFEBC2", wood: "#C3E3B3", sand: "#F6EBC8", water: "#A9D5F6", waterLine: "#8EC5EE",
  building: "#E8E5DF", buildingLine: "#DCD7CF", minor: "#FFFFFF", minorCase: "#E1DCD3", secondary: "#FFFFFF", secondaryCase: "#D5CEC2",
  primary: "#FFF1B8", primaryCase: "#EDC55B", motorway: "#FFD27F", motorwayCase: "#E59E3A", rail: "#B7B7BD", path: "#E3DDD2",
  text: "#333D4B", textSoft: "#6B7684", halo: "#FFFFFF", waterText: "#3E7FB8", school: "#F3EDE1", hospital: "#FBE7E7",
};
type Layer = maplibregl.LayerSpecification & { paint?: Record<string, unknown>; layout?: Record<string, unknown> };

/** Repaint the liberty style: flat 2D, soft colours, Korean names first. Data and sources are unchanged. */
function naverish(_prev: maplibregl.StyleSpecification | undefined, next: maplibregl.StyleSpecification): maplibregl.StyleSpecification {
  const ko = ["coalesce", ["get", "name:ko"], ["get", "name"]] as maplibregl.ExpressionSpecification;
  const layers = (next.layers as Layer[]).filter((l) => l.type !== "fill-extrusion" && l.id !== "natural_earth" && l.type !== "hillshade");
  const paint = (l: Layer, p: Record<string, unknown>) => { l.paint = { ...(l.paint ?? {}), ...p }; };
  for (const l of layers) {
    const id = l.id;
    if (id === "background") paint(l, { "background-color": C.land });
    else if (id === "water") paint(l, { "fill-color": C.water });
    else if (l.type === "line" && id.startsWith("waterway")) paint(l, { "line-color": C.waterLine });
    else if (id === "park") paint(l, { "fill-color": C.park, "fill-opacity": 0.9 });
    else if (id === "park_outline") paint(l, { "line-color": "#B5DDA4", "line-opacity": 0.6 });
    else if (id === "landcover_wood") paint(l, { "fill-color": C.wood, "fill-opacity": 0.7 });
    else if (id === "landcover_grass") paint(l, { "fill-color": C.park, "fill-opacity": 0.7 });
    else if (id === "landcover_sand") paint(l, { "fill-color": C.sand });
    else if (id === "landuse_residential") paint(l, { "fill-color": C.residential, "fill-opacity": 0.8 });
    else if (id === "landuse_school") paint(l, { "fill-color": C.school });
    else if (id === "landuse_hospital") paint(l, { "fill-color": C.hospital });
    else if (id === "building") paint(l, { "fill-color": C.building, "fill-outline-color": C.buildingLine });
    else if (l.type === "line" && /motorway/.test(id)) paint(l, { "line-color": id.includes("casing") ? C.motorwayCase : C.motorway });
    else if (l.type === "line" && /trunk_primary/.test(id)) paint(l, { "line-color": id.includes("casing") ? C.primaryCase : C.primary });
    else if (l.type === "line" && /secondary_tertiary/.test(id)) paint(l, { "line-color": id.includes("casing") ? C.secondaryCase : C.secondary });
    else if (l.type === "line" && /(minor|street|link|service_track)/.test(id)) paint(l, { "line-color": id.includes("casing") ? C.minorCase : C.minor });
    else if (l.type === "line" && /path_pedestrian/.test(id)) paint(l, { "line-color": C.path });
    else if (l.type === "line" && /rail/.test(id)) paint(l, { "line-color": C.rail });
    if (l.type === "symbol" && l.layout?.["text-field"]) {
      if (!/shield|one_way/.test(id)) l.layout = { ...l.layout, "text-field": ko };
      const water = id.startsWith("water");
      paint(l, { "text-color": water ? C.waterText : /^label_(city|town|state)/.test(id) ? C.text : id.startsWith("poi") ? C.textSoft : C.text,
        "text-halo-color": C.halo, "text-halo-width": 1.6, "text-halo-blur": 0.2 });
    }
  }
  return { ...next, layers };
}
/** 부산 도시철도 노선도 (1~4호선 · 동해선 · 부산김해경전철, OSM 노선 — data/seed/fetch_busan_subway.py).
 * Drawn under the place labels and our own route lines, like the subway layer on 네이버 지도. */
const SUBWAY_URL = `${import.meta.env.BASE_URL}data/busan-subway.geojson`;
function addSubway(m: MLMap) {
  if (m.getSource("subway")) return;
  const style = m.getStyle();
  const below = style.layers?.find((l) => l.type === "symbol")?.id; // under every label
  m.addSource("subway", { type: "geojson", data: SUBWAY_URL });
  const isLine = ["==", ["get", "kind"], "line"] as maplibregl.FilterSpecification;
  const isStation = ["==", ["get", "kind"], "station"] as maplibregl.FilterSpecification;
  const w = (lo: number, hi: number) => ["interpolate", ["linear"], ["zoom"], 10, lo, 15, hi] as maplibregl.ExpressionSpecification;
  m.addLayer({ id: "subway-casing", type: "line", source: "subway", filter: isLine,
    paint: { "line-color": "#ffffff", "line-width": w(3, 8), "line-opacity": 0.9 },
    layout: { "line-cap": "round", "line-join": "round" } }, below);
  m.addLayer({ id: "subway-line", type: "line", source: "subway", filter: isLine,
    paint: { "line-color": ["get", "color"], "line-width": w(1.6, 5), "line-opacity": 0.9 },
    layout: { "line-cap": "round", "line-join": "round" } }, below);
  m.addLayer({ id: "subway-station", type: "circle", source: "subway", filter: isStation, minzoom: 11.5,
    paint: { "circle-color": "#ffffff", "circle-stroke-color": ["case", ["get", "transfer"], "#333D4B", ["get", "color"]],
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11.5, 1.5, 15, 2.5],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 11.5, ["case", ["get", "transfer"], 3.5, 2.5], 15, ["case", ["get", "transfer"], 7, 5]] } }, below);
  if (style.glyphs) { // the raster fallback has no fonts: lines and dots only
    m.addLayer({ id: "subway-label", type: "symbol", source: "subway", filter: isStation, minzoom: 13,
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11.5,
        "text-offset": [0, 1.1], "text-anchor": "top", "text-optional": true },
      paint: { "text-color": "#333D4B", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
  }
}

export interface MapMarker {
  id: string; lat: number; lon: number; label?: string; icon: string; color: string;
  kind: "place" | "stop" | "pick" | "station"; dim?: boolean; selected?: boolean;
  badge?: string | null; heart?: boolean; done?: boolean;
}
export interface RouteFeature {
  geometry: { type: "LineString"; coordinates: number[][] };
  mode: string; color?: string | null;
}

const ROUTE_COLOR: Record<string, string> = {
  WALK: "#3182F6", BUS: "#E8833A", SUBWAY: "#7B5CC4", TRAIN: "#333D4B", EXPRESS_BUS: "#E8833A", INTERCITY_BUS: "#E8833A",
};

/** double-tap window: a tap counts as "pick this spot" only if nothing follows it within this time */
const TAP_MS = 280;

export default function MapView({
  markers, routes = [], fit, fitKey, routeFit, focus, center = [129.07, 35.15], zoom = 11, onSelect, onPick, onUserMove, showLocate = true, className = "", bottomPad = 220,
}: {
  markers: MapMarker[]; routes?: RouteFeature[]; center?: [number, number]; zoom?: number;
  /** [lat, lon] points to frame when `fit` itself or `fitKey` changes (bump fitKey to frame the same points again) */
  fit?: [number, number][] | null; fitKey?: number;
  /** framed when a route appears; clearing it leaves the view where the user put it */
  routeFit?: [number, number][] | null;
  focus?: { lat: number; lon: number; zoom?: number; key: string } | null; bottomPad?: number;
  onSelect?: (id: string, kind: MapMarker["kind"]) => void; onPick?: (lat: number, lon: number) => void;
  /** the user started dragging the map by hand */
  onUserMove?: () => void;
  showLocate?: boolean; className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const loaded = useRef(false);
  const markerObjs = useRef<Marker[]>([]);
  const pickRef = useRef(onPick);
  const selRef = useRef(onSelect);
  pickRef.current = onPick;
  selRef.current = onSelect;
  const moveRef = useRef(onUserMove);
  moveRef.current = onUserMove;
  // whichever camera move came last wins, also while the style is still loading
  const pending = useRef<(() => void) | null>(null);
  const whenReady = (go: () => void) => { if (loaded.current) go(); else pending.current = go; };

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current, minZoom: 5, maxZoom: 19, center, zoom, maxPitch: 0, pitchWithRotate: false,
      // rotate like 네이버 지도: two-finger twist on phones, right-drag / ctrl+drag on desktop; snaps back near north
      dragRotate: true, bearingSnap: 10, attributionControl: { compact: true },
      // Hangul is drawn with the device font — crisp and friendly, and no CJK glyph downloads
      localIdeographFontFamily: "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif",
    } as maplibregl.MapOptions);
    // fetch + transform ourselves: setStyle(url, {transformStyle}) never applied on a style-less map
    fetch(VECTOR_STYLE_URL)
      .then((r) => { if (!r.ok) throw new Error(`style ${r.status}`); return r.json(); })
      .then((json) => { if (map.current === m) m.setStyle(naverish(undefined, json), { diff: false }); })
      .catch(() => { if (map.current === m) m.setStyle(RASTER_STYLE, { diff: false }); }); // still a usable map
    let fellBack = false;
    m.on("error", () => {
      // the vector style was rejected (e.g. validation) and nothing is drawn -> plain OSM raster instead of a blank map
      if (!fellBack && !m.getStyle()?.layers?.length) { fellBack = true; m.setStyle(RASTER_STYLE, { diff: false }); }
    });
    m.touchPitch.disable(); // two fingers rotate/zoom only — no accidental tilt
    // compass only while the map is turned; tapping it points north again
    const rotated = () => m.getContainer().classList.toggle("map-rotated", Math.abs(m.getBearing()) > 0.5);
    m.on("rotate", rotated);
    m.on("rotateend", rotated);
    m.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
    if (showLocate) {
      m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
    }
    // style.load fires as soon as the style is parsed — "load" would wait for the first tiles (slow on mobile networks)
    m.on("style.load", () => {
      if (m.getSource("routes")) return;
      addSubway(m);
      m.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "route-casing", type: "line", source: "routes", filter: ["!=", ["get", "mode"], "WALK"],
        paint: { "line-color": "#ffffff", "line-width": ["case", ["==", ["get", "mode"], "TRAIN"], 9, 7] },
        layout: { "line-cap": "round", "line-join": "round" } });
      m.addLayer({ id: "route-line", type: "line", source: "routes", filter: ["!=", ["get", "mode"], "WALK"],
        paint: { "line-color": ["get", "color"], "line-width": ["case", ["==", ["get", "mode"], "TRAIN"], 6, 4.5] },
        layout: { "line-cap": "round", "line-join": "round" } });
      m.addLayer({ id: "route-walk", type: "line", source: "routes", filter: ["==", ["get", "mode"], "WALK"],
        paint: { "line-color": ROUTE_COLOR.WALK, "line-width": 4, "line-dasharray": [1.2, 1.4] },
        layout: { "line-cap": "round", "line-join": "round" } });
      const zoomClass = () => m.getContainer().classList.toggle("z-lo", m.getZoom() < 12.8);
      m.on("zoom", zoomClass);
      zoomClass();
      loaded.current = true;
      pending.current?.();
      pending.current = null;
      m.fire("ourtrip:ready");
    });
    // A tap picks a spot, but only once we know it isn't a double-tap zoom or the start of a drag.
    let tapTimer: number | undefined;
    let lastTap = -Infinity;
    let lastGesture = -Infinity;
    const cancelTap = () => window.clearTimeout(tapTimer);
    m.on("click", (e) => {
      const now = performance.now();
      const repeated = now - lastTap < TAP_MS || now - lastGesture < TAP_MS;
      lastTap = now;
      cancelTap();
      if (repeated) return;
      tapTimer = window.setTimeout(() => pickRef.current?.(e.lngLat.lat, e.lngLat.lng), TAP_MS);
    });
    const onGesture = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return; // our own easeTo/fitBounds
      lastGesture = performance.now();
      cancelTap();
    };
    m.on("dragstart", (e) => { onGesture(e); if (e.originalEvent) moveRef.current?.(); });
    m.on("zoomstart", onGesture);
    m.on("rotatestart", onGesture);
    map.current = m;
    (window as unknown as { __otMap?: MLMap }).__otMap = m; // for pin-accuracy checks (E2E)
    return () => { cancelTap(); m.remove(); map.current = null; loaded.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // markers (HTML so Korean labels/emoji always render)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markerObjs.current.forEach((mk) => mk.remove());
    markerObjs.current = markers.map((mk) => {
      const node = document.createElement("button");
      node.type = "button";
      if (mk.kind === "stop") {
        node.className = "ot-stop";
        node.style.color = mk.color;
        node.textContent = mk.icon;
      } else {
        node.className = `ot-pin${mk.selected ? " sel" : ""}${mk.done ? " done" : ""}${mk.kind === "pick" ? " pop" : ""}`;
        node.style.opacity = mk.dim ? "0.45" : "1";
        // Teardrop pin drawn as SVG; its tip is at the bottom-centre of .pinbox, which is the anchor point.
        node.innerHTML = `<span class="pinbox">`
          + `<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43C17 43 2.5 27.5 2.5 16.5a14.5 14.5 0 0 1 29 0C31.5 27.5 17 43 17 43z" fill="${mk.color}" stroke="#fff" stroke-width="2.5"/></svg>`
          + `<span class="ico">${mk.icon}</span>`
          + (mk.done ? `<span class="badge" style="background:#2E8B57">✓</span>` : mk.badge ? `<span class="badge">${escapeHtml(mk.badge)}</span>` : "")
          + (mk.heart ? `<span class="heart">💕</span>` : "")
          + `<span class="tip" data-tip></span>`
          + (mk.label ? `<span class="lbl">${escapeHtml(mk.label)}</span>` : "")
          + `</span>`;
        if (mk.selected) node.style.zIndex = "5";
      }
      node.addEventListener("click", (ev) => { ev.stopPropagation(); selRef.current?.(mk.id, mk.kind); });
      const marker = new maplibregl.Marker({ element: node, anchor: mk.kind === "stop" ? "center" : "bottom" })
        .setLngLat([mk.lon, mk.lat]).addTo(m);
      // MapLibre replaces aria-label with a generic "Map marker"; restore the place/stop name
      marker.getElement().setAttribute("aria-label", mk.label || (mk.kind === "stop" ? "정류장" : "장소"));
      return marker;
    });
  }, [markers]);

  // routes
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => {
      const src = m.getSource("routes") as maplibregl.GeoJSONSource | undefined;
      src?.setData({ type: "FeatureCollection", features: routes.map((r) => ({
        type: "Feature", geometry: r.geometry,
        // provider colour only when the provider supplied one; otherwise a generic mode colour
        properties: { mode: r.mode, color: r.color || ROUTE_COLOR[r.mode] || "#8B95A1" },
      })) });
    };
    if (loaded.current) apply(); else m.once("ourtrip:ready", apply);
  }, [routes]);

  // Screen space covered by the search bar (top) and cards/sheet (bottom), capped so there is always room left to fit into.
  // Never pass `padding` to easeTo: MapLibre keeps it on the map and adds it to every later fitBounds.
  const covered = (m: MLMap) => {
    const h = m.getContainer().clientHeight;
    return { top: Math.min(120, h * 0.2), bottom: Math.min(bottomPad, h * 0.6) };
  };
  const easeToPoint = (m: MLMap, lat: number, lon: number, zoom: number) => {
    const { top, bottom } = covered(m);
    m.easeTo({ center: [lon, lat], zoom, offset: [0, (top - bottom) / 2], duration: 600 });
  };
  const frame = (pts?: [number, number][] | null) => {
    const m = map.current;
    if (!m || !pts || pts.length === 0) return;
    whenReady(() => {
      if (pts.length === 1) { easeToPoint(m, pts[0][0], pts[0][1], Math.max(m.getZoom(), 15)); return; }
      const b = new maplibregl.LngLatBounds();
      pts.forEach(([lat, lon]) => b.extend([lon, lat]));
      m.fitBounds(b, { padding: { ...covered(m), left: 40, right: 40 }, maxZoom: 16, duration: 600 });
    });
  };
  useEffect(() => frame(fit), [fit, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => frame(routeFit), [routeFit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    whenReady(() => easeToPoint(m, focus.lat, focus.lon, Math.max(m.getZoom(), focus.zoom ?? 14.5)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  return <div ref={el} className={`w-full h-full ${className}`} />;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
