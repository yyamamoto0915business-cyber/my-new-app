"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Item = { id: string; name: string; pref: string; isAffiliate: boolean; views: number; bookingClicks: number; lineClicks: number };
const PERIODS = [
  { days: 7, label: "7日" },
  { days: 30, label: "30日" },
  { days: 90, label: "90日" },
  { days: 0, label: "すべて" },
] as const;

/** 予約・申し込みボタンが押された数（お店ごと）。どのページから申し込みに進んだかを見る */
export function AdminStoreLinkStats() {
  const [days, setDays] = useState<number>(30);
  const [items, setItems] = useState<Item[] | null>(null);
  const [countingSince, setCountingSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    fetch(`/api/admin/store-link-stats?days=${days}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as { items?: Item[]; countingSince?: string | null; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error ?? "読み込めませんでした");
          setItems([]);
          return;
        }
        setItems(json.items ?? []);
        setCountingSince(json.countingSince ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setError("読み込めませんでした");
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  const shown = useMemo(() => {
    const q = query.trim();
    return (items ?? []).filter((i) => !q || i.name.includes(q) || i.pref.includes(q));
  }, [items, query]);

  const total = useMemo(
    () => shown.reduce((t, i) => ({ views: t.views + i.views, clicks: t.clicks + i.bookingClicks + i.lineClicks }), { views: 0, clicks: 0 }),
    [shown],
  );

  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span>
          <span className="text-[14px] font-bold text-gray-900">予約・申し込みボタンが押された数</span>
          <span className="ml-2 text-[12px] text-gray-500">
            お店ごと・{countingSince ? `${countingSince} から数えています` : "まだ押されていません"}
          </span>
        </span>
        <span className="text-[12px] text-gray-500">{open ? "閉じる" : "開く"}</span>
      </button>
      {open ? (
        <div className="space-y-3 border-t border-gray-100 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setDays(p.days)}
                className={
                  days === p.days
                    ? "rounded-full bg-gray-900 px-3 py-1 text-[12px] font-bold text-white"
                    : "rounded-full border border-gray-200 px-3 py-1 text-[12px] font-semibold text-gray-700"
                }
              >
                {p.label}
              </button>
            ))}
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="名前・都道府県でしぼる（例：いち瑠、大阪）"
              className="ml-auto h-8 w-64 max-w-full rounded-lg border border-gray-200 px-2.5 text-[12.5px]"
            />
          </div>
          {error ? <p className="text-[12.5px] text-red-600">{error}</p> : null}
          {items === null ? (
            <p className="text-[12.5px] text-gray-500">読み込み中…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[12.5px]">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="py-1.5 pr-2 font-semibold">お店</th>
                    <th className="py-1.5 pr-2 font-semibold">都道府県</th>
                    <th className="py-1.5 pr-2 text-right font-semibold">見られた</th>
                    <th className="py-1.5 pr-2 text-right font-semibold">予約を押した</th>
                    <th className="py-1.5 pr-2 text-right font-semibold">LINE</th>
                    <th className="py-1.5 text-right font-semibold">押した割合</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-200 bg-gray-50 font-bold text-gray-900">
                    <td className="py-1.5 pr-2">合計（{shown.length}件）</td>
                    <td />
                    <td className="py-1.5 pr-2 text-right">{total.views}</td>
                    <td className="py-1.5 pr-2 text-right" colSpan={2}>{total.clicks}</td>
                    <td className="py-1.5 text-right">{total.views ? `${((total.clicks / total.views) * 100).toFixed(1)}%` : "—"}</td>
                  </tr>
                  {shown.map((i) => {
                    const clicks = i.bookingClicks + i.lineClicks;
                    return (
                      <tr key={i.id} className="border-b border-gray-100">
                        <td className="py-1.5 pr-2">
                          <Link href={`/stores/${i.id}`} target="_blank" className="text-gray-900 hover:underline">
                            {i.name}
                          </Link>
                          {i.isAffiliate ? <span className="ml-1.5 rounded bg-amber-100 px-1 text-[10.5px] font-bold text-amber-800">PR</span> : null}
                        </td>
                        <td className="py-1.5 pr-2 text-gray-600">{i.pref}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">{i.views}</td>
                        <td className={`py-1.5 pr-2 text-right tabular-nums ${i.bookingClicks ? "font-bold text-emerald-700" : "text-gray-400"}`}>{i.bookingClicks}</td>
                        <td className={`py-1.5 pr-2 text-right tabular-nums ${i.lineClicks ? "font-bold text-emerald-700" : "text-gray-400"}`}>{i.lineClicks}</td>
                        <td className="py-1.5 text-right tabular-nums text-gray-600">{i.views ? `${((clicks / i.views) * 100).toFixed(1)}%` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11.5px] text-gray-500">
            見られた数は同じタブで1回だけ、押された数は押すたびに数えます。ロボットと、主催者のプレビューは数えません。実際に申し込まれたかは A8 などの画面で確かめます。
          </p>
        </div>
      ) : null}
    </section>
  );
}
