import { useState } from "react";
import { usePlaces, useTripId, useTripMutation } from "@/services/queries";
import { api } from "@/services/api";
import { toast } from "@/components/Toast";
import { CATEGORY_ICON, CATEGORY_LABEL, CITY_COLOR, CITY_LABEL, PREF_SHORT } from "@/services/format";
import type { City, Place } from "@/services/types";
import Icon from "@/components/Icon";
import { EmptyState, ErrorState, Header, ListSkeleton, Segmented, Sheet } from "@/components/ui";
import { useAddPlaceSheet } from "@/components/AddPlaceSheet";
import { haptic } from "@/services/haptics";
import PlaceDetail, { PlaceTitle } from "@/features/places/PlaceDetail";
import Recommendations from "@/features/places/Recommendations";

type Tab = "all" | "must" | "unassigned" | "assigned";

export default function WishlistPage() {
  const tripId = useTripId();
  const q = usePlaces(tripId);
  const add = useAddPlaceSheet();
  const [tab, setTab] = useState<Tab>("all");
  const [city, setCity] = useState<City | "all">("all");
  const [sel, setSel] = useState<string | null>(null);
  const [sort, setSort] = useState<"score" | "recent">("score");

  const all = q.data ?? [];
  const list = all.filter((p) => {
    if (city !== "all" && p.city !== city) return false;
    if (tab === "must") return p.my_vote === "MUST";
    if (tab === "unassigned") return !p.planned_day;
    if (tab === "assigned") return !!p.planned_day;
    return true;
  }).sort((a, b) => sort === "score" ? b.priority_score - a.priority_score : b.updated_at.localeCompare(a.updated_at));
  const selected = q.data?.find((p) => p.id === sel);
  const must = all.filter((p) => p.my_vote === "MUST").length;
  const planned = all.filter((p) => p.planned_day).length;

  return (
    <div className="page">
      <Header eyebrow="가고 싶은 곳" title="위시리스트" help="wishlist" sub={`${all.length}곳 · 꼭 갈 곳 ${must} · 일정 ${planned}`}
        right={<button onClick={add.open} className="btn btn-primary !min-h-11 !px-4 press"><Icon name="plus" size={18} stroke={2.6} />추가</button>} />
      <Segmented value={tab} onChange={(v) => { haptic("tap"); setTab(v); }} options={[
        { value: "all", label: "전체" }, { value: "must", label: "꼭 갈 곳 😍" },
        { value: "unassigned", label: "일정 미배정" }, { value: "assigned", label: "일정 확정" }]} />
      <div className="flex gap-2 mt-2.5 items-center">
        <Segmented size="sm" value={city} onChange={(v) => { haptic("tap"); setCity(v); }} options={[
          { value: "all", label: "모든 도시" }, ...(["busan", "gyeongju", "pohang"] as City[]).map((c) => ({ value: c, label: CITY_LABEL[c] }))]} />
        <select className="field !w-[104px] shrink-0 !min-h-9 !py-1 !pl-3 !rounded-full text-sm ml-auto !text-[14px] font-semibold" value={sort} onChange={(e) => setSort(e.target.value as never)} aria-label="정렬">
          <option value="score">추천순</option><option value="recent">최근 수정순</option>
        </select>
      </div>
      <div className="mt-5">
        {(city === "all" || city === "busan") && <Recommendations onOpen={setSel} />}
        {q.isLoading && <ListSkeleton rows={4} />}
        {q.error && <ErrorState error={q.error} retry={() => q.refetch()} />}
        {q.data && list.length === 0 && (
          <EmptyState icon={tab === "must" ? "😍" : "💭"} title={tab === "must" ? "아직 꼭 갈 곳이 없어요" : "여기에 해당하는 장소가 없어요"}
            body={tab === "must" ? "장소 오른쪽 하트를 누르면 꼭 갈 곳으로 모여요." : "지도에서 바로 찍거나 네이버·카카오 링크로 추가해 보세요."}
            action={<button onClick={add.open} className="btn btn-primary">장소 추가</button>} />
        )}
        {(["busan", "gyeongju", "pohang", "other"] as City[]).map((c) => {
          const group = list.filter((p) => p.city === c);
          if (!group.length) return null;
          return (
            <section key={c} className="mb-6">
              <h2 className="flex items-center gap-2 px-1 mb-2.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: CITY_COLOR[c], boxShadow: `0 0 0 4px ${CITY_COLOR[c]}26` }} />
                <span className="text-[17px] font-bold tracking-[-0.025em]">{CITY_LABEL[c]}</span>
                <span className="text-[14px] font-semibold text-muted num">{group.length}</span>
              </h2>
              <div className="space-y-2">
                {group.map((p) => <PlaceCard key={p.id} p={p} onClick={() => { haptic("tap"); setSel(p.id); }} />)}
              </div>
            </section>
          );
        })}
      </div>
      <Sheet open={!!selected} onClose={() => setSel(null)} title={selected && <PlaceTitle place={selected} />}>
        {selected && <PlaceDetail key={selected.id} place={selected} onDeleted={() => setSel(null)} />}
      </Sheet>
      {add.sheet}
    </div>
  );
}

const PREF_EMOJI = { MUST: "😍", GOOD: "🙂", MAYBE: "🤔", SKIP: "🙅" } as const;

function PlaceCard({ p, onClick }: { p: Place; onClick: () => void }) {
  const on = p.my_vote === "MUST";
  const love = useTripMutation(() => api.post(`/api/places/${p.id}/votes`, { preference: on ? null : "MUST" }),
    () => toast(on ? "꼭 갈 곳에서 뺐어요" : `'${p.name}' 꼭 갈 곳에 담았어요 😍`));
  return (
    <div className={`card overflow-hidden flex ${p.excluded ? "opacity-60" : ""}`}>
      <button onClick={onClick} className="flex-1 min-w-0 text-left pl-4 pr-2 py-3.5 flex items-center gap-3.5 active:bg-[#F9FAFB] transition-colors">
        <span className="w-12 h-12 rounded-[16px] flex items-center justify-center text-[22px] shrink-0" style={{ background: `${CITY_COLOR[p.city]}1a` }}>{CATEGORY_ICON[p.category] ?? "📍"}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-[16px] truncate">{p.name}</span>
          <span className="text-[13px] text-muted mt-1 flex items-center gap-1.5 flex-wrap">
            {p.planned_day ? <span className="chip !py-0 bg-coral-soft text-coral-ink">DAY {p.planned_day}</span> : <span className="chip !py-0 bg-sand text-muted">미배정</span>}
            <span>{CATEGORY_LABEL[p.category] ?? "기타"}</span>
            {!p.has_location && <span>· 위치 미정</span>}
            {p.my_vote && p.my_vote !== "MUST" && <span>· {PREF_EMOJI[p.my_vote]} {PREF_SHORT[p.my_vote]}</span>}
          </span>
        </span>
      </button>
      <button onClick={() => { haptic(on ? "tap" : "success"); love.mutate(undefined); }} disabled={love.isPending} aria-pressed={on} aria-label="꼭 갈 곳"
        className={`w-16 shrink-0 flex items-center justify-center active:scale-90 transition-transform ${on ? "text-sunset" : "text-[#B0B8C1]"}`}>
        <span className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${on ? "bg-sunset-soft pop" : "bg-sand"}`}>
          <Icon name="heart" size={21} stroke={2.2} fill={on ? "currentColor" : "none"} />
        </span>
      </button>
    </div>
  );
}
