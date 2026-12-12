"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, Gift, Loader2, Pencil, Plus, Search, Ticket, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import {
  COUPON_CONDITIONS_MAX,
  COUPON_DETAIL_MAX,
  COUPON_TITLE_MAX,
  type CouponClaim,
  type CouponRedeemMode,
  type StoreCouponWithStats,
} from "@/lib/stores/coupon-shared";

/**
 * お店の管理画面の「クーポン」。お店が毎日の営業で配るクーポン（1人1回）。
 * 作る・直す・公開／非公開・消す、受け取った人の一覧から「使用済みにする」。
 * ゲームのクリア特典とは別のもの。
 */

type Draft = {
  title: string;
  detail: string;
  conditions: string;
  startsOn: string;
  endsOn: string;
  limitOn: boolean;
  totalLimit: string;
  redeemMode: CouponRedeemMode;
};

const EMPTY: Draft = { title: "", detail: "", conditions: "", startsOn: "", endsOn: "", limitOn: false, totalLimit: "50", redeemMode: "self" };

const TEMPLATES: { label: string; draft: Partial<Draft> }[] = [
  { label: "はじめての方", draft: { title: "はじめての方 特典", detail: "初回のご利用がおトクになります", conditions: "はじめての方のみ" } },
  { label: "学生割引", draft: { title: "学生割引", detail: "学生の方は10%OFF", conditions: "学生証をご提示ください" } },
  { label: "ドリンク1杯", draft: { title: "ドリンク1杯サービス", detail: "ご利用の方にドリンクを1杯サービス" } },
];

function md(ymd: string | null): string {
  if (!ymd) return "";
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

function todayJst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

function stateOf(c: StoreCouponWithStats, today: string): { label: string; tone: string } {
  if (c.status === "hidden") return { label: "非公開", tone: "bg-[#eef1ec] text-[#6b776f]" };
  if (c.endsOn && today > c.endsOn) return { label: "期間終了", tone: "bg-[#eef1ec] text-[#6b776f]" };
  if (c.startsOn && today < c.startsOn) return { label: `${md(c.startsOn)}から`, tone: "bg-[#fbf3dc] text-[#8a6a1c]" };
  if (c.totalLimit != null && c.claimed >= c.totalLimit) return { label: "配布終了", tone: "bg-[#eef1ec] text-[#6b776f]" };
  return { label: "配布中", tone: "bg-[#e6f4ea] text-[#1f6a42]" };
}

type PeriodId = "none" | "today" | "week" | "month" | "custom";
const PERIOD_OPTIONS: { id: PeriodId; label: string }[] = [
  { id: "none", label: "期限なし" },
  { id: "today", label: "今日だけ" },
  { id: "week", label: "1週間" },
  { id: "month", label: "今月末まで" },
  { id: "custom", label: "日付を選ぶ" },
];

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function monthEnd(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function periodIdOf(d: Pick<Draft, "startsOn" | "endsOn">, today: string): PeriodId {
  if (d.startsOn) return "custom";
  if (!d.endsOn) return "none";
  if (d.endsOn === today) return "today";
  if (d.endsOn === addDays(today, 6)) return "week";
  if (d.endsOn === monthEnd(today)) return "month";
  return "custom";
}

function periodNote(d: Pick<Draft, "startsOn" | "endsOn">): string {
  if (!d.endsOn) return "いつまでも使えます。あとから変えられます";
  return `${md(d.endsOn)}まで使えます`;
}

/** 作りながら「お客さんにはこう見える」を出す（お店のページのチケットと同じ形） */
function CouponPreview({ draft }: { draft: Draft }) {
  const period = draft.startsOn && draft.endsOn ? `${md(draft.startsOn)}〜${md(draft.endsOn)}` : draft.endsOn ? `${md(draft.endsOn)}まで` : draft.startsOn ? `${md(draft.startsOn)}から` : null;
  return (
    <div>
      <p className="mb-1.5 text-[12px] font-bold text-[#8a7340]">お客さんにはこう見えます</p>
      <div className="relative flex overflow-hidden rounded-[16px] border border-[#ead9a6] bg-gradient-to-br from-[#fffaf0] to-[#fbefd2]">
        <div className="relative flex w-[52px] shrink-0 flex-col items-center justify-center bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]">
          <Ticket className="size-4.5" aria-hidden />
          <span className="mt-1 text-[8.5px] font-bold tracking-[0.2em]">COUPON</span>
        </div>
        <div className="min-w-0 flex-1 px-3.5 py-3">
          <p className={cn("font-serif text-[16px] font-semibold leading-snug [overflow-wrap:anywhere] [word-break:keep-all]", draft.title.trim() ? "text-[#163828]" : "text-[#b9b2a0]")}>
            {draft.title.trim() || "クーポンの名前"}
          </p>
          {draft.detail.trim() ? <p className="mt-0.5 text-[12px] leading-relaxed text-[#5b4a1c]">{draft.detail}</p> : null}
          <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] font-semibold text-[#8a7340]">
            {period ? <span>{period}</span> : null}
            <span>1人1回</span>
            {draft.limitOn && draft.totalLimit ? <span>先着{draft.totalLimit}枚</span> : null}
          </p>
          <span className="mt-2 inline-flex h-8 items-center rounded-[10px] bg-[#c9a54e] px-3 text-[12px] font-bold text-[#173f2c]">受け取る</span>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-[12px] border border-[#dbe3dc] bg-white px-3 py-2.5 text-[16px] text-[#163828] outline-none focus:border-[#2f7d4e] min-[900px]:text-[14px]";

export function StoreCouponsPanel({
  storeId,
  storeStatus,
  createSignal = 0,
}: {
  storeId: string;
  storeStatus: string;
  /** 増えたら「新しいクーポン」の入力をすぐ開く（スマホの「クーポンを作る」から） */
  createSignal?: number;
}) {
  const [coupons, setCoupons] = useState<StoreCouponWithStats[] | null>(null);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(
    createSignal > 0 ? { id: null, draft: EMPTY } : null,
  );
  useEffect(() => {
    if (createSignal > 0) setEditing((cur) => cur ?? { id: null, draft: EMPTY });
  }, [createSignal]);
  const [saving, setSaving] = useState(false);
  /** 期間のボタン：日付を選ぶを押したときだけ日付の欄を出す */
  const [customPeriod, setCustomPeriod] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const periodChoice: PeriodId = editing ? (customPeriod ? "custom" : periodIdOf(editing.draft, todayJst())) : "none";
  function choosePeriod(id: PeriodId) {
    if (id === "custom") {
      setCustomPeriod(true);
      return;
    }
    setCustomPeriod(false);
    const t = todayJst();
    setD({ startsOn: "", endsOn: id === "none" ? "" : id === "today" ? t : id === "week" ? addDays(t, 6) : monthEnd(t) });
  }
  const [redeemId, setRedeemId] = useState<string | null>(null);
  const today = useMemo(() => todayJst(), []);

  const load = useCallback(async () => {
    try {
      const res = await fetchWithTimeout(`/api/organizer/stores/${storeId}/coupons`, { cache: "no-store" }, 10000);
      const j = (await res.json().catch(() => ({}))) as { coupons?: StoreCouponWithStats[]; ready?: boolean; error?: string };
      if (!res.ok) throw new Error(j.error ?? "読み込めませんでした");
      setCoupons(j.coupons ?? []);
      setReady(j.ready !== false);
    } catch (e) {
      setError((e as Error).message);
      setCoupons((cur) => cur ?? []);
    }
  }, [storeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!editing || saving) return;
    const d = editing.draft;
    if (!d.title.trim()) {
      setError("クーポンの名前を入れてください");
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      title: d.title,
      detail: d.detail || null,
      conditions: d.conditions || null,
      startsOn: d.startsOn || null,
      endsOn: d.endsOn || null,
      totalLimit: d.limitOn ? Number(d.totalLimit) || null : null,
      redeemMode: d.redeemMode,
    };
    try {
      const res = await fetch(
        editing.id ? `/api/organizer/stores/${storeId}/coupons/${editing.id}` : `/api/organizer/stores/${storeId}/coupons`,
        { method: editing.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
      );
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "保存できませんでした");
      setEditing(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function patch(c: StoreCouponWithStats, body: Record<string, unknown>) {
    setError(null);
    const res = await fetch(`/api/organizer/stores/${storeId}/coupons/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) setError(j.error ?? "保存できませんでした");
    await load();
  }

  async function remove(c: StoreCouponWithStats) {
    const note = c.claimed > 0 ? `\n受け取った${c.claimed}人のクーポンも使えなくなります。` : "";
    if (!window.confirm(`「${c.title}」を消します。もとに戻せません。${note}\nよろしいですか？`)) return;
    setError(null);
    const res = await fetch(`/api/organizer/stores/${storeId}/coupons/${c.id}`, { method: "DELETE" });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) setError(j.error ?? "消せませんでした");
    await load();
  }

  function startEdit(c: StoreCouponWithStats) {
    setCustomPeriod(Boolean(c.startsOn) || periodIdOf({ startsOn: c.startsOn ?? "", endsOn: c.endsOn ?? "" }, todayJst()) === "custom");
    setMoreOpen(Boolean(c.conditions) || c.totalLimit != null);
    setEditing({
      id: c.id,
      draft: {
        title: c.title,
        detail: c.detail ?? "",
        conditions: c.conditions ?? "",
        startsOn: c.startsOn ?? "",
        endsOn: c.endsOn ?? "",
        limitOn: c.totalLimit != null,
        totalLimit: String(c.totalLimit ?? 50),
        redeemMode: c.redeemMode,
      },
    });
  }

  const setD = (patchD: Partial<Draft>) => setEditing((cur) => (cur ? { ...cur, draft: { ...cur.draft, ...patchD } } : cur));
  const redeeming = coupons?.find((c) => c.id === redeemId) ?? null;

  return (
    <section className="org-store-mgmt__panel" aria-labelledby="store-coupons-heading">
      <div className="org-store-mgmt__panel-head flex-wrap gap-2">
        <div className="min-w-0">
          <h2 id="store-coupons-heading" className="org-store-mgmt__panel-title">
            クーポン
          </h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5f6d64]">
            お店のページに出て、お客さんが受け取ってお店で使います（1人1回）。
          </p>
        </div>
        {!editing && ready ? (
          <button
            type="button"
            onClick={() => {
              setCustomPeriod(false);
              setMoreOpen(false);
              setEditing({ id: null, draft: EMPTY });
            }}
            className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8]"
          >
            <Plus className="size-4" aria-hidden />
            クーポンを作る
          </button>
        ) : null}
      </div>

      {storeStatus !== "public" && (coupons?.length ?? 0) > 0 ? (
        <p className="mt-2 rounded-[12px] bg-[#fbf5e3] px-3 py-2 text-[12.5px] font-semibold text-[#7a5f1c]">
          お店を公開すると、お客さんが受け取れるようになります。
        </p>
      ) : null}
      {!ready ? (
        <p className="mt-3 rounded-[12px] bg-[#fdf6ef] px-3 py-3 text-[13px] text-[#7a5a3a]">クーポンの準備ができていません（運営にお知らせください）。</p>
      ) : null}
      {error ? (
        <p className="mt-2 rounded-[10px] bg-red-50 px-3 py-2 text-[12.5px] text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {/* 作る・直す */}
      {editing ? (
        <div className="mt-3 space-y-3 rounded-[18px] border border-[#ead9a6] bg-[#fffbf1] p-3.5 min-[900px]:p-4">
          <p className="text-[14px] font-bold text-[#163828]">{editing.id ? "クーポンを直す" : "新しいクーポン"}</p>
          {!editing.id ? (
            <div className="flex flex-wrap gap-1.5">
              <span className="self-center text-[12px] font-semibold text-[#8a7340]">ひな形：</span>
              {TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => setD(t.draft)}
                  className="rounded-full border border-[#e4d3a3] bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#7a5f1c]"
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : null}
          <label className="block">
            <span className="mb-1 flex justify-between text-[12.5px] font-bold text-[#344a3c]">
              名前<span className="font-semibold text-[#8a968c]">{editing.draft.title.length}/{COUPON_TITLE_MAX}</span>
            </span>
            <input value={editing.draft.title} maxLength={COUPON_TITLE_MAX} onChange={(e) => setD({ title: e.target.value })} placeholder="例：はじめての方 1時間無料" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-[12.5px] font-bold text-[#344a3c]">
              内容<span className="font-semibold text-[#8a968c]">{editing.draft.detail.length}/{COUPON_DETAIL_MAX}</span>
            </span>
            <textarea value={editing.draft.detail} maxLength={COUPON_DETAIL_MAX} rows={2} onChange={(e) => setD({ detail: e.target.value })} placeholder="例：オープン席の最初の1時間が無料になります" className={cn(inputCls, "resize-none leading-relaxed")} />
          </label>
          <div>
            <p className="mb-1.5 text-[12.5px] font-bold text-[#344a3c]">使える期間</p>
            <div className="flex flex-wrap gap-1.5">
              {PERIOD_OPTIONS.map((o) => {
                const on = periodChoice === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => choosePeriod(o.id)}
                    aria-pressed={on}
                    className={cn(
                      "min-h-[38px] rounded-full border px-3.5 text-[13px] font-bold",
                      on ? "border-[#173f2c] bg-[#173f2c] text-[#f6ebc8]" : "border-[#dbe3dc] bg-white text-[#344a3c]",
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            {periodChoice === "custom" ? (
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-[12px] font-bold text-[#5f6d64]">始まる日</span>
                  <input type="date" value={editing.draft.startsOn} onChange={(e) => setD({ startsOn: e.target.value })} className={inputCls} />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[12px] font-bold text-[#5f6d64]">最後の日</span>
                  <input type="date" value={editing.draft.endsOn} onChange={(e) => setD({ endsOn: e.target.value })} className={inputCls} />
                </label>
              </div>
            ) : (
              <p className="mt-1.5 text-[11.5px] text-[#8a968c]">{periodNote(editing.draft)}</p>
            )}
          </div>

          <details className="group rounded-[14px] border border-[#e6e1d2] bg-white" open={moreOpen} onToggle={(e) => setMoreOpen((e.target as HTMLDetailsElement).open)}>
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between px-3.5 text-[13px] font-bold text-[#344a3c] [&::-webkit-details-marker]:hidden">
              <span>
                くわしく決める
                <span className="ml-1.5 text-[11.5px] font-semibold text-[#8a968c]">
                  {[editing.draft.conditions ? "条件あり" : "条件なし", editing.draft.limitOn ? `先着${editing.draft.totalLimit || "?"}枚` : "枚数の制限なし"].join("・")}
                </span>
              </span>
              <span className="text-[#8a968c] transition-transform group-open:rotate-180" aria-hidden>▾</span>
            </summary>
            <div className="space-y-3 border-t border-[#eee9da] px-3.5 pb-3.5 pt-3">
              <label className="block">
                <span className="mb-1 flex justify-between text-[12.5px] font-bold text-[#344a3c]">
                  条件（あれば）<span className="font-semibold text-[#8a968c]">{editing.draft.conditions.length}/{COUPON_CONDITIONS_MAX}</span>
                </span>
                <input value={editing.draft.conditions} maxLength={COUPON_CONDITIONS_MAX} onChange={(e) => setD({ conditions: e.target.value })} placeholder="例：はじめての方のみ・ほかの割引と併用できません" className={inputCls} />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-h-[40px] items-center gap-2 text-[13px] font-bold text-[#344a3c]">
                  <input type="checkbox" checked={editing.draft.limitOn} onChange={(e) => setD({ limitOn: e.target.checked })} className="size-4 accent-[#173f2c]" />
                  先着の枚数を決める
                </label>
                {editing.draft.limitOn ? (
                  <span className="flex items-center gap-1.5">
                    <input inputMode="numeric" value={editing.draft.totalLimit} onChange={(e) => setD({ totalLimit: e.target.value.replace(/\D/g, "").slice(0, 6) })} className={cn(inputCls, "w-24 text-right")} />
                    <span className="text-[13px] font-bold text-[#344a3c]">枚</span>
                  </span>
                ) : null}
              </div>
            </div>
          </details>
          <fieldset>
            <legend className="mb-1.5 text-[12.5px] font-bold text-[#344a3c]">使い方</legend>
            <div className="grid gap-2 min-[600px]:grid-cols-2">
              {(
                [
                  { id: "self", title: "お客さんが自分で「使う」を押す", note: "お店に人がいなくても使えます。使われたらベルにお知らせが届きます" },
                  { id: "staff", title: "お店の人がコードを確かめる", note: "この画面の「使用済みにする」で記録します" },
                ] as const
              ).map((o) => (
                <label
                  key={o.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-[14px] border px-3 py-2.5",
                    editing.draft.redeemMode === o.id ? "border-2 border-[#2f7d4e] bg-[#f3f9f5]" : "border-[#dbe3dc] bg-white",
                  )}
                >
                  <input type="radio" name="redeem" checked={editing.draft.redeemMode === o.id} onChange={() => setD({ redeemMode: o.id })} className="mt-1 accent-[#173f2c]" />
                  <span>
                    <span className="block text-[13.5px] font-bold text-[#163828]">{o.title}</span>
                    <span className="block text-[12px] text-[#5f6d64]">{o.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <CouponPreview draft={editing.draft} />
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] flex-1 rounded-[12px] border border-[#dbe3dc] bg-white text-[14px] font-bold text-[#344a3c]">
              やめる
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="flex min-h-[44px] flex-[2] items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14px] font-bold text-[#f6ebc8] disabled:opacity-60"
            >
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {editing.id ? "保存する" : "作って公開する"}
            </button>
          </div>
        </div>
      ) : null}

      {/* 一覧 */}
      {coupons === null ? (
        <div className="mt-3 h-24 animate-pulse rounded-[18px] bg-[#eef2ec]" />
      ) : coupons.length === 0 && !editing && ready ? (
        <div className="mt-3 flex flex-col items-center rounded-[18px] border border-dashed border-[#e4d3a3] bg-[#fffbf1] px-4 py-6 text-center">
          <Ticket className="size-7 text-[#c9a54e]" aria-hidden />
          <p className="mt-2 text-[14px] font-bold text-[#163828]">まだクーポンはありません</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f6d64]">「はじめての方 1時間無料」のようなクーポンを作ると、お店のページに出ます。</p>
        </div>
      ) : (
        <ul className="mt-3 grid gap-2.5 min-[900px]:grid-cols-2">
          {coupons.map((c) => {
            const st = stateOf(c, today);
            const period = c.startsOn && c.endsOn ? `${md(c.startsOn)}〜${md(c.endsOn)}` : c.endsOn ? `${md(c.endsOn)}まで` : c.startsOn ? `${md(c.startsOn)}から` : "期限なし";
            return (
              <li key={c.id} className="rounded-[16px] border border-[#e6e1d2] bg-white p-3.5 shadow-[0_2px_10px_rgba(22,56,40,0.04)]">
                <div className="flex items-start gap-2">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[#fbf3dc] text-[#b0913f]">
                    <Ticket className="size-4.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14.5px] font-bold text-[#163828]">{c.title}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", st.tone)}>{st.label}</span>
                    </p>
                    {c.detail ? <p className="mt-0.5 line-clamp-2 text-[12.5px] text-[#5f6d64]">{c.detail}</p> : null}
                    <p className="mt-1 text-[11.5px] font-semibold text-[#8a968c]">
                      {period}・{c.redeemMode === "self" ? "お客さんが自分で使う" : "お店がコードを確かめる"}
                    </p>
                  </div>
                </div>
                <p className="mt-2.5 flex gap-4 text-[12.5px] text-[#566358]">
                  <span>
                    受け取り <b className="text-[16px] tabular-nums text-[#163828]">{c.claimed}</b>
                    {c.totalLimit != null ? <span className="text-[#8a968c]"> / {c.totalLimit}</span> : null}
                  </span>
                  <span>
                    使用 <b className="text-[16px] tabular-nums text-[#163828]">{c.used}</b>
                  </span>
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  <button type="button" onClick={() => setRedeemId(c.id)} className="col-span-2 flex min-h-[40px] items-center justify-center gap-1 rounded-[10px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[12.5px] font-bold text-[#f6ebc8]">
                    <Gift className="size-4" aria-hidden />
                    受け取った人
                  </button>
                  <button type="button" onClick={() => startEdit(c)} aria-label="直す" className="flex min-h-[40px] items-center justify-center gap-1 rounded-[10px] border border-[#dbe5dd] bg-white text-[12px] font-bold text-[#173f2c]">
                    <Pencil className="size-3.5" aria-hidden />
                    直す
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void patch(c, { status: c.status === "public" ? "hidden" : "public" })}
                      aria-label={c.status === "public" ? "非公開にする" : "公開する"}
                      title={c.status === "public" ? "非公開にする" : "公開する"}
                      className="flex min-h-[40px] items-center justify-center rounded-[10px] border border-[#dbe5dd] bg-white text-[#173f2c]"
                    >
                      {c.status === "public" ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </button>
                    <button type="button" onClick={() => void remove(c)} aria-label="消す" title="消す" className="flex min-h-[40px] items-center justify-center rounded-[10px] border border-[#f1d4d4] bg-white text-[#b33]">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {redeeming ? <ClaimsSheet storeId={storeId} coupon={redeeming} onChanged={() => void load()} onClose={() => setRedeemId(null)} /> : null}
    </section>
  );
}

/** 受け取った人：コードか名前で探して「使用済みにする」 */
function ClaimsSheet({ storeId, coupon, onChanged, onClose }: { storeId: string; coupon: StoreCouponWithStats; onChanged: () => void; onClose: () => void }) {
  const [claims, setClaims] = useState<CouponClaim[] | null>(null);
  const [q, setQ] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchWithTimeout(`/api/organizer/stores/${storeId}/coupons/${coupon.id}/claims`, { cache: "no-store" }, 10000)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { claims?: CouponClaim[]; error?: string };
        if (!r.ok) throw new Error(j.error ?? "読み込めませんでした");
        if (alive) setClaims(j.claims ?? []);
      })
      .catch((e: Error) => alive && setError(e.message));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [storeId, coupon.id, onClose]);

  const list = useMemo(() => {
    const k = q.trim().toLowerCase().replace(/\s/g, "");
    const all = claims ?? [];
    const hit = k ? all.filter((c) => c.code.toLowerCase().includes(k) || c.nickname.toLowerCase().includes(k)) : all;
    return [...hit].sort((a, b) => Number(Boolean(a.usedAt)) - Number(Boolean(b.usedAt)));
  }, [claims, q]);

  async function markUsed(c: CouponClaim) {
    if (!window.confirm(`${c.nickname}さん（${c.code}）のクーポンを使用済みにします。よろしいですか？`)) return;
    setSavingId(c.id);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/stores/${storeId}/coupons/${coupon.id}/claims`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claimId: c.id }),
      });
      const j = (await res.json().catch(() => ({}))) as { claim?: CouponClaim; error?: string };
      if (!res.ok || !j.claim) throw new Error(j.error ?? "使用済みにできませんでした");
      setClaims((cur) => cur?.map((x) => (x.id === c.id ? j.claim! : x)) ?? cur);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingId(null);
    }
  }

  const unused = (claims ?? []).filter((c) => !c.usedAt).length;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 min-[900px]:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="受け取った人"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full flex-col rounded-t-[22px] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-xl min-[900px]:max-w-[520px] min-[900px]:rounded-[22px]"
      >
        <div className="flex items-start gap-2 border-b border-[#eef1ec] px-4 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-bold text-[#163828]">受け取った人</h3>
            <p className="truncate text-[12px] text-[#566358]">
              {coupon.title}・まだ使っていない {unused}人 / 受け取り {claims?.length ?? "…"}人
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="閉じる" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3f5f2] text-[#344a3c]">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="px-4 pt-3">
          <label className="flex h-11 items-center gap-2 rounded-[12px] border border-[#dbe5dd] bg-[#fafcf9] px-3">
            <Search className="h-4 w-4 text-[#8a968c]" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="コードか名前で探す" inputMode="search" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#a3ada6]" />
          </label>
          {error ? <p className="mt-2 text-[12.5px] text-[#b91c1c]">{error}</p> : null}
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-[#eef1ec] overflow-y-auto px-4 py-2">
          {claims === null && !error ? (
            <li className="py-6 text-center text-[13px] text-[#8a968c]">読み込んでいます…</li>
          ) : list.length === 0 ? (
            <li className="py-6 text-center text-[13px] text-[#8a968c]">{(claims?.length ?? 0) === 0 ? "まだ受け取った人はいません" : "見つかりません"}</li>
          ) : (
            list.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-[#163828]">{c.nickname}さん</p>
                  <p className="font-mono text-[13px] tracking-[0.12em] text-[#566358]">{c.code}</p>
                </div>
                {c.usedAt ? (
                  <span className="shrink-0 rounded-full bg-[#eef1ec] px-2.5 py-1 text-[12px] font-bold text-[#6b776f]">
                    使用済み{c.usedBy === "self" ? "（本人）" : ""}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={savingId === c.id}
                    onClick={() => void markUsed(c)}
                    className="min-h-[40px] shrink-0 rounded-[10px] bg-[#173f2c] px-3.5 text-[13px] font-bold text-[#f6ebc8] disabled:opacity-60"
                  >
                    {savingId === c.id ? "記録中…" : "使用済みにする"}
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
