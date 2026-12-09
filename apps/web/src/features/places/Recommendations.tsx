import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { CATEGORY_ICON } from "@/services/format";
import { useTripId, useTripMutation } from "@/services/queries";
import { toast } from "@/components/Toast";
import Icon from "@/components/Icon";

interface Rec { key: string; name: string; category: string; area: string; why: string; tip: string; when: string; place_id: string | null }

/** Hand-picked sights for a city; one tap puts them in the wishlist with an OSM position. */
export default function Recommendations({ city = "busan", title = "부산 가면 꼭 가볼 곳", onOpen }: { city?: string; title?: string; onOpen?: (placeId: string) => void }) {
  const tripId = useTripId();
  const q = useQuery({ queryKey: ["recs", tripId, city], enabled: !!tripId, staleTime: 60_000,
    queryFn: () => api.get<{ items: Rec[] }>(`/api/trips/${tripId}/recommendations?city=${city}`) });
  const add = useTripMutation((key: string) => api.post<{ located: boolean; place: { name: string } }>(`/api/trips/${tripId}/recommendations/${key}?city=${city}`),
    (r) => { toast(r.located ? `'${r.place.name}' 담았어요` : `'${r.place.name}' 담았어요 · 위치는 지도에서 지정해 주세요`); q.refetch(); });
  const items = q.data?.items ?? [];
  if (!items.length) return null;
  const left = items.filter((r) => !r.place_id).length;
  return (
    <section className="mb-6">
      <div className="flex items-baseline justify-between mb-2 px-0.5">
        <h2 className="sec-title">✨ {title}</h2>
        <span className="text-[12px] text-muted">아직 안 담은 곳 {left}</span>
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1 snap-x snap-mandatory">
        {items.map((r) => {
          const pending = add.isPending && add.variables === r.key;
          return (
            <article key={r.key} className="card p-4 w-[232px] shrink-0 snap-start flex flex-col">
              <p className="text-[12px] text-muted">{CATEGORY_ICON[r.category] ?? "📍"} {r.area} · {r.when}</p>
              <h3 className="text-[16px] font-bold tracking-[-0.02em] mt-1">{r.name}</h3>
              <p className="text-[13px] text-navy-soft mt-1 leading-snug">{r.why}</p>
              <p className="text-[12px] text-coral-ink bg-coral-soft/60 rounded-[10px] px-2.5 py-1.5 mt-2 leading-snug">💡 {r.tip}</p>
              <div className="mt-auto pt-3">
                {r.place_id ? (
                  <button className="btn btn-ghost w-full !min-h-10 text-[13px]" onClick={() => onOpen?.(r.place_id!)}><Icon name="check" size={15} />담겨 있어요</button>
                ) : (
                  <button className="btn btn-primary w-full !min-h-10 text-[13px]" disabled={add.isPending} onClick={() => add.mutate(r.key)}>
                    {pending ? "위치 찾는 중…" : <><Icon name="plus" size={15} stroke={2.6} />위시리스트에 담기</>}</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
