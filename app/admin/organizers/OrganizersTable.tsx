"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export type OrganizerRow = {
  id: string;
  organizationName: string | null;
  contactEmail: string | null;
  currentPlan: string;
  billingSource: string;
  manualGrantActive: boolean;
  manualGrantExpiresAt: string | null;
  manualGrantReason: string | null;
  eventCount: number;
  updatedAt?: string | null;
};

type FilterTab = "all" | "self" | "proxy" | "stripe" | "expiring";

const PLAN_LABEL: Record<string, string> = {
  free: "FREE",
  organizer: "STANDARD",
  standard: "STANDARD",
  game: "GAME",
  team: "TEAM",
};

/** 運営が代わりに作った主催者ページ（付与の理由に「代わりに」と書いている） */
export function isProxyOrganizer(o: Pick<OrganizerRow, "manualGrantReason">): boolean {
  return /代わりに/.test(o.manualGrantReason ?? "");
}

function daysLeft(iso: string | null): number | null {
  if (!iso) return null;
  return (new Date(iso).getTime() - Date.now()) / 86_400_000;
}

function fmtDate(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" }) : "—";
}

/** 「STANDARD・手動（3/24まで）」のような、プランと支払いを1つにまとめた表示 */
function PlanCell({ o }: { o: OrganizerRow }) {
  const plan = PLAN_LABEL[o.currentPlan] ?? o.currentPlan.toUpperCase();
  const left = daysLeft(o.manualGrantExpiresAt);
  const expired = left != null && left < 0;
  const soon = o.manualGrantActive && left != null && left >= 0 && left <= 7;
  const source = o.billingSource === "stripe" ? "Stripe" : o.billingSource === "manual" ? "手動" : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 whitespace-nowrap">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
          o.currentPlan === "free" ? "bg-slate-100 text-slate-600" : o.billingSource === "stripe" ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100" : "bg-sky-50 text-sky-700 ring-1 ring-sky-100"
        }`}
      >
        {plan}
      </span>
      {source ? <span className="text-[11px] text-[#5a7868]">{source}</span> : null}
      {o.manualGrantExpiresAt ? (
        <span className={`text-[11px] ${expired ? "font-bold text-red-600" : soon ? "font-bold text-amber-600" : "text-[#7a9888]"}`}>
          {expired ? "期限切れ" : `${fmtDate(o.manualGrantExpiresAt)}まで`}
        </span>
      ) : null}
    </span>
  );
}

export function OrganizersTable({
  organizers,
  compact = false,
}: {
  organizers: OrganizerRow[];
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterTab>("self");

  const counts = useMemo(() => {
    const c: Record<FilterTab, number> = { all: organizers.length, self: 0, proxy: 0, stripe: 0, expiring: 0 };
    for (const o of organizers) {
      if (isProxyOrganizer(o)) c.proxy += 1;
      else c.self += 1;
      if (o.billingSource === "stripe") c.stripe += 1;
      const left = daysLeft(o.manualGrantExpiresAt);
      if (o.manualGrantActive && left != null && left >= 0 && left <= 7) c.expiring += 1;
    }
    return c;
  }, [organizers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return organizers.filter((o) => {
      if (q) {
        const hay = `${o.organizationName ?? ""} ${o.contactEmail ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filter === "self") return !isProxyOrganizer(o);
      if (filter === "proxy") return isProxyOrganizer(o);
      if (filter === "stripe") return o.billingSource === "stripe";
      if (filter === "expiring") {
        const left = daysLeft(o.manualGrantExpiresAt);
        return o.manualGrantActive && left != null && left >= 0 && left <= 7;
      }
      return true;
    });
  }, [organizers, query, filter]);

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "self", label: "自分で登録" },
    { id: "proxy", label: "代わりに掲載" },
    { id: "stripe", label: "Stripe で支払い中" },
    { id: "expiring", label: "期限が7日以内" },
    { id: "all", label: "すべて" },
  ];

  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      <div className="space-y-2 rounded-lg bg-[#eaf2ec] p-2">
        <div className="-mx-0.5 flex gap-1 overflow-x-auto px-0.5 [scrollbar-width:none]">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={active}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${
                  active ? "bg-[#173f2c] text-white" : "bg-white text-[#3a5848] hover:bg-white/80"
                }`}
              >
                {tab.label}
                <span className={`ml-1 text-[11px] ${active ? "text-white/75" : "text-[#7a9888]"}`}>{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 w-full rounded-md border border-[#c8dcd0] bg-white px-3 text-[13px] text-[#0e1610] placeholder:text-[#9ab0a0] focus:outline-none focus:ring-1 focus:ring-[#173f2c] sm:w-72"
          placeholder="主催者名・メールで検索"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#d8e8dc] bg-white px-4 py-8 text-center text-[13px] text-[#7a9888]">
          条件に合う主催者はいません。
        </div>
      ) : (
        <>
          {/* スマホ：1人1枚のカード（押すと詳細） */}
          <ul className="space-y-2 md:hidden">
            {filtered.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/organizers/${o.id}`} className="block rounded-xl border border-[#d8e8dc] bg-white px-3.5 py-3 active:bg-[#f4faf6]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-bold text-[#0e1610]">{o.organizationName ?? "主催者"}</p>
                      <p className="truncate text-[12px] text-[#5a7868]">{o.contactEmail ?? "メールなし"}</p>
                    </div>
                    <span className="shrink-0 text-[18px] leading-none text-[#9ab0a0]" aria-hidden>›</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <PlanCell o={o} />
                    <span className="text-[11.5px] text-[#7a9888]">イベント {o.eventCount}・更新 {fmtDate(o.updatedAt)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* PC・タブレット：列をしぼった表（行を押すと詳細） */}
          <div className="hidden overflow-x-auto rounded-lg border border-[#d8e8dc] bg-white md:block">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#e0ece4] bg-[#f4faf6] text-left text-[11.5px] text-[#7a9888]">
                  <th className="whitespace-nowrap px-3 py-2 font-semibold">主催者</th>
                  <th className="whitespace-nowrap px-3 py-2 font-semibold">プラン</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">イベント</th>
                  <th className="whitespace-nowrap px-3 py-2 font-semibold">更新</th>
                  <th className="w-px px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr key={o.id} className="border-b border-[#eef4f0] last:border-0 hover:bg-[#f4faf6]">
                    <td className="max-w-0 px-3 py-2.5">
                      <Link href={`/admin/organizers/${o.id}`} className="block min-w-0">
                        <span className="block truncate font-semibold text-[#0e1610] hover:underline">{o.organizationName ?? "主催者"}</span>
                        <span className="block truncate text-[11.5px] text-[#5a7868]">{o.contactEmail ?? "メールなし"}</span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <PlanCell o={o} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-[#5a7868]">{o.eventCount}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[12px] text-[#7a9888]">{fmtDate(o.updatedAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <Link
                        href={`/admin/organizers/${o.id}`}
                        className="inline-flex items-center rounded-md bg-[#173f2c] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#0e2a1d]"
                      >
                        詳細
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
