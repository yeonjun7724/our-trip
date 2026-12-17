import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import Icon, { type IconName } from "@/components/Icon";
import { Toaster } from "@/components/Toast";
import { useMe } from "@/services/queries";
import { ErrorState, Skeleton } from "@/components/ui";
import HomePage from "@/features/home/HomePage";
import { AccessCodeGate } from "@/features/onboarding/Onboarding";
import { haptic } from "@/services/haptics";

const MapPage = lazy(() => import("@/features/map/MapPage"));
const WishlistPage = lazy(() => import("@/features/wishlist/WishlistPage"));
const AddPlacePage = lazy(() => import("@/features/places/AddPlacePage"));
const TransitPage = lazy(() => import("@/features/transit/TransitPage"));
const ItineraryPage = lazy(() => import("@/features/itinerary/ItineraryPage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));
const ExpensesPage = lazy(() => import("@/features/together/ExpensesPage"));
const ChecklistPage = lazy(() => import("@/features/together/ChecklistPage"));

const NAV: { to: string; label: string; icon: IconName; also?: string[] }[] = [
  { to: "/", label: "지도", icon: "map" },
  { to: "/wishlist", label: "위시", icon: "heart" },
  { to: "/itinerary", label: "일정", icon: "calendar" },
  { to: "/transit", label: "교통", icon: "train" },
  { to: "/home", label: "여행", icon: "home", also: ["/expenses", "/checklist", "/settings"] },
];

/** Floating tab bar: big thumb targets, a pill behind the active tab, a light haptic tick on every switch. */
function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="fixed inset-x-0 z-30 px-3 pointer-events-none" style={{ bottom: "calc(var(--sab) + var(--nav-gap))" }} aria-label="주요 메뉴">
      <ul className="pointer-events-auto mx-auto max-w-[480px] h-[var(--nav-h)] grid grid-cols-5 p-1.5 rounded-[26px] glass shadow-nav">
        {NAV.map((n) => {
          const on = n.to === "/" ? pathname === "/" : pathname.startsWith(n.to) || !!n.also?.some((p) => pathname.startsWith(p));
          return (
            <li key={n.to}>
              <NavLink to={n.to} onClick={() => haptic("tap")} aria-current={on ? "page" : undefined}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-semibold transition-colors duration-200 active:scale-95 ${on ? "text-coral-ink" : "text-[#8B95A1]"}`}>
                <span aria-hidden className={`absolute inset-0 rounded-[20px] bg-coral-soft transition-all duration-300 ${on ? "opacity-100 scale-100" : "opacity-0 scale-75"}`} />
                <span className="relative"><Icon name={n.icon} size={23} stroke={on ? 2.4 : 2} fill={on && n.icon === "heart" ? "currentColor" : "none"} /></span>
                <span className="relative">{n.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function PageFallback() {
  return <div className="page space-y-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>;
}

/** No login: the server treats every device as the same traveller. Only an access code (if configured) stands in front. */
function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.isLoading) return <PageFallback />;
  if (me.error) return <div className="page"><ErrorState error={me.error} retry={() => me.refetch()} /></div>;
  if (!me.data?.authenticated) return <AccessCodeGate />;
  return (
    <>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
      <BottomNav />
    </>
  );
}

/** Web Share Target (Android): /share?title=&text=&url= → add-place form. */
function ShareTarget() {
  const p = new URLSearchParams(useLocation().search);
  const text = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n");
  return <Navigate to={`/places/new?text=${encodeURIComponent(text)}`} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <Routes>
        <Route path="/share" element={<ShareTarget />} />
        <Route path="/" element={<Shell><MapPage /></Shell>} />
        <Route path="/home" element={<Shell><HomePage /></Shell>} />
        <Route path="/map" element={<Navigate to="/" replace />} />
        <Route path="/wishlist" element={<Shell><WishlistPage /></Shell>} />
        <Route path="/places/new" element={<Shell><AddPlacePage /></Shell>} />
        <Route path="/transit" element={<Shell><TransitPage /></Shell>} />
        <Route path="/itinerary" element={<Shell><ItineraryPage /></Shell>} />
        <Route path="/settings" element={<Shell><SettingsPage /></Shell>} />
        <Route path="/expenses" element={<Shell><ExpensesPage /></Shell>} />
        <Route path="/checklist" element={<Shell><ChecklistPage /></Shell>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
