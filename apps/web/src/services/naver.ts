import type { Place } from "./types";

/** Best Naver Map link for a place: its own Naver entry, the user's Naver share link, or a search centred on it. */
export function naverMapUrl(p: Pick<Place, "name" | "provider" | "provider_place_id" | "share_url" | "latitude" | "longitude" | "city_label">): string {
  if (p.provider === "NAVER" && p.provider_place_id) return `https://map.naver.com/p/entry/place/${encodeURIComponent(p.provider_place_id)}`;
  if (p.share_url && /naver\.(me|com)/.test(p.share_url)) return p.share_url;
  if (p.latitude != null && p.longitude != null) {
    // c = lon,lat,zoom — opens the search around the place so same-name spots elsewhere don't win
    return `https://map.naver.com/p/search/${encodeURIComponent(p.name)}?c=${p.longitude},${p.latitude},16,0,0,0,dh`;
  }
  return `https://map.naver.com/p/search/${encodeURIComponent(`${p.city_label ?? ""} ${p.name}`.trim())}`;
}
