"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Landmark, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PayoutSummary } from "@/app/api/connect/payout-summary/route";

const WEEKDAY: Record<string, string> = {
  monday: "月",
  tuesday: "火",
  wednesday: "水",
  thursday: "木",
  friday: "金",
  saturday: "土",
  sunday: "日",
};

function scheduleText(s: PayoutSummary["schedule"]): string {
  if (!s) return "Stripe の設定どおり";
  switch (s.interval) {
    case "daily":
      return "毎日（銀行の営業日）";
    case "weekly": {
      const days = (s.weeklyPayoutDays.length ? s.weeklyPayoutDays : s.weeklyAnchor ? [s.weeklyAnchor] : [])
        .map((d) => WEEKDAY[d] ?? d)
        .join("・");
      return days ? `毎週 ${days}曜日` : "毎週";
    }
    case "monthly": {
      const days = s.monthlyPayoutDays.length ? s.monthlyPayoutDays : s.monthlyAnchor ? [s.monthlyAnchor] : [];
      return days.length ? `毎月 ${days.join("・")}日` : "毎月";
    }
    case "manual":
      return "手動（自動では振り込まれません）";
    default:
      return "Stripe の設定どおり";
  }
}

const STATUS: Record<string, { label: string; tone: string }> = {
  paid: { label: "振込済み", tone: "bg-[#e6f4ea] text-[#1f6a42]" },
  in_transit: { label: "振込中", tone: "bg-[#eaf1fb] text-[#2b5a9a]" },
  pending: { label: "振込予定", tone: "bg-[#fff6dd] text-[#7a5800]" },
  failed: { label: "失敗", tone: "bg-[#fdecea] text-[#a3341f]" },
  canceled: { label: "取り消し", tone: "bg-[#f1f1ef] text-[#6b6b66]" },
};

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日（${"日月火水木金土"[d.getDay()]}）`;
};

/**
 * 受け取り中の主催者に、振込先の口座・振込のタイミング・残高・最近の振込を MachiGlyph の中で見せる。
 * 口座を変えるときだけ、Stripe の入力（アプリでは iPhone 用の部品）を開く。
 */
export function PayoutSummaryCard({ onEdit, editing }: { onEdit: () => void; editing: boolean }) {
  const [data, setData] = useState<PayoutSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/connect/payout-summary", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as PayoutSummary;
      })
      .then((j) => alive && setData(j))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const row = "flex items-start gap-2.5 px-3.5 py-3";
  const label = "text-[11.5px] font-bold text-[#7b877f]";
  const value = "mt-0.5 text-[14px] font-bold text-[#163828]";

  return (
    <div className="mt-3 overflow-hidden rounded-[14px] border border-[#e6ece6] bg-white">
      {failed ? (
        <p className="px-3.5 py-3 text-[12.5px] leading-relaxed text-[#6b766f]">
          振込の情報を読めませんでした。時間をおいて開き直すか、下の「口座・登録内容を変える」から確かめてください。
        </p>
      ) : !data ? (
        <div className="space-y-2 px-3.5 py-3.5" aria-label="読み込み中">
          {[70, 55, 85].map((w) => (
            <div key={w} className="h-4 animate-pulse rounded bg-[#eef2ee]" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 divide-x divide-[#eef2ee] border-b border-[#eef2ee]">
            <div className="px-3.5 py-3">
              <p className={label}>振込を待っている売上</p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#163828]">{yen(data.pending)}</p>
            </div>
            <div className="px-3.5 py-3">
              <p className={label}>次に振り込まれる残高</p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#163828]">{yen(data.available)}</p>
            </div>
          </div>

          <div className={cn(row, "border-b border-[#eef2ee]")}>
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7a4f]" aria-hidden />
            <div className="min-w-0">
              <p className={label}>振込日</p>
              <p className={value}>{scheduleText(data.schedule)}</p>
              {data.schedule?.delayDays ? (
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#7b877f]">
                  売上は、およそ{data.schedule.delayDays}日たってから振込の対象になります
                </p>
              ) : null}
            </div>
          </div>

          <div className={cn(row, "border-b border-[#eef2ee]")}>
            <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7a4f]" aria-hidden />
            <div className="min-w-0">
              <p className={label}>振込先の口座</p>
              {data.bank ? (
                <>
                  <p className={value}>
                    {data.bank.bankName ?? "登録した口座"}
                    <span className="ml-1.5 font-semibold tabular-nums text-[#5f6d64]">•••• {data.bank.last4}</span>
                  </p>
                  {data.bank.holder ? <p className="text-[11.5px] text-[#7b877f]">{data.bank.holder}</p> : null}
                </>
              ) : (
                <p className={value}>Stripe に登録した口座</p>
              )}
            </div>
          </div>

          <div className="px-3.5 py-3">
            <p className={cn(label, "flex items-center gap-1.5")}>
              <Wallet className="h-3.5 w-3.5" aria-hidden />
              最近の振込
            </p>
            {data.payouts.length === 0 ? (
              <p className="mt-1 text-[12.5px] text-[#7b877f]">まだ振込はありません。売上があると、振込日にここに出ます。</p>
            ) : (
              <ul className="mt-1.5 divide-y divide-[#f1f3f0]">
                {data.payouts.map((p) => {
                  const st = STATUS[p.status] ?? { label: p.status, tone: "bg-[#f1f1ef] text-[#6b6b66]" };
                  return (
                    <li key={p.id} className="flex items-center gap-2 py-2">
                      <span className="min-w-0 flex-1 text-[13px] text-[#3c4a41]">{day(p.arrivalDate)}</span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold", st.tone)}>{st.label}</span>
                      <span className="w-[88px] shrink-0 text-right text-[14px] font-bold tabular-nums text-[#163828]">
                        {yen(p.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onEdit}
        disabled={editing}
        className="flex h-11 w-full items-center justify-center gap-1.5 border-t border-[#eef2ee] bg-[#fafbf9] text-[13px] font-bold text-[#173f2c] disabled:opacity-50"
      >
        {editing ? "開いています…" : "口座・登録内容を変える"}
      </button>
    </div>
  );
}
