import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/services/api";
import MapView from "@/components/MapView";
import { InlineError } from "@/components/ui";
import { haptic } from "@/services/haptics";

/** Only shown when the server has an ACCESS_CODE: there is no login or name to pick, just the code. */
export function AccessCodeGate() {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const go = useMutation({
    mutationFn: () => api.post("/api/bootstrap", { access_code: code.trim() }),
    onSuccess: () => { haptic("success"); qc.resetQueries({ queryKey: ["me"] }); },
    onError: () => haptic("error"),
  });
  return (
    <div className="fixed inset-0">
      <MapView markers={[]} showLocate={false} center={[129.2, 35.6]} zoom={8.3} />
      <div className="absolute inset-0 bg-gradient-to-b from-ivory/0 via-ivory/40 to-ivory pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 p-3" style={{ paddingBottom: "calc(var(--sab) + 14px)" }}>
        <form className="bg-paper rounded-[28px] shadow-sheet p-6 sheet-in space-y-4" onSubmit={(e) => { e.preventDefault(); if (code.trim()) go.mutate(); }}>
          <div className="flex items-center gap-2.5">
            <img src="/icons/icon.svg" alt="" className="w-10 h-10 rounded-[12px]" />
            <span className="font-bold text-[22px] tracking-tight">Our Trip</span>
          </div>
          <h1 className="text-[24px] leading-[1.35] font-bold tracking-[-0.03em]">입장 코드를 입력해 주세요</h1>
          <input className="field" autoFocus inputMode="text" autoComplete="off" placeholder="입장 코드" value={code}
            onChange={(e) => setCode(e.target.value)} aria-label="입장 코드" />
          <InlineError error={go.error} />
          <button className="btn btn-primary w-full !min-h-14 text-[17px]" disabled={!code.trim() || go.isPending}>시작하기</button>
        </form>
      </div>
    </div>
  );
}
