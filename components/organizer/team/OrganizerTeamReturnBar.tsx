"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { useOrganizerTeams } from "@/components/organizer/team/OrganizerTeamSwitcher";

/**
 * TEAM：ほかのチーム（運営が代わりに作っているお店など）で作業しているあいだ、画面の上に1行出す。
 * 「自分のチームに戻る」を1回押せば、自分の主催者アカウントに戻れる（マイページの奥まで探さなくてよい）。
 * 自分のチームを使っているとき・チームが1つだけのときは何も出さない。
 */
export function OrganizerTeamReturnBar() {
  const data = useOrganizerTeams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data || data.teams.length < 2) return null;
  const current = data.teams.find((t) => t.organizerId === data.current);
  const own = data.teams.find((t) => t.role === "owner");
  if (!current || !own || current.organizerId === own.organizerId) return null;

  async function back() {
    if (busy || !own) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/organizer/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizerId: own.organizerId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "戻れませんでした");
      window.location.href = "/organizer";
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mb-2 mt-1 flex items-center gap-2.5 rounded-[14px] border border-[#ecdcae] bg-[#fbf5e3] py-2 pl-3 pr-2 min-[1100px]:mt-0">
      <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#b0913f]" aria-hidden />
      <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-[#6b5a2e]">
        <span className="block truncate font-bold text-[#163828]">{current.name}</span>
        <span className="block">{error ?? `${current.roleLabel}として作業中`}</span>
      </p>
      <button
        type="button"
        onClick={() => void back()}
        disabled={busy}
        className="min-h-[38px] shrink-0 rounded-full bg-[#173f2c] px-3.5 text-[12.5px] font-bold text-[#f6ebc8] disabled:opacity-60"
      >
        {busy ? "戻っています…" : "自分のチームに戻る"}
      </button>
    </div>
  );
}
