import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api, ApiError } from "@/services/api";
import { CATEGORY_ICON, CITY_COLOR, km, md, minutes, MODE_LABEL, PROVIDER_LABEL } from "@/services/format";
import { useItinerary, usePlaces, useTripId, useTripMutation } from "@/services/queries";
import type { ItineraryDay, Leg, Place, RouteOption, TimelineEntry, TransitResult } from "@/services/types";
import { naverMapUrl } from "@/services/naver";
import { ExpenseSheet, useExpenses, won, type Expense, type SheetState } from "@/features/together/ExpensesPage";
import { EmptyState, ErrorState, Header, InlineError, ListSkeleton, Notice, Sheet, SourceBadge } from "@/components/ui";
import TransitResults from "@/features/transit/TransitResults";
import Icon, { type IconName } from "@/components/Icon";
import { toast } from "@/components/Toast";

const CONN_STYLE: Record<string, string> = {
  LIKELY_OK: "bg-[#E5F8EF] text-ok", BUFFER_SHORT: "bg-[#FFF3E0] text-warn", MISSED: "bg-[#FFEEF0] text-bad",
  UNVERIFIED: "bg-line text-navy-soft", TIMETABLE_UNVERIFIED: "bg-line text-navy-soft", INSUFFICIENT_DATA: "bg-line text-muted",
};

const MODE_STYLE: Record<string, { icon: IconName; color: string }> = {
  WALK: { icon: "walk", color: "#3182F6" }, TRANSIT: { icon: "bus", color: "#E8833A" }, BUS: { icon: "bus", color: "#E8833A" },
  SUBWAY: { icon: "route", color: "#7B5CC4" }, TRAIN: { icon: "train", color: "#333D4B" }, UNKNOWN: { icon: "route", color: "#B0B8C1" },
};

/** Connector between two timeline nodes: mode, duration, source, and an action to fill unknown legs. */
function LegRow({ leg, onTransit }: { leg: Leg; onTransit?: () => void }) {
  const known = leg.duration_minutes != null;
  const st = MODE_STYLE[leg.mode] ?? MODE_STYLE.UNKNOWN;
  const line = !known
    ? "repeating-linear-gradient(#D1D6DB 0 4px, transparent 4px 8px)"
    : leg.mode === "WALK" ? `repeating-linear-gradient(${st.color} 0 3px, transparent 3px 7px)` : `linear-gradient(${st.color}, ${st.color})`;
  return (
    <div className="flex items-stretch gap-3 min-h-12">
      <div className="w-14 shrink-0" />
      <div className="w-6 shrink-0 flex justify-center"><span className="w-0.5" style={{ backgroundImage: line }} /></div>
      <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap py-1.5">
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: st.color }}>
          <Icon name={st.icon} size={14} />{MODE_LABEL[leg.mode] ?? leg.mode} {known ? minutes(leg.duration_minutes) : "미확인"}
        </span>
        {leg.distance_m ? <span className="text-xs text-muted">{km(leg.distance_m)}</span> : null}
        {leg.summary && <span className="text-xs text-navy-soft truncate max-w-[60%]">{leg.summary}</span>}
        {known && <SourceBadge status={(leg.status as never) ?? "ESTIMATED"} provider={leg.source} at={leg.mode !== "WALK" ? leg.checked_at : undefined} />}
        {onTransit && (leg.suggest_transit || !known || leg.mode !== "WALK") && (
          <button className="ml-auto text-xs text-coral font-bold min-h-9 px-3 rounded-full bg-coral-soft" onClick={onTransit}>
            {leg.mode !== "WALK" && known ? "다시 조회" : leg.suggest_transit ? "대중교통이 나을 수도" : "이동 방법 찾기"}
          </button>
        )}
      </div>
    </div>
  );
}

function Entry({ e, prev, idx, count, place, spent, onMove, onRemove, onTransit, onNote }: {
  e: TimelineEntry; prev: TimelineEntry | null; idx: number; count: number; place?: Place; spent: number;
  onMove: (d: -1 | 1) => void; onRemove: () => void; onTransit: (from: TimelineEntry | null, to: TimelineEntry) => void;
  onNote: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [fixTime, setFixTime] = useState(e.start ?? "12:00");
  const patch = useTripMutation((body: Record<string, unknown>) => api.patch(`/api/itinerary-items/${e.item_id}`, { version: e.version, ...body }));
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  useEffect(() => setOptimistic(null), [e.version]);
  const visited = optimistic ?? e.visit_status === "VISITED";
  const rail = e.kind === "RAIL";
  const toggle = () => {
    const next = !visited;
    setOptimistic(next);
    patch.mutate({ visit_status: next ? "VISITED" : "PLANNED" }, { onError: () => setOptimistic(null) });
    if (next) toast(rail ? "탑승 완료 🚆" : `'${e.name}' 방문 완료!`);
  };
  return (
    <li>
      {e.leg_in && <LegRow leg={e.leg_in} onTransit={() => onTransit(prev, e)} />}
      <div className="flex items-start gap-3">
        <div className="w-14 shrink-0 text-right pt-2.5">
          <p className="num font-semibold font-bold text-[15px] leading-none">{rail ? e.departure ?? "–" : e.start ?? "–:–"}</p>
          {!rail && e.end && <p className="num font-semibold text-[11px] text-muted mt-1">~{e.end}</p>}
          {rail && <p className="num font-semibold text-[11px] text-muted mt-1">→{e.arrival ?? "–"}</p>}
        </div>
        <button onClick={toggle} aria-label={rail ? "탑승 완료" : "방문 완료"} aria-pressed={visited}
          className={`w-6 h-6 mt-2 shrink-0 rounded-full border-[2.5px] flex items-center justify-center transition-colors ${
            visited ? "bg-ok border-ok text-white" : rail ? "bg-navy border-navy text-white" : "bg-paper border-coral"}`}>
          {visited ? <Icon name="check" size={14} stroke={3} /> : rail ? <Icon name="train" size={12} /> : null}
        </button>
        <div className={`flex-1 min-w-0 card p-4 transition-opacity ${visited ? "opacity-60" : ""} ${rail ? "!bg-[#F9FAFB] ring-1 ring-line" : ""}`}>
          <div className="flex items-start gap-2">
            {rail || !place ? (
              <p className={`font-bold flex-1 min-w-0 ${visited ? "line-through" : ""}`}>{rail ? e.name : `${CATEGORY_ICON[e.category ?? ""] ?? "📍"} ${e.name}`}</p>
            ) : (
              <a href={naverMapUrl(place)} target="_blank" rel="noreferrer" aria-label={`${e.name} 네이버 지도에서 보기`}
                className={`font-bold flex-1 min-w-0 active:opacity-60 ${visited ? "line-through" : ""}`}>
                {CATEGORY_ICON[e.category ?? ""] ?? "📍"} {e.name}
                <span className="ml-1.5 inline-flex items-center align-[2px] rounded-[5px] bg-[#03C75A] text-white text-[10px] font-extrabold px-1 leading-[16px]">N 지도</span>
              </a>
            )}
            <button className="tap -m-2 flex items-center justify-center text-muted" aria-label="더보기" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" size={18} /></button>
          </div>
          {rail ? (
            <>
              <p className="text-xs text-navy-soft">{e.origin} → {e.destination} · {e.reservation_status === "RESERVED" ? "예매 완료" : e.reservation_status === "CANCELLED" ? "취소" : "예매 전"}</p>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className={`chip ${CONN_STYLE[e.connection ?? ""] ?? "bg-line"}`}>{e.connection_label}</span>
                <span className="text-xs text-navy-soft">역 도착 {e.arrival_at_station ?? "미확인"}{e.slack_minutes != null ? ` · 여유 ${e.slack_minutes}분` : ""}</span>
              </div>
              {e.connection_note && <p className="text-[11px] text-muted mt-1">{e.connection_note}</p>}
              <div className="mt-1.5"><SourceBadge status={e.schedule_source === "TAGO_TIMETABLE" ? "SCHEDULED" : "USER_ENTERED"} provider={e.schedule_source} /></div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 mt-1">
                <span className="chip bg-sand text-navy-soft"><Icon name="clock" size={12} /> {minutes(e.stay_minutes)}</span>
                {e.is_fixed && <span className="chip bg-navy text-white">📌 {e.start} 고정</span>}
                {!e.has_location && <Link to={`/?place=${e.place_id}`} className="chip bg-[#FFF3E0] text-warn">위치 미정 ›</Link>}
                {e.start && !e.is_fixed && <span className="chip bg-[#FFF3E0] text-warn">추정 시각</span>}
              </div>
              {e.conflict && <p className="text-xs text-bad mt-1">⚠ {e.conflict}</p>}
              <button onClick={onNote} className="mt-2 w-full text-left rounded-[12px] bg-[#F9FAFB] px-3 py-2 active:bg-line">
                {place?.memo ? <p className="text-[13px] text-navy-soft line-clamp-2 whitespace-pre-line">📝 {place.memo}</p>
                  : <p className="text-[13px] text-muted">📝 메모 남기기</p>}
                <p className={`text-[13px] mt-0.5 font-semibold num ${spent ? "text-coral" : "text-muted"}`}>💸 {spent ? `${won(spent)} 썼어요` : "쓴 돈 기록하기"}</p>
              </button>
            </>
          )}
          {menu && (
            <div className="mt-2 pt-2 border-t border-line space-y-2 fade-in">
              <div className="flex flex-wrap gap-1.5">
                <button className="btn btn-ghost !min-h-9 text-xs" disabled={idx === 0} onClick={() => onMove(-1)}><Icon name="up" size={14} />위로</button>
                <button className="btn btn-ghost !min-h-9 text-xs" disabled={idx === count - 1} onClick={() => onMove(1)}><Icon name="down" size={14} />아래로</button>
                {!rail && <button className="btn btn-ghost !min-h-9 text-xs text-bad" onClick={onRemove}><Icon name="x" size={14} />이 날에서 빼기</button>}
              </div>
              {!rail && (e.is_fixed ? (
                <button className="btn btn-outline !min-h-9 text-xs" onClick={() => patch.mutate({ is_fixed: false, clear_planned_start: true })}>시간 고정 해제</button>
              ) : (
                <div className="flex gap-2 items-center">
                  <span className="text-xs text-muted">시간 고정</span>
                  <input type="time" className="field !min-h-9 !w-32" value={fixTime} onChange={(ev) => setFixTime(ev.target.value)} aria-label="고정 시각" />
                  <button className="btn btn-primary !min-h-9 text-xs" onClick={() => { patch.mutate({ is_fixed: true, planned_start: fixTime }); setMenu(false); }}>저장</button>
                </div>
              ))}
            </div>
          )}
          {patch.error instanceof ApiError && patch.error.status === 409 && <p className="text-xs text-warn mt-1">다른 사람이 먼저 바꿨어요. 최신 상태로 새로고침했어요.</p>}
        </div>
      </div>
    </li>
  );
}

interface Proposal { day_id: string; base_version: number; proposed_order: string[]; changed: boolean; before: { walk_distance_m: number; legs_needing_transit: number }; after: { walk_distance_m: number; legs_needing_transit: number }; warnings: string[]; method: string }

function DayView({ day }: { day: ItineraryDay }) {
  const tripId = useTripId()!;
  const places = usePlaces(tripId).data ?? [];
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [transitFor, setTransitFor] = useState<{ from: TimelineEntry | null; to: TimelineEntry } | null>(null);
  const [tRes, setTRes] = useState<TransitResult | null>(null);
  const [noteFor, setNoteFor] = useState<Place | null>(null);
  const expenses = useExpenses(tripId).data?.expenses ?? [];
  const spentAt = (placeId?: string) => placeId ? expenses.filter((x) => x.place_id === placeId).reduce((s, x) => s + x.amount, 0) : 0;
  const locate = useTripMutation((ids: string[]) => api.post<LocateRes>(`/api/trips/${tripId}/places/auto-locate`, { place_ids: ids }));
  const findLocations = (ids: string[]) => locate.mutateAsync(ids).then((r) => {
    toast(r.located.length ? `${r.located.length}곳 위치를 찾았어요${r.missing.length ? ` · ${r.missing.length}곳은 지도에서 직접 찍어 주세요` : ""}`
      : "OSM에서 이름이 같은 곳을 못 찾았어요. 지도에서 직접 찍어 주세요");
    return r;
  });
  const unlocated = day.entries.filter((e) => e.kind === "PLACE" && !e.has_location);

  const write = useTripMutation((ids: { item_id?: string; place_id?: string }[]) =>
    api.post(`/api/trips/${tripId}/itinerary`, { day_id: day.id, base_version: day.version, items: ids }));
  const dayPatch = useTripMutation((b: Record<string, unknown>) => api.patch(`/api/trips/${tripId}/days/${day.id}`, { version: day.version, ...b }));
  const optimize = useMutation({ mutationFn: () => api.post<Proposal>(`/api/trips/${tripId}/optimize`, { day_id: day.id }), onSuccess: setProposal });
  const approve = useTripMutation((p: Proposal) => api.post(`/api/trips/${tripId}/itinerary`, {
    day_id: day.id, base_version: p.base_version, items: p.proposed_order.map((i) => ({ item_id: i })) }), () => setProposal(null));
  const transit = useMutation({ mutationFn: (b: unknown) => api.post<TransitResult>("/api/transit/routes", b), onSuccess: setTRes });
  const saveLeg = useTripMutation((o: RouteOption) => api.post(`/api/trips/${tripId}/legs`, {
    from_item_id: transitFor?.from?.item_id ?? null, to_item_id: transitFor!.to.item_id, mode: "TRANSIT",
    duration_minutes: o.total_minutes != null ? Math.round(o.total_minutes) : null, transfer_count: o.transfer_count,
    summary: o.lines.join(" → ").slice(0, 300) || "대중교통", source: "ODSAY",
  }), () => { setTransitFor(null); setTRes(null); });

  const ids = day.entries.map((e) => ({ item_id: e.item_id }));
  const move = (i: number, d: -1 | 1) => { const n = [...ids]; [n[i], n[i + d]] = [n[i + d], n[i]]; write.mutate(n); };
  const lodgings = places.filter((p) => p.category === "LODGING");
  const where = (e: TimelineEntry | null) => {
    if (!e) return day.lodging ? places.find((p) => p.id === day.lodging!.id) : null;
    return e.kind === "PLACE" ? places.find((p) => p.id === e.place_id) : null;
  };
  const openTransit = async (from: TimelineEntry | null, to: TimelineEntry) => {
    setTransitFor({ from, to }); setTRes(null);
    const a = where(from), b = to.kind === "PLACE" ? places.find((p) => p.id === to.place_id) : null;
    if (!a || !b) return;
    let pa = a.has_location ? { lat: a.latitude!, lon: a.longitude! } : null;
    let pb = b.has_location ? { lat: b.latitude!, lon: b.longitude! } : null;
    if (!pa || !pb) {
      // 위치 미정이면 먼저 OSM에서 찾아본 뒤 바로 경로를 조회
      const r = await findLocations([...(!pa ? [a.id] : []), ...(!pb ? [b.id] : [])]).catch(() => null);
      const got = (id: string) => r?.located.find((x) => x.id === id);
      pa = pa ?? (got(a.id) ? { lat: got(a.id)!.lat, lon: got(a.id)!.lon } : null);
      pb = pb ?? (got(b.id) ? { lat: got(b.id)!.lat, lon: got(b.id)!.lon } : null);
    }
    if (pa && pb) transit.mutate({ origin: { ...pa, label: a.name }, destination: { ...pb, label: b.name } });
  };
  const entryName = (id: string) => day.entries.find((e) => e.item_id === id)?.name ?? "?";

  return (
    <div className="space-y-3">
      <div className="card p-4 grid grid-cols-2 gap-2.5">
        <label className="text-xs font-semibold text-muted">출발 시각
          <input type="time" className="field !min-h-10" defaultValue={day.start_time} onBlur={(e) => e.target.value !== day.start_time && dayPatch.mutate({ start_time: e.target.value })} /></label>
        <label className="text-xs font-semibold text-muted">출발 숙소
          <select className="field !min-h-10" value={day.lodging?.id ?? ""} onChange={(e) => dayPatch.mutate(e.target.value ? { lodging_place_id: e.target.value } : { clear_lodging: true })}>
            <option value="">없음</option>{lodgings.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select></label>
        <div className="col-span-2 flex flex-wrap gap-1.5 pt-1">
          <span className="chip bg-coral-soft text-coral-ink"><Icon name="walk" size={13} />도보 {km(day.walk_distance_m)}</span>
          <span className="chip bg-sand text-navy-soft"><Icon name="clock" size={13} />종료 {day.end ?? "미확인"}</span>
          {day.unknown_legs > 0 && <span className="chip bg-[#FFF4E5] text-warn">이동시간 미확인 {day.unknown_legs}구간</span>}
        </div>
      </div>
      <InlineError error={dayPatch.error} />
      {unlocated.length > 0 && (
        <div className="card p-4 flex items-center gap-3">
          <span className="text-2xl">📍</span>
          <p className="flex-1 min-w-0 text-[14px]"><b>위치 미정 {unlocated.length}곳</b><br /><span className="text-[12px] text-muted">위치를 찾아야 이동 방법을 조회할 수 있어요</span></p>
          <button className="btn btn-primary !min-h-10 text-[13px] shrink-0" disabled={locate.isPending}
            onClick={() => findLocations(unlocated.map((e) => e.place_id!)).catch(() => undefined)}>{locate.isPending ? "찾는 중…" : "위치 찾기"}</button>
        </div>
      )}
      <InlineError error={locate.error} />
      {day.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
      {day.entries.length === 0 ? (
        <EmptyState icon="🗓️" title="이 날 일정이 비어 있어요" body="아래 미배정 장소에서 넣거나 위시리스트에서 날짜를 골라 주세요." />
      ) : (
        <ol className="space-y-0 pt-1">
          {day.entries.map((e, i) => (
            <Entry key={e.item_id} e={e} prev={i ? day.entries[i - 1] : null} idx={i} count={day.entries.length}
              place={e.kind === "PLACE" ? places.find((p) => p.id === e.place_id) : undefined} spent={spentAt(e.place_id)}
              onNote={() => { const p = places.find((x) => x.id === e.place_id); if (p) setNoteFor(p); }}
              onMove={(d) => move(i, d)} onRemove={() => write.mutate(ids.filter((x) => x.item_id !== e.item_id))} onTransit={openTransit} />
          ))}
        </ol>
      )}
      <InlineError error={write.error} />
      {day.entries.length > 0 && (
        <button className="btn btn-ghost w-full" onClick={async () => {
          const lines = [`🗓️ DAY ${day.day_number} ${day.primary_city_label}${day.travel_date ? ` (${day.travel_date})` : ""}`];
          day.entries.forEach((e) => {
            if (e.leg_in?.duration_minutes != null) lines.push(`   ↓ ${MODE_LABEL[e.leg_in.mode] ?? "이동"} ${minutes(e.leg_in.duration_minutes)}`);
            lines.push(e.kind === "RAIL" ? `🚆 ${e.departure ?? "--:--"} ${e.origin} → ${e.destination} (${e.name})` : `📍 ${e.start ?? "--:--"} ${e.name}`);
          });
          lines.push("— Our Trip");
          const text = lines.join("\n");
          if (navigator.share) { try { await navigator.share({ text }); return; } catch { /* cancelled */ } }
          await navigator.clipboard?.writeText(text); toast("일정을 복사했어요. 카톡에 붙여 넣어 보세요");
        }}><Icon name="share" size={18} />이 날 일정 공유</button>
      )}
      {day.entries.length >= 3 && (
        <button className="btn btn-outline w-full" disabled={optimize.isPending} onClick={() => optimize.mutate()}>
          {optimize.isPending ? "계산 중…" : "✨ 도보 동선 최적화 추천"}
        </button>
      )}
      <InlineError error={optimize.error} />

      <Sheet open={!!proposal} onClose={() => setProposal(null)} title="추천 방문 순서">
        {proposal && (
          <div className="space-y-3">
            {!proposal.changed ? <Notice>지금 순서가 이미 가장 짧은 동선이에요.</Notice> : (
              <ol className="card divide-y divide-line">
                {proposal.proposed_order.map((id, i) => <li key={id} className="px-3 py-2.5 text-sm"><b className="mr-2">{i + 1}</b>{entryName(id)}</li>)}
              </ol>
            )}
            <p className="text-sm">도보 거리 {km(proposal.before.walk_distance_m)} → <b>{km(proposal.after.walk_distance_m)}</b>
              {proposal.after.legs_needing_transit ? ` · 대중교통 필요 구간 ${proposal.after.legs_needing_transit}` : ""}</p>
            {proposal.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
            <p className="text-[11px] text-muted">{proposal.method}. 승인해야 일정에 반영돼요.</p>
            <InlineError error={approve.error} />
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setProposal(null)}>그대로 둘게</button>
              <button className="btn btn-primary flex-1" disabled={!proposal.changed || approve.isPending} onClick={() => approve.mutate(proposal)}>이 순서로 적용</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!transitFor} onClose={() => { setTransitFor(null); setTRes(null); }} title={`→ ${transitFor?.to.name ?? ""} 이동`}>
        {(transit.isPending || locate.isPending) && <ListSkeleton rows={2} />}
        {locate.isPending && <p className="text-[13px] text-muted">위치 미정인 장소를 OSM에서 찾고 있어요…</p>}
        {transit.error && <ErrorState error={transit.error} />}
        {!transit.isPending && !locate.isPending && !tRes && !transit.error && <Notice>출발지나 도착지 위치가 확정되지 않았거나 열차 구간이라 경로를 조회할 수 없어요.</Notice>}
        {tRes && <TransitResults result={tRes} onPick={(o) => saveLeg.mutate(o)} pickLabel="이 경로로 일정에 반영" />}
        <InlineError error={saveLeg.error} />
      </Sheet>
      <PlaceNoteSheet place={noteFor} dayNumber={day.day_number} expenses={expenses} onClose={() => setNoteFor(null)} />
    </div>
  );
}

interface LocateRes { located: { id: string; name: string; lat: number; lon: number; matched: string }[]; missing: { id: string; name: string }[] }

/** Memo + money spent at one itinerary place. Expenses go into the shared trip ledger (여행 가계부). */
function PlaceNoteSheet({ place, dayNumber, expenses, onClose }: { place: Place | null; dayNumber: number; expenses: Expense[]; onClose: () => void }) {
  const [memo, setMemo] = useState("");
  const [exp, setExp] = useState<SheetState>(null);
  useEffect(() => { if (place) setMemo(place.memo ?? ""); }, [place?.id]); // eslint-disable-line
  const save = useTripMutation(() => api.patch(`/api/places/${place!.id}`, { version: place!.version, memo: memo.trim() || "" }), () => toast("메모를 저장했어요"));
  const mine = place ? expenses.filter((x) => x.place_id === place.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) : [];
  const total = mine.reduce((s, x) => s + x.amount, 0);
  return (
    <>
      <Sheet open={!!place && !exp} onClose={onClose} title={place?.name ?? ""} tall>
        {place && (
          <div className="space-y-5">
            <a href={naverMapUrl(place)} target="_blank" rel="noreferrer" className="btn btn-outline w-full">
              <span className="rounded-[5px] bg-[#03C75A] text-white text-[11px] font-extrabold px-1.5">N</span>네이버 지도에서 보기 ↗</a>
            <section>
              <p className="label">메모</p>
              <textarea className="field !h-28 py-3 resize-none" maxLength={2000} placeholder="예: 2층 창가 자리, 웨이팅 30분, 주차 불가"
                value={memo} onChange={(e) => setMemo(e.target.value)} aria-label="메모" />
              <button className="btn btn-primary w-full mt-2" disabled={save.isPending || memo === (place.memo ?? "")} onClick={() => save.mutate(undefined)}>
                {save.isPending ? "저장 중…" : "메모 저장"}</button>
              <InlineError error={save.error} />
            </section>
            <section>
              <div className="flex items-baseline justify-between">
                <p className="label !mb-0">여기서 쓴 돈</p>
                <p className="text-[20px] font-bold num">{won(total)}</p>
              </div>
              <p className="text-[12px] text-muted mt-0.5">여행 가계부(같이 쓴 돈)에 함께 기록되고 정산에 반영돼요.</p>
              {mine.length > 0 && (
                <ul className="card divide-y divide-line mt-2 overflow-hidden ring-1 ring-line">
                  {mine.map((x) => (
                    <li key={x.id}><button className="w-full flex items-center gap-2 px-3 py-2.5 text-left active:bg-[#F9FAFB]" onClick={() => setExp({ mode: "edit", expense: x })}>
                      <span className="flex-1 min-w-0"><b className="block truncate text-[14px]">{x.title}</b>
                        <span className="text-[12px] text-muted">{x.paid_by_name} 결제{x.split_names.length > 1 ? ` · ${x.split_names.length}명 나눔 (1인 ${won(x.amount / x.split_names.length)})` : " · 혼자"}</span></span>
                      <span className="font-bold num">{won(x.amount)}</span>
                    </button></li>
                  ))}
                </ul>
              )}
              <button className="btn btn-ghost w-full mt-2" onClick={() => setExp({ mode: "add", day: dayNumber, place: { id: place.id, name: place.name, category: place.category } })}>
                <Icon name="plus" size={16} stroke={2.4} />쓴 돈 추가</button>
            </section>
          </div>
        )}
      </Sheet>
      <ExpenseSheet state={exp} onClose={() => setExp(null)} />
    </>
  );
}

interface Suggestion { place_id: string; name: string; day_id: string | null; day_number?: number; reason: string }

export default function ItineraryPage() {
  const tripId = useTripId();
  const q = useItinerary(tripId);
  const [dayNo, setDayNo] = useState(1);
  const [slide, setSlide] = useState<"l" | "r" | null>(null);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const [sugg, setSugg] = useState<Suggestion[] | null>(null);
  const suggest = useMutation({ mutationFn: () => api.post<{ suggestions: Suggestion[] }>(`/api/trips/${tripId}/optimize`, {}), onSuccess: (r) => setSugg(r.suggestions) });
  const addTo = useTripMutation((x: { dayId: string; placeId: string }) => {
    const d = q.data!.days.find((y) => y.id === x.dayId)!;
    return api.post(`/api/trips/${tripId}/itinerary`, { day_id: d.id, base_version: d.version, items: [...d.entries.map((e) => ({ item_id: e.item_id })), { place_id: x.placeId }] });
  });
  useEffect(() => { if (q.data && !q.data.days.some((d) => d.day_number === dayNo)) setDayNo(1); }, [q.data, dayNo]);

  if (q.isLoading) return <div className="page"><ListSkeleton rows={4} /></div>;
  if (q.error) return <div className="page"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const data = q.data!;
  const day = data.days.find((d) => d.day_number === dayNo) ?? data.days[0];
  const nums = data.days.map((d) => d.day_number);
  const go = (dir: 1 | -1) => {
    const n = nums[nums.indexOf(day?.day_number ?? 1) + dir];
    if (n == null) return;
    setSlide(dir > 0 ? "l" : "r"); setDayNo(n);
  };
  // swipe left/right on the day's timeline to move between days (like flicking through map cards)
  const onTouchStart = (ev: React.TouchEvent) => {
    const el = ev.target as HTMLElement;
    if (el.closest("input, textarea, select, .no-swipe")) { touch.current = null; return; }
    touch.current = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() };
  };
  const onTouchEnd = (ev: React.TouchEvent) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const dx = ev.changedTouches[0].clientX - s.x, dy = ev.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t < 800) go(dx < 0 ? 1 : -1);
  };

  return (
    <div className="page">
      <Header eyebrow="우리의 동선" title="일정" help="itinerary" sub={day ? `${md(day.travel_date)} · ${day.primary_city_label}` : ""} />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(data.days.length, 5)}, minmax(0, 1fr))` }} role="tablist" aria-label="날짜">
        {data.days.map((d) => {
          const on = d.day_number === dayNo;
          const n = d.entries.filter((e) => e.kind === "PLACE").length;
          return (
            <button key={d.id} role="tab" aria-selected={on} onClick={() => { setSlide(d.day_number > (day?.day_number ?? 1) ? "l" : "r"); setDayNo(d.day_number); }}
              className={`relative rounded-[18px] px-2 pt-2.5 pb-2.5 text-center transition-all active:scale-95 ${on ? "bg-coral text-white" : "bg-paper text-navy"}`}>
              <span className={`block text-[12px] font-semibold ${on ? "text-white/75" : "text-muted"}`}>DAY {d.day_number}</span>
              <span className="flex items-center justify-center gap-1.5 mt-0.5">
                <span className="text-[16px] font-bold tracking-[-0.03em] truncate">{d.primary_city_label}</span>
              </span>
              <span className={`block text-[12px] mt-0.5 num ${on ? "text-white/75" : "text-muted"}`}>{n ? `${n}곳` : "비어 있음"}</span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-[12px] text-muted mt-2">← 옆으로 밀어서 다른 날 보기 →</p>
      <div className="mt-2 overflow-x-hidden" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {day && <div key={day.id} className={slide === "l" ? "slide-l" : slide === "r" ? "slide-r" : ""}><DayView day={day} /></div>}
      </div>

      <section className="mt-8">
        <div className="flex items-center justify-between mb-2">
          <h2 className="sec-title">미배정 장소 <span className="text-muted num">{data.unassigned.length}</span></h2>
          {data.unassigned.length > 0 && <button className="text-sm text-coral font-semibold min-h-11 flex items-center gap-1" onClick={() => suggest.mutate()}><Icon name="sparkle" size={16} />날짜 추천 받기</button>}
        </div>
        {sugg && (
          <div className="card p-4 mb-3 space-y-2">
            <p className="text-sm font-semibold">추천 (승인한 것만 반영돼요)</p>
            {sugg.length === 0 && <p className="text-sm text-muted">추천할 장소가 없어요.</p>}
            {sugg.map((s) => (
              <div key={s.place_id} className="flex items-center gap-2 text-sm">
                <span className="flex-1">{s.name} → {s.day_number ? `DAY ${s.day_number}` : "–"}<br /><span className="text-xs text-muted">{s.reason}</span></span>
                {s.day_id && <button className="btn btn-ghost !min-h-9 text-xs" onClick={() => { addTo.mutate({ dayId: s.day_id!, placeId: s.place_id }); setSugg(sugg.filter((x) => x.place_id !== s.place_id)); }}>승인</button>}
              </div>
            ))}
          </div>
        )}
        {day && data.unassigned.length > 0 && <p className="text-[13px] text-muted -mt-1 mb-2.5 px-0.5">{day.primary_city_label} 장소를 먼저 보여줘요</p>}
        <ul className="card divide-y divide-line overflow-hidden">
          {[...data.unassigned].sort((a, b) => Number(b.city === day?.primary_city) - Number(a.city === day?.primary_city)).map((p) => (
            <li key={p.id} className="pl-4 pr-3 py-3 flex items-center gap-3">
              <span className="w-10 h-10 rounded-[13px] flex items-center justify-center text-lg shrink-0" style={{ background: `${CITY_COLOR[p.city]}1f` }}>{CATEGORY_ICON[p.category]}</span>
              <span className="flex-1 min-w-0"><b className="truncate block text-[15px] font-semibold">{p.name}</b><span className="text-xs text-muted">{p.city_label} · {p.priority_score}점{p.my_vote === "MUST" ? " · 😍 꼭 갈 곳" : ""}</span></span>
              {day && <button className="btn btn-ghost !min-h-10 !px-3 text-[13px] shrink-0" onClick={() => addTo.mutate({ dayId: day.id, placeId: p.id })}><Icon name="plus" size={15} stroke={2.6} />DAY {day.day_number}</button>}
            </li>
          ))}
        </ul>
        <InlineError error={addTo.error} />
      </section>
      <div className="mt-6 space-y-1">{data.notes.map((n) => <p key={n} className="text-[11px] text-muted">· {n}</p>)}
        <p className="text-[11px] text-muted">· 출처 표기: {PROVIDER_LABEL.OSMNX} — © OpenStreetMap contributors</p></div>
    </div>
  );
}
