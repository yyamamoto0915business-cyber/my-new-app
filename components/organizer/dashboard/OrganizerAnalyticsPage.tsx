"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, Gamepad2, Heart, Megaphone, Store, Ticket, Truck, Users, Wallet, type LucideIcon } from "lucide-react";
import { ORG_SERIF, OrgEyebrow } from "@/components/organizer/mobile/organizer-theme";
import { cn } from "@/lib/utils";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
  type AnalyticsResult,
  type DayPoint,
  type ListingKind,
  type ListingStat,
  type MetricId,
} from "@/lib/organizer/analytics";

type Data = AnalyticsResult & {
  has: { events: boolean; stores: boolean; recruitments: boolean; games: boolean };
  focus: MetricId[];
  listings: ListingStat[];
  breakdown: { tickets: number; pos: number; fees: number };
  coupons: { claimed: number; hasAny: boolean };
};

const METRICS: {
  id: MetricId;
  label: string;
  unit: (n: number) => string;
  Icon: LucideIcon;
  color: string;
  bg: string;
}[] = [
  { id: "participants", label: "参加者", unit: (n) => `${n.toLocaleString("ja-JP")}人`, Icon: Users, color: "#2f7d4e", bg: "#e6f3ea" },
  { id: "sales", label: "売上", unit: (n) => `¥${n.toLocaleString("ja-JP")}`, Icon: Wallet, color: "#b07a1c", bg: "#fdf3dc" },
  { id: "views", label: "見られた", unit: (n) => `${n.toLocaleString("ja-JP")}回`, Icon: Eye, color: "#2f6fae", bg: "#e6f1fa" },
  { id: "applications", label: "申込・応募", unit: (n) => `${n.toLocaleString("ja-JP")}件`, Icon: CalendarDays, color: "#2f7d4e", bg: "#e6f3ea" },
  { id: "coupons", label: "クーポン使用", unit: (n) => `${n.toLocaleString("ja-JP")}回`, Icon: Ticket, color: "#b0742a", bg: "#fbf1e3" },
  { id: "follows", label: "フォロワー", unit: (n) => `${n > 0 ? "+" : ""}${n.toLocaleString("ja-JP")}人`, Icon: Heart, color: "#b5483b", bg: "#fbeceb" },
  { id: "plays", label: "遊んだ人", unit: (n) => `${n.toLocaleString("ja-JP")}人`, Icon: Gamepad2, color: "#6b4fa0", bg: "#f1ecf8" },
];

/** グラフが 0 だけのときの説明（何をすると増えるか） */
const EMPTY_HINT: Record<MetricId, string> = {
  participants: "当日の受付でQRを読み取ると、ここに数えられます",
  sales: "レジの会計やイベントの参加費の支払いがあると出ます",
  views: "イベント・お店・募集のページが開かれると数えます",
  applications: "参加の申し込みや募集への応募があると出ます",
  coupons: "お店のクーポンが使われると数えます。クーポンはお店の管理の「クーポン」から作れます",
  follows: "あなたをフォローした人の数です。お知らせや投稿を出すと増えやすくなります",
  plays: "ゲームに参加した人の数です",
};

/** 2026-11-14 → 11/14 */
function md(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

/**
 * 前の期間とのちがい。％ではなく「前の期間より +3人」のように数で出す
 * （前は 0 のときに「前の期間：なし」、減ったときに赤い「-100%」が出て、こわく見えた）
 */
function Change({ value, previous, unit }: { value: number; previous: number; unit: (n: number) => string }) {
  if (value === 0 && previous === 0) {
    return <span className="text-[11.5px] font-medium text-[#9aa29c]">前も 0</span>;
  }
  const diff = value - previous;
  if (diff === 0) return <span className="text-[11.5px] font-medium text-[#6b776f]">前と同じ</span>;
  return (
    <span className={cn("text-[11.5px] font-semibold", diff > 0 ? "text-[#1f7a4a]" : "text-[#8a6d3b]")}>
      {diff > 0 ? "▲ " : "▼ "}前より {diff > 0 ? "+" : "−"}
      {unit(Math.abs(diff)).replace(/^\+/, "")}
    </span>
  );
}

/** 日ごとの推移（1本の線）。指でなぞる・カーソルを当てると、その日の数が出る */
function TrendChart({ points, metric }: { points: DayPoint[]; metric: (typeof METRICS)[number] }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(240, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const height = 200;
  // 右は最後の日付（11/18 など）が切れないように広めにとる
  const pad = { l: 40, r: 22, t: 14, b: 26 };
  const values = points.map((p) => p[metric.id]);
  const max = Math.max(1, ...values);
  // 目盛りは0と、きりのいい上限の半分・上限
  const niceMax = (() => {
    const pow = 10 ** Math.floor(Math.log10(max));
    const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= max) ?? 10;
    return step * pow;
  })();
  const x = (i: number) =>
    pad.l + (points.length <= 1 ? (width - pad.l - pad.r) / 2 : (i * (width - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (1 - v / niceMax) * (height - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[metric.id]).toFixed(1)}`).join(" ");
  const area = points.length
    ? `${line} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`
    : "";
  const tickEvery = Math.max(1, Math.ceil(points.length / 5));
  const showDots = points.length <= 14;

  function onMove(clientX: number) {
    const el = boxRef.current;
    if (!el || !points.length) return;
    const rx = clientX - el.getBoundingClientRect().left;
    const i = Math.round(((rx - pad.l) / (width - pad.l - pad.r)) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  const hp = hover != null ? points[hover] : null;
  if (points.length > 0 && values.every((v) => v === 0)) {
    return (
      <div className="flex h-[160px] flex-col items-center justify-center rounded-[14px] bg-[#f7f8f5] px-4 text-center">
        <p className="text-[13.5px] font-bold text-[#3f5146]">この期間の{metric.label}はまだありません</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#7b877f]">{EMPTY_HINT[metric.id]}</p>
      </div>
    );
  }
  return (
    <div
      ref={boxRef}
      className="relative touch-pan-y select-none"
      onPointerMove={(e) => onMove(e.clientX)}
      onPointerDown={(e) => onMove(e.clientX)}
      onPointerLeave={() => setHover(null)}
    >
      <svg width={width} height={height} role="img" aria-label={`${metric.label}の日ごとの推移`}>
        {[0, niceMax / 2, niceMax].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="#eef1ec" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#8a958d">
              {metric.id === "sales" && t >= 10000 ? `${t / 10000}万` : t.toLocaleString("ja-JP")}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % tickEvery === 0 || i === points.length - 1 ? (
            <text key={p.day} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="#8a958d">
              {md(p.day)}
            </text>
          ) : null
        )}
        <path d={area} fill={metric.color} fillOpacity={0.1} />
        <path d={line} fill="none" stroke={metric.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {showDots
          ? points.map((p, i) => (
              <circle key={p.day} cx={x(i)} cy={y(p[metric.id])} r={4} fill="#fff" stroke={metric.color} strokeWidth={2} />
            ))
          : null}
        {hp != null && hover != null ? (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} stroke="#c9d3cc" strokeWidth={1} />
            <circle cx={x(hover)} cy={y(hp[metric.id])} r={5} fill={metric.color} stroke="#fff" strokeWidth={2} />
          </g>
        ) : null}
      </svg>
      {hp != null && hover != null ? (
        <div
          className="pointer-events-none absolute top-1 rounded-[10px] border border-[#e3e8e3] bg-white px-2.5 py-1.5 text-[12px] shadow-[0_4px_12px_rgba(22,56,40,0.12)]"
          style={{ left: Math.min(Math.max(x(hover) - 50, 0), width - 110) }}
        >
          <p className="m-0 text-[11px] text-[#6b776f]">{md(hp.day)}</p>
          <p className="m-0 font-bold text-[#163828]">{metric.unit(hp[metric.id])}</p>
        </div>
      ) : null}
    </div>
  );
}

const KIND: Record<ListingKind, { label: string; Icon: LucideIcon }> = {
  event: { label: "イベント", Icon: CalendarDays },
  store: { label: "お店・教室", Icon: Store },
  kitchen_car: { label: "キッチンカー", Icon: Truck },
  recruitment: { label: "募集", Icon: Megaphone },
  vendor: { label: "出店者募集", Icon: Megaphone },
  game: { label: "ゲーム", Icon: Gamepad2 },
};

/** 前の期間とくらべた増え方（％）。前が0なら出さない */
function UpPct({ now, prev }: { now: number; prev: number }) {
  if (prev <= 0 || now === prev) return null;
  const pct = Math.round(((now - prev) / prev) * 100);
  return (
    <span className={cn("text-[11px] font-bold tabular-nums", pct > 0 ? "text-[#2f7d4e]" : "text-[#b0742a]")}>
      {pct > 0 ? `▲${pct}%` : `▼${-pct}%`}
    </span>
  );
}

/**
 * 主催者のダッシュボード（ホームの「くわしい数字を見る」から開く）。
 * ① 持っている掲載に合わせた大きな数字3つ＋推移 ② 掲載ごと（よく見られている順・押すと管理へ）③ くわしい数字（開いたときだけ）。
 * 数字の決め方は lib/organizer/analytics.ts。
 */
export function OrganizerAnalyticsPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("7d");
  const [metricId, setMetricId] = useState<MetricId | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/organizer/analytics?${new URLSearchParams({ period })}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(json.error ?? "数字を読み込めませんでした");
        return json as Data;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  const focus = data?.focus?.length ? data.focus : (["applications", "sales", "views"] as MetricId[]);
  const selectedId = metricId && focus.includes(metricId) ? metricId : focus[0]!;
  const metric = METRICS.find((m) => m.id === selectedId) ?? METRICS[0]!;
  const rangeLabel = useMemo(() => (data ? `${md(data.period.from)}〜${md(data.period.to)}` : ""), [data]);
  const listings = data?.listings ?? [];
  const shown = showAll ? listings : listings.slice(0, 5);

  // くわしい数字：上の3つに入っていない数字と、売上の内訳など
  const moreRows: { label: string; value: string }[] = [];
  if (data) {
    const k = data.kpis;
    const unit = (id: MetricId, n: number) => METRICS.find((m) => m.id === id)!.unit(n);
    if (data.has.events && !focus.includes("participants")) moreRows.push({ label: "参加者（当日の受付）", value: unit("participants", k.participants.value) });
    if (data.has.events || k.sales.value > 0) {
      if (!focus.includes("sales")) moreRows.push({ label: "売上", value: unit("sales", k.sales.value) });
      if (data.breakdown.tickets) moreRows.push({ label: "　うち チケット", value: unit("sales", data.breakdown.tickets) });
      if (data.breakdown.pos) moreRows.push({ label: "　うち レジ", value: unit("sales", data.breakdown.pos) });
      if (data.breakdown.fees) moreRows.push({ label: "　うち 出店料", value: unit("sales", data.breakdown.fees) });
    }
    if (data.coupons.hasAny) {
      moreRows.push({ label: "クーポンの受け取り", value: `${data.coupons.claimed.toLocaleString("ja-JP")}回` });
      if (!focus.includes("coupons")) moreRows.push({ label: "クーポンの使用", value: unit("coupons", k.coupons.value) });
      if (data.coupons.claimed > 0) moreRows.push({ label: "使われた割合", value: `${Math.round((k.coupons.value / data.coupons.claimed) * 100)}%` });
    }
    if (data.has.games && !focus.includes("plays")) moreRows.push({ label: "ゲームで遊んだ人", value: unit("plays", k.plays.value) });
    if (!focus.includes("applications") && (data.has.events || data.has.recruitments)) moreRows.push({ label: "申込・応募", value: unit("applications", k.applications.value) });
    if (!focus.includes("follows")) moreRows.push({ label: "フォロワー", value: unit("follows", k.follows.value) });
    if (!focus.includes("views")) moreRows.push({ label: "見られた", value: unit("views", k.views.value) });
  }
  const sel = data?.kpis[selectedId];
  const selPct = sel && sel.previous > 0 ? Math.round(((sel.value - sel.previous) / sel.previous) * 100) : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-24 pc:pb-6">
      <header className="flex items-start gap-2.5 pt-1">
        <Link
          href="/organizer/home"
          aria-label="ホームに戻る"
          className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6e2d6] bg-white text-[#173f2c]"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <OrgEyebrow>DASHBOARD</OrgEyebrow>
          <h1 className="mt-1 text-[21px] font-bold leading-tight tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
            ダッシュボード
          </h1>
        </div>
      </header>

      <div role="tablist" aria-label="期間" className="grid grid-cols-4 gap-1 rounded-full bg-[#eef3ef] p-1">
        {ANALYTICS_PERIODS.map((p) => {
          const on = period === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPeriod(p.id)}
              className={cn(
                "min-h-[38px] whitespace-nowrap rounded-full text-[13px] font-semibold transition",
                on ? "bg-[#173f2c] text-[#f6ebc8] shadow-[0_3px_8px_rgba(14,42,29,0.22)]" : "text-[#5f6d64]"
              )}
            >
              {p.label.replace("直近", "")}
            </button>
          );
        })}
      </div>

      {error ? (
        <p className="rounded-[16px] border border-[#f1d9c4] bg-[#fdf6ef] px-4 py-4 text-[13px] text-[#7a5a3a]">{error}</p>
      ) : !data ? (
        <div className="space-y-3">
          <div className="h-[300px] animate-pulse rounded-[18px] bg-[#e8ede4]" />
          <div className="h-[180px] animate-pulse rounded-[18px] bg-[#e8ede4]" />
        </div>
      ) : (
        <>
          {/* ① 大きな数字3つ（押すと下の推移が変わる） */}
          <div
            className={cn(
              "relative overflow-hidden rounded-[18px] border border-[#e6e2d6] bg-white shadow-[0_3px_10px_rgba(22,56,40,0.05)]",
              loading && "opacity-60"
            )}
          >
            <span className="pointer-events-none absolute inset-x-5 top-0 z-10 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#c9a54e] to-transparent" aria-hidden />
            <div className="grid grid-cols-3" role="group" aria-label="期間の数字（押すと推移が変わります）">
              {focus.map((id, idx) => {
                const m = METRICS.find((x) => x.id === id)!;
                const k = data.kpis[id];
                const selected = id === selectedId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMetricId(id)}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex min-w-0 flex-col items-start gap-1 px-3 py-3 text-left transition active:bg-[#f7f5ee]",
                      idx < 2 && "border-r border-[#f0ede4]",
                      selected && "bg-[#f4f8f5]"
                    )}
                  >
                    {selected ? <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-[#173f2c]" aria-hidden /> : null}
                    <span className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-[#5f6d64]">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: m.bg, color: m.color }} aria-hidden>
                        <m.Icon className="h-3 w-3" />
                      </span>
                      <span className="truncate">{m.label}</span>
                    </span>
                    <span className="max-w-full truncate text-[19px] font-bold leading-tight tracking-tight text-[#173f2c] tabular-nums">{m.unit(k.value)}</span>
                    {id === "views" && data.viewsSince == null ? (
                      <span className="text-[11px] font-medium text-[#9aa29c]">準備中</span>
                    ) : (
                      <Change value={k.value} previous={k.previous} unit={m.unit} />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="border-t border-[#f0ede4] px-3 pb-2 pt-3">
              <TrendChart points={data.series} metric={metric} />
            </div>
            <p className="flex items-baseline justify-between gap-2 border-t border-[#f0ede4] px-3.5 py-2 text-[11.5px] text-[#6b776f]">
              <span>
                {selPct == null
                  ? `${metric.label}の日ごとの動き`
                  : `${metric.label}は、前の期間より `}
                {selPct != null ? (
                  <b className="text-[#173f2c]">
                    {Math.abs(selPct)}% {selPct >= 0 ? "増えました" : "減りました"}
                  </b>
                ) : null}
              </span>
              <span className="shrink-0 tabular-nums text-[#9aa29c]">{rangeLabel}</span>
            </p>
          </div>

          {/* ② 掲載ごと */}
          <section aria-labelledby="listings-heading" className="space-y-2">
            <h2 id="listings-heading" className="flex items-baseline justify-between gap-2 px-1">
              <span className="text-[16px] font-bold text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
                掲載ごと
              </span>
              <span className="text-[12px] text-[#7b877f]">よく見られている順</span>
            </h2>
            {listings.length === 0 ? (
              <div className="rounded-[18px] border border-[#ebeee8] bg-white px-4 py-5 text-center">
                <p className="text-[13.5px] font-bold text-[#3f5146]">まだ掲載がありません</p>
                <p className="mt-1 text-[11.5px] text-[#7b877f]">下の「新しく掲載」から、イベントやお店を載せると、ここに数字が出ます</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#f0ede4] overflow-hidden rounded-[18px] border border-[#e6e2d6] bg-white shadow-[0_3px_10px_rgba(22,56,40,0.05)]">
                {shown.map((r) => {
                  const K = KIND[r.kind];
                  return (
                    <li key={`${r.kind}:${r.id}`}>
                      <Link href={r.href} className="flex items-start gap-3 px-3.5 py-3 active:bg-[#f7f5ee]">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4ef] text-[#173f2c]" aria-hidden>
                          <K.Icon className="h-[18px] w-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 rounded-full bg-[#f3f1ea] px-1.5 py-px text-[10px] font-bold text-[#7b877f]">{K.label}</span>
                            <span className="truncate text-[14px] font-semibold text-[#1f2a24]">{r.name}</span>
                          </span>
                          <span className="mt-0.5 flex items-baseline gap-2">
                            <span className="text-[15px] font-bold text-[#173f2c] tabular-nums">
                              {r.main.label} {r.main.value.toLocaleString("ja-JP")}
                              {r.main.unit}
                            </span>
                            <UpPct now={r.main.value} prev={r.mainPrev} />
                          </span>
                          {r.sub.length ? <span className="block text-[12px] text-[#6b776f]">{r.sub.join("・")}</span> : null}
                          {r.hint ? (
                            <span className="mt-1.5 block rounded-[10px] bg-[#fbf5e3] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#7a5f1c]">{r.hint}</span>
                          ) : null}
                        </span>
                        <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-[#a3ada6]" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
                {listings.length > 5 ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      className="flex min-h-[44px] w-full items-center justify-center gap-1 text-[12.5px] font-bold text-[#2f6b47]"
                    >
                      {showAll ? "少なくする" : `ほかの掲載も見る（あと${listings.length - 5}件）`}
                      <ChevronDown className={cn("h-4 w-4 transition", showAll && "rotate-180")} aria-hidden />
                    </button>
                  </li>
                ) : null}
              </ul>
            )}
          </section>

          {/* ③ くわしい数字（開いたときだけ） */}
          {moreRows.length ? (
            <details className="rounded-[14px] border border-[#ebeee8] bg-white px-3.5 py-2.5 text-[13px] text-[#3f5146]">
              <summary className="cursor-pointer text-[13.5px] font-semibold text-[#173f2c]">くわしい数字（売上の内訳など）</summary>
              <dl className="mt-1.5 divide-y divide-[#f1f3ef]">
                {moreRows.map((m) => (
                  <div key={m.label} className="flex items-baseline justify-between gap-3 py-2">
                    <dt className="shrink-0 whitespace-pre text-[12px] text-[#6b776f]">{m.label}</dt>
                    <dd className="text-right text-[13px] font-semibold tabular-nums text-[#1f2a24]">{m.value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}

          <details className="rounded-[14px] border border-[#ebeee8] bg-white px-3.5 py-2.5 text-[13px] text-[#3f5146]">
            <summary className="cursor-pointer text-[13.5px] font-semibold text-[#173f2c]">数字の数え方</summary>
            <ul className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-[#6b776f]">
              <li>上の3つは、載せている掲載（イベント・お店・ゲーム・募集）に合わせて選んでいます。</li>
              <li>申込・応募は、イベントへの参加申し込みと募集への応募の合計です。</li>
              <li>売上は、レジの会計・イベントの参加費・出店料（どれも支払い済み）の合計です。返金した分は入りません。</li>
              <li>クーポン使用は、お店のクーポンが「使う」になった回数です。フォロワーは、この期間にフォローした人の数です。</li>
              <li>遊んだ人は、ゲームに参加した人の数です。クリアした人などは、ゲームの効果の画面で見られます。</li>
              <li>
                <BarChart3 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
                見られたは、イベント・お店・募集のページが開かれた回数です
                {data.viewsSince ? `（${md(data.viewsSince)}から数えています）` : "（ただいま準備中です）"}。
              </li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
