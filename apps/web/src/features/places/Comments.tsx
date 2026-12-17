import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { ago } from "@/services/format";
import { useTripMutation } from "@/services/queries";
import Icon from "@/components/Icon";
import { haptic } from "@/services/haptics";

interface C { id: string; text: string; created_at: string }

/** Short notes pinned to a place ("해 질 때 가기", "월요일 휴무"). */
export default function Comments({ placeId }: { placeId: string }) {
  const q = useQuery({ queryKey: ["comments", placeId], queryFn: () => api.get<C[]>(`/api/places/${placeId}/comments`), refetchInterval: 10_000 });
  const [text, setText] = useState("");
  const send = useTripMutation(() => api.post(`/api/places/${placeId}/comments`, { text: text.trim() }), () => { haptic("select"); setText(""); });
  const del = useTripMutation((id: string) => api.del(`/api/comments/${id}`));
  return (
    <section>
      <h3 className="text-[17px] font-bold tracking-[-0.02em] mb-3 flex items-center gap-1.5">📝 메모 {q.data?.length ? <span className="text-muted font-semibold text-sm">{q.data.length}</span> : null}</h3>
      <ul className="space-y-2">
        {q.data?.length === 0 && <li className="text-sm text-muted">"해 질 때 가기", "월요일 휴무" 같은 걸 적어 두세요.</li>}
        {q.data?.map((c) => (
          <li key={c.id} className="card !rounded-[16px] px-4 py-3 flex items-start gap-3">
            <p className="flex-1 min-w-0 text-[15px] leading-relaxed whitespace-pre-wrap">{c.text}</p>
            <span className="text-[11px] text-muted shrink-0 pt-0.5 flex items-center gap-1">{ago(c.created_at)}
              <button className="w-8 h-8 -m-1.5 rounded-full flex items-center justify-center active:bg-line" onClick={() => del.mutate(c.id)} aria-label="메모 삭제">
                <Icon name="x" size={14} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(undefined); }}>
        <input className="field flex-1 !rounded-full" maxLength={500} placeholder="메모 남기기" value={text} onChange={(e) => setText(e.target.value)} aria-label="메모 남기기" />
        <button className="w-12 h-12 rounded-full bg-coral text-white flex items-center justify-center shrink-0 disabled:opacity-40 press" disabled={!text.trim() || send.isPending} aria-label="메모 추가">
          <Icon name="up" size={20} stroke={2.6} />
        </button>
      </form>
    </section>
  );
}
