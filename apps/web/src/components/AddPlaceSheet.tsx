import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { Sheet } from "./ui";
import { toast } from "./Toast";
import { haptic } from "@/services/haptics";

/** The three ways to add a place. Opened from the map's + button and the wishlist. */
function AddPlaceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  return (
    <Sheet open={open} onClose={onClose} title="장소 추가">
      <div className="-mx-2">
        {([
          ["📍", "지도에서 바로 찍기", "지도의 원하는 곳을 누르면 그 자리에 저장돼요", () => { nav("/"); toast("지도에서 원하는 곳을 눌러 주세요"); }],
          ["🔎", "이름으로 찾기", "지도 위 검색창에서 이름을 입력하세요", () => { nav("/"); setTimeout(() => (document.querySelector("input[aria-label='장소 검색']") as HTMLInputElement | null)?.focus(), 300); }],
          ["🔗", "네이버·카카오 링크 붙여넣기", "공유 링크를 북마크로 저장하고 위치를 지정해요", () => nav("/places/new")],
        ] as const).map(([e, t, d, fn]) => (
          <button key={t} className="w-full rounded-[18px] px-3 py-3.5 flex items-center gap-4 text-left active:bg-sand transition-colors" onClick={() => { haptic("tap"); onClose(); fn(); }}>
            <span className="text-[22px] w-12 h-12 rounded-[16px] bg-sand flex items-center justify-center shrink-0">{e}</span>
            <span className="flex-1 min-w-0"><span className="block font-semibold text-[16px]">{t}</span><span className="block text-[14px] text-muted mt-0.5">{d}</span></span>
            <Icon name="chevronR" size={20} className="text-[#B0B8C1]" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function useAddPlaceSheet() {
  const [open, setOpen] = useState(false);
  return { open: () => { haptic("tap"); setOpen(true); }, sheet: <AddPlaceSheet open={open} onClose={() => setOpen(false)} /> };
}
