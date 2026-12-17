import HelpButton from "@/components/Help";
import { Link } from "react-router-dom";
import Icon, { type IconName } from "@/components/Icon";
import { ErrorState, ListSkeleton, Notice } from "@/components/ui";
import { useActivity, useItinerary, usePass, usePlaces, useReservations, useTrip, useTripId } from "@/services/queries";
import { ago, CITY_COLOR, dday, hm, md, todayKST } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { City } from "@/services/types";
import WeatherCard from "@/features/together/Weather";
import { useExpenses } from "@/features/together/ExpensesPage";
import { useChecklist } from "@/features/together/ChecklistPage";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const shortDate = (iso: string | null) => (iso ? `${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}` : "");

/** Gradient per city, so the hero card takes on the colour of where you are that day. */
const CITY_GRAD: Record<City, string> = {
  busan: "linear-gradient(135deg, #1B64DA 0%, #3182F6 55%, #4FA3FF 100%)",
  gyeongju: "linear-gradient(135deg, #D96B00 0%, #F08A00 55%, #FFB040 100%)",
  pohang: "linear-gradient(135deg, #00897B 0%, #00B8A9 55%, #3ED6C6 100%)",
  other: "linear-gradient(135deg, #4E5968 0%, #6B7684 100%)",
};

/** Activity lines were written as "연준님이 …했어요"; there are no people any more, so drop the name. */
const stripName = (s: string) => s.replace(/^\S+님이\s+/, "");
const ACT_ICON: Record<string, string> = {
  PLACE_ADDED: "📍", PLACE_UPDATED: "✏️", PLACE_DELETED: "🗑️", VOTED: "😍", ITINERARY_UPDATED: "🗓️", ITEM_UPDATED: "🗓️",
  DAY_UPDATED: "🗓️", VISITED: "✅", EXPENSE_ADDED: "💸", EXPENSE_UPDATED: "💸", CHECKLIST_ADDED: "🧳", COMMENTED: "📝",
  RAIL_ADDED: "🚆", RAIL_UPDATED: "🚆", RAIL_DELETED: "🚆", LEG_SAVED: "🚶", TRIP_UPDATED: "⚙️",
};

function Ring({ value, size = 64 }: { value: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={7} className="ring-track" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }} />
    </svg>
  );
}

export default function HomePage() {
  const tripId = useTripId();
  const trip = useTrip(tripId);
  const it = useItinerary(tripId);
  const res = useReservations(tripId);
  const act = useActivity(tripId);
  const pass = usePass(tripId);
  const places = usePlaces(tripId);
  const money = useExpenses(tripId).data;
  const checklist = useChecklist(tripId).data ?? [];

  if (trip.isLoading) return <div className="page"><ListSkeleton rows={4} /></div>;
  if (trip.error) return <div className="page"><ErrorState error={trip.error} retry={() => trip.refetch()} /></div>;
  const t = trip.data!;
  const today = todayKST();
  const days = it.data?.days ?? [];
  const todayDay = days.find((d) => d.travel_date === today);
  const focusDay = todayDay ?? days[0];
  const focusNo = focusDay?.day_number;
  const city: City = focusDay?.primary_city ?? t.days[0]?.primary_city ?? "other";
  const placeEntries = days.flatMap((d) => d.entries.filter((e) => e.kind === "PLACE"));
  const visited = placeEntries.filter((e) => e.visit_status === "VISITED").length;
  const nextPlace = focusDay?.entries.find((e) => e.kind === "PLACE" && e.visit_status === "PLANNED");
  const upcoming = (res.data ?? []).filter((r) => r.reservation_status !== "CANCELLED" && r.scheduled_departure && new Date(r.scheduled_departure) > new Date())
    .sort((a, b) => a.scheduled_departure!.localeCompare(b.scheduled_departure!));
  const nextTrain = upcoming[0];
  const reserved = (res.data ?? []).filter((r) => r.reservation_status === "RESERVED").length;
  const planned = (res.data ?? []).filter((r) => r.reservation_status === "PLANNED").length;
  const must = (places.data ?? []).filter((p) => p.my_vote === "MUST").length;
  const done = checklist.filter((c) => c.done).length;
  const d = dday(t.start_date);
  const last = t.days[t.days.length - 1];
  const progress = pct(visited, placeEntries.length);

  const tiles: { icon: IconName; fg: string; bg: string; title: string; value: string; sub: string; to: string }[] = [
    { icon: "sparkle", fg: "#03B26C", bg: "#E5F8EF", title: "가계부", value: won(money?.total ?? 0), sub: `${money?.expenses.length ?? 0}건 기록`, to: "/expenses" },
    { icon: "check", fg: "#F08A00", bg: "#FFF3E0", title: "준비물", value: checklist.length ? `${pct(done, checklist.length)}%` : "–",
      sub: checklist.length ? `${checklist.length}개 중 ${done}개` : "목록 만들기", to: "/checklist" },
    { icon: "heart", fg: "#F04452", bg: "#FFEEF0", title: "꼭 갈 곳", value: `${must}곳`, sub: `위시 ${places.data?.length ?? 0}곳 중`, to: "/wishlist" },
    { icon: "train", fg: "#3182F6", bg: "#E8F3FF", title: "철도 예약", value: `${reserved}건`, to: "/transit?tab=mine",
      sub: planned ? `예매 전 ${planned}건` : pass.data ? `탑승 ${pass.data.rail_day_count}${pass.data.allowed_days ? `/${pass.data.allowed_days}` : ""}일` : "예매 완료" },
  ];

  return (
    <div className="page space-y-3">
      <header className="flex items-center gap-1 h-11 -mt-1">
        <span className="flex-1 font-bold text-[20px] tracking-[-0.03em]">Our Trip</span>
        <HelpButton page="home" />
        <Link to="/settings" onClick={() => haptic("tap")} className="tap rounded-full text-[#8B95A1] active:bg-line flex items-center justify-center" aria-label="여행 설정">
          <Icon name="settings" size={24} />
        </Link>
      </header>

      {/* hero: where we are / how long until we go / how far we've got */}
      <section className="hero-card p-5 pb-4" style={{ background: CITY_GRAD[city] }}>
        <div className="relative z-[1] flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-white/85 truncate">{t.title}</p>
            <p className="text-[32px] leading-[1.15] font-extrabold tracking-[-0.04em] mt-1">
              {todayDay ? `DAY ${todayDay.day_number} · ${todayDay.primary_city_label}` : d === "D-DAY" ? "오늘 출발!" : d ?? "날짜를 정해요"}
            </p>
            <p className="text-[14px] text-white/85 mt-1.5 num">
              {t.start_date ? `${md(t.start_date)} – ${md(last?.travel_date ?? t.end_date)} · ${t.days.length - 1}박 ${t.days.length}일` : "설정에서 출발 날짜를 넣어 주세요"}
            </p>
          </div>
          <div className="relative shrink-0 w-16 h-16" aria-label={`방문 ${visited}/${placeEntries.length}곳`}>
            <Ring value={progress} />
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <b className="text-[16px] num">{progress}%</b><span className="text-[10px] text-white/80 mt-0.5">방문</span>
            </span>
          </div>
        </div>
        <ol className="relative z-[1] flex gap-1.5 mt-4 overflow-x-auto no-scrollbar -mx-1 px-1" aria-label="날짜별 도시">
          {t.days.map((day) => {
            const on = day.day_number === focusNo;
            return (
              <li key={day.id} className="shrink-0">
                <Link to="/itinerary" onClick={() => haptic("tap")} aria-label={`DAY ${day.day_number} ${day.primary_city_label}`}
                  className={`flex flex-col items-center min-w-[66px] rounded-[14px] px-2.5 py-2 transition-colors ${on ? "bg-white text-navy" : "bg-white/15 text-white active:bg-white/25"}`}>
                  <span className="text-[11px] font-bold opacity-75">DAY {day.day_number}</span>
                  <span className="text-[14px] font-bold leading-tight mt-0.5 flex items-center gap-1">
                    {on && <span className="w-1.5 h-1.5 rounded-full" style={{ background: CITY_COLOR[day.primary_city] }} />}
                    {day.primary_city_label}
                  </span>
                  <span className="text-[11px] num opacity-70 mt-0.5">{shortDate(day.travel_date) || "미정"}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* today's plan */}
      <section className="card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold tracking-[-0.02em]">
            {todayDay ? "오늘 일정" : "첫날 일정"}
            {focusDay && <span className="text-muted font-medium"> · DAY {focusDay.day_number} {focusDay.primary_city_label}</span>}
          </h2>
          <Link to="/itinerary" className="text-[14px] text-muted font-medium flex items-center min-h-10 -mr-1 active:opacity-60">전체<Icon name="chevronR" size={16} /></Link>
        </div>
        {it.isLoading ? <div className="skeleton h-16 mt-3" /> : focusDay && focusDay.entries.length ? (
          <ol className="mt-2 relative">
            <span className="absolute left-5 top-5 bottom-5 w-[2px] bg-line" aria-hidden />
            {focusDay.entries.slice(0, 6).map((e) => {
              const v = e.visit_status === "VISITED";
              const next = e.item_id === nextPlace?.item_id;
              return (
                <li key={e.item_id} className={`relative flex items-center gap-3.5 py-2 ${v ? "opacity-50" : ""}`}>
                  <span className={`relative w-10 h-10 rounded-full flex items-center justify-center text-[16px] shrink-0 ring-4 ring-paper ${
                    e.kind === "RAIL" ? "bg-sand" : v ? "bg-ok text-white" : next ? "bg-coral text-white" : "bg-coral-soft text-coral"}`}>
                    {e.kind === "RAIL" ? "🚆" : v ? <Icon name="check" size={18} stroke={3} /> : <Icon name="pin" size={18} />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[16px] font-semibold truncate ${v ? "line-through" : ""}`}>{e.kind === "RAIL" ? `${e.origin} → ${e.destination}` : e.name}</span>
                    <span className="block text-[13px] text-muted num">{e.kind === "RAIL" ? `${e.departure ?? "–"} 출발` : e.start ? `${e.start} 예정` : "시간 미정"}{next ? " · 다음 방문" : ""}</span>
                  </span>
                  {e.place_id && !v && (
                    <Link to={`/?place=${e.place_id}`} onClick={() => haptic("tap")} aria-label={`${e.name} 지도에서 보기`}
                      className="w-10 h-10 rounded-full bg-sand text-navy-soft flex items-center justify-center active:bg-line shrink-0"><Icon name="map" size={18} /></Link>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <Link to="/wishlist" className="mt-3 flex items-center gap-3 rounded-[16px] bg-sand px-4 py-4 active:bg-line transition-colors">
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">아직 넣은 장소가 없어요</span>
              <span className="block text-[13px] text-muted mt-0.5">위시리스트에서 날짜를 골라 보세요</span>
            </span>
            <Icon name="chevronR" size={18} className="text-[#B0B8C1]" />
          </Link>
        )}
      </section>

      {nextTrain && (
        <Link to="/transit?tab=mine" onClick={() => haptic("tap")} className="card p-4 flex items-center gap-3.5 press">
          <span className="w-12 h-12 rounded-[16px] bg-coral-soft text-coral flex items-center justify-center shrink-0"><Icon name="train" size={24} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] text-muted font-medium">다음 열차 · {nextTrain.status_label}</span>
            <span className="block text-[17px] font-bold truncate num">{hm(nextTrain.scheduled_departure)} {nextTrain.origin_station_name} → {nextTrain.destination_station_name}</span>
          </span>
          <Icon name="chevronR" size={18} className="text-[#B0B8C1] shrink-0" />
        </Link>
      )}

      {/* quick tiles */}
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((m) => (
          <Link key={m.title} to={m.to} onClick={() => haptic("tap")} className="card p-4 press flex flex-col gap-3 min-h-[118px]">
            <span className="w-10 h-10 rounded-[14px] flex items-center justify-center" style={{ background: m.bg, color: m.fg }}><Icon name={m.icon} size={20} stroke={2.2} /></span>
            <span className="mt-auto min-w-0">
              <span className="block text-[13px] text-muted font-medium">{m.title}</span>
              <span className="block text-[19px] font-bold num tracking-[-0.02em] truncate">{m.value}</span>
              <span className="block text-[12px] text-muted truncate">{m.sub}</span>
            </span>
          </Link>
        ))}
      </div>
      {pass.data?.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}

      <WeatherCard days={t.days} />

      <section className="card pt-5 pb-2">
        <h2 className="text-[17px] font-bold tracking-[-0.02em] px-5">최근 변경</h2>
        {act.isLoading ? <div className="px-5 py-3"><ListSkeleton rows={2} /></div> : act.data?.length ? (
          <ul className="mt-1.5">
            {act.data.filter((a) => a.action !== "MEMBER_JOINED").slice(0, 6).map((a) => (
              <li key={a.id} className="px-5 py-2.5 flex gap-3.5 items-center">
                <span className="w-9 h-9 rounded-full bg-sand flex items-center justify-center text-[16px] shrink-0" aria-hidden>{ACT_ICON[a.action] ?? "•"}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] leading-snug">{stripName(a.summary)}</span>
                  <span className="block text-[12px] text-muted mt-0.5">{ago(a.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 py-6 text-[15px] text-muted">아직 변경한 내용이 없어요</p>}
      </section>
    </div>
  );
}
