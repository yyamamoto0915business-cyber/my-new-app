"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CreditCard, Loader2, RotateCcw, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Application } from "./ApplicationCard";

/**
 * 応募の管理（出店者募集・出店料をアプリで受け取るとき）：出店料の集まり具合の帯。
 * 「支払い済み 3/5店」と進み具合、まだのお店への催促、お店ごとの支払いと返金（1店ずつ）。
 */

const DUE = new Set(["accepted", "confirmed", "checked_in", "completed"]);

function nameOf(a: Application): string {
  return a.user?.display_name?.trim() || a.user?.email?.split("@")[0] || "出店者";
}

/** 一覧の札。short はスマホの名前の行に置く短い言葉 */
export function feeChipOf(
  a: Application,
  feeOnline: boolean
): { label: string; short: string; className: string } | null {
  if (!feeOnline) return null;
  if (a.fee_payment?.status === "paid")
    return { label: "出店料 支払い済み", short: "支払い済み", className: "bg-[#e6f4ea] text-[#1f6a42]" };
  if (a.fee_payment?.status === "refunded")
    return { label: "出店料 返金済み", short: "返金済み", className: "bg-[#f1efea] text-[#6b6762]" };
  if (DUE.has(a.status)) return { label: "出店料 未払い", short: "未払い", className: "bg-[#fbe7dc] text-[#b04c22]" };
  return null;
}

/** 開催日になったか（到着の表示は当日から）。募集の日時は時差なしで保存しているので先頭の日付で比べる */
export function eventDayReached(startAt: string | null | undefined): boolean {
  if (!startAt) return false;
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  return startAt.slice(0, 10) <= today;
}

export function VendorFeeSummary({
  recruitmentId,
  amount,
  applications,
  onChanged,
  className,
  bare = false,
}: {
  recruitmentId: string;
  amount: number;
  applications: Application[];
  /** 返金のあとに読み直す */
  onChanged: () => void;
  className?: string;
  /** 外の枠に入れるとき（スマホで一斉連絡とまとめる）は、縁なし */
  bare?: boolean;
}) {
  const due = applications.filter((a) => DUE.has(a.status) || a.fee_payment);
  const paid = due.filter((a) => a.fee_payment?.status === "paid");
  const unpaid = due.filter((a) => DUE.has(a.status) && !a.fee_payment);
  const ratio = due.length > 0 ? paid.length / due.length : 0;
  const total = paid.reduce((s, a) => s + (a.fee_payment?.amount ?? 0), 0);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 3200);
    return () => window.clearTimeout(t);
  }, [note]);

  const remind = async () => {
    if (!window.confirm(`出店料がまだの${unpaid.length}店に、支払いのお願いを送りますか？`)) return;
    setBusy("remind");
    try {
      const res = await fetch(`/api/recruitments/${recruitmentId}/fee-remind`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { sent?: number; skipped?: number; error?: string };
      setNote(
        res.ok
          ? {
              ok: true,
              text:
                (j.sent ?? 0) > 0
                  ? `${j.sent}店にお願いを送りました${j.skipped ? `（${j.skipped}店は今日すでに送ったので省きました）` : ""}`
                  : "どのお店にも、今日すでにお願いを送っています（1日1回まで）",
            }
          : { ok: false, text: j.error ?? "送れませんでした" }
      );
    } finally {
      setBusy(null);
    }
  };

  /** 返金の確かめ中のお店（もう一度押すと返金する） */
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const refund = async (a: Application) => {
    setConfirmId(null);
    setBusy(a.id);
    try {
      const res = await fetch(`/api/recruitments/${recruitmentId}/applications/${a.id}/fee-refund`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setNote(
        res.ok
          ? { ok: true, text: `${nameOf(a)}さんに返金しました。お店にもお知らせが届きます` }
          : { ok: false, text: j.error ?? "返金できませんでした" }
      );
      if (res.ok) onChanged();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={cn(bare ? "px-3.5 py-2.5" : "rounded-[16px] border border-[#ecdcae] bg-[#fffcf3] px-3.5 py-2.5", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#7a5f1c]">
          <CreditCard className="h-4 w-4" aria-hidden />
          出店料 ¥{amount.toLocaleString("ja-JP")}
          <span className="text-[11px] font-semibold text-[#a8956a]">カード払い</span>
        </span>
        <span className="flex min-w-[9rem] flex-1 items-center gap-2">
          <span className="whitespace-nowrap text-[12.5px] font-bold text-[#163828]">
            支払い済み <b className="tabular-nums">{paid.length}</b>
            <span className="text-[#8a968c]">/{due.length}店</span>
          </span>
          <span className="h-1.5 min-w-[3rem] flex-1 overflow-hidden rounded-full bg-[#efe6cc]">
            <span
              className="block h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e]"
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </span>
        </span>
        <span className="flex gap-1.5">
          {unpaid.length > 0 ? (
            <button
              type="button"
              onClick={() => void remind()}
              disabled={busy !== null}
              className="inline-flex h-9 items-center gap-1 rounded-[10px] bg-[#173f2c] px-3 text-[12.5px] font-bold text-[#f6ebc8] disabled:opacity-60"
            >
              {busy === "remind" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}
              まだの{unpaid.length}店に催促
            </button>
          ) : null}
          {due.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-9 items-center rounded-[10px] border border-[#e6dcc0] bg-white px-3 text-[12.5px] font-bold text-[#7a5f1c]"
            >
              {paid.length > 0 ? "お店ごと・返金" : "お店ごと"}
            </button>
          ) : null}
        </span>
      </div>
      {due.length === 0 ? (
        <p className="mt-1 text-[11.5px] text-[#8a7a55]">承認したお店に、カードでの支払いのお願いが届きます</p>
      ) : null}
      {paid.some((a) => (a.fee_payment?.amount ?? amount) !== amount) ? (
        <p className="mt-1 text-[11.5px] text-[#8a7a55]">
          金額を変える前に払ったお店があります。払った金額は「お店ごと」で見られます
        </p>
      ) : null}
      {note ? (
        <p className={cn("mt-1.5 text-[12px] font-bold", note.ok ? "text-[#1f6a42]" : "text-[#b04c22]")} role="status">
          {note.text}
        </p>
      ) : null}

      {open && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[200] flex items-end justify-center min-[600px]:items-center" role="dialog" aria-modal="true" aria-label="お店ごとの出店料">
          <button type="button" aria-label="閉じる" onClick={() => setOpen(false)} className="absolute inset-0 bg-[#0e2a1d]/40 backdrop-blur-[2px]" />
          <div className="relative max-h-[80dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[22px] bg-white px-4 pb-[calc(18px+env(safe-area-inset-bottom,0px))] pt-4 shadow-[0_-12px_32px_rgba(14,42,29,0.18)] min-[600px]:rounded-[22px] min-[600px]:pb-4">
            <div className="flex items-center justify-between">
              <p className="text-[16px] font-bold text-[#163828]">お店ごとの出店料</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="閉じる" className="flex h-9 w-9 items-center justify-center rounded-full text-[#5f6d64] hover:bg-[#f1f4f0]">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <p className="mt-0.5 text-[12px] text-[#7b877f]">
              集まった出店料 ¥{total.toLocaleString("ja-JP")}（手数料を引く前）
            </p>
            {paid.length > 0 ? (
              <p className="mt-1.5 rounded-[10px] bg-[#fffbf0] px-3 py-2 text-[12px] leading-relaxed text-[#7a5f1c]">
                払ったお店には、ここから1店ずつ返金できます。返金はあなたの受け取りから戻します
              </p>
            ) : null}
            <ul className="mt-3 divide-y divide-[#f0ede4] overflow-hidden rounded-[14px] border border-[#ebeee8]">
              {due.map((a) => {
                const p = a.fee_payment;
                return (
                  <li key={a.id} className="flex items-center gap-2.5 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold text-[#163828]">{nameOf(a)}</span>
                      <span className="block text-[11.5px] text-[#7b877f]">
                        {p?.status === "paid"
                          ? `¥${p.amount.toLocaleString("ja-JP")} 支払い済み・${new Date(p.paid_at).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}`
                          : p?.status === "refunded"
                            ? "返金済み"
                            : "未払い"}
                      </span>
                    </span>
                    {p?.status === "paid" ? (
                      confirmId === a.id ? (
                        <span className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmId(null)}
                            className="h-9 rounded-[10px] border border-[#e6e2d6] bg-white px-3 text-[12.5px] font-bold text-[#5f6d64]"
                          >
                            やめる
                          </button>
                          <button
                            type="button"
                            onClick={() => void refund(a)}
                            disabled={busy !== null}
                            className="h-9 rounded-[10px] bg-[#a14646] px-3 text-[12.5px] font-bold text-white disabled:opacity-60"
                          >
                            ¥{p.amount.toLocaleString("ja-JP")} を返金
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(a.id)}
                          disabled={busy !== null}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] border border-[#ead2c8] bg-white px-3 text-[12.5px] font-bold text-[#a14646] disabled:opacity-60"
                        >
                          {busy === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
                          返金する
                        </button>
                      )
                    ) : (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
                          p?.status === "refunded" ? "bg-[#f1efea] text-[#6b6762]" : "bg-[#fbe7dc] text-[#b04c22]"
                        )}
                      >
                        {p?.status === "refunded" ? "返金済み" : "未払い"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {note ? (
              <p className={cn("mt-2 text-[12px] font-bold", note.ok ? "text-[#1f6a42]" : "text-[#b04c22]")}>{note.text}</p>
            ) : null}
          </div>
        </div>,
        document.body
      ) : null}
    </section>
  );
}

/**
 * 選んだお店の詳しい情報に出す「出店料」の欄。
 * 支払い済み → 日付・金額・返金する／未払い → 催促する／承認前 → 承認するとお願いが届く
 */
export function FeePaymentDetail({
  recruitmentId,
  amount,
  application,
  onChanged,
}: {
  recruitmentId: string;
  amount: number;
  application: Application;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const p = application.fee_payment;
  const due = DUE.has(application.status);

  const [confirming, setConfirming] = useState(false);
  const refund = async () => {
    setConfirming(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/recruitments/${recruitmentId}/applications/${application.id}/fee-refund`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setNote(
        res.ok ? { ok: true, text: "返金しました。お店にもお知らせが届きます" } : { ok: false, text: j.error ?? "返金できませんでした" }
      );
      if (res.ok) onChanged();
    } finally {
      setBusy(false);
    }
  };
  const remind = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/recruitments/${recruitmentId}/fee-remind`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: application.id }),
      });
      const j = (await res.json().catch(() => ({}))) as { sent?: number; error?: string };
      setNote(
        res.ok
          ? (j.sent ?? 0) > 0
            ? { ok: true, text: "支払いのお願いを送りました" }
            : { ok: true, text: "今日はすでにお願いを送っています（1日1回まで）" }
          : { ok: false, text: j.error ?? "送れませんでした" }
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[14px] border border-[#ecdcae] bg-[#fffcf3] px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#9a8550]">
        <CreditCard className="h-3.5 w-3.5" aria-hidden />
        出店料（カード払い）
      </p>
      <div className="mt-1 flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[14px] font-bold text-[#163828]">
          {p?.status === "paid" ? (
            <>
              ¥{p.amount.toLocaleString("ja-JP")} 支払い済み
              <span className="ml-1.5 text-[12px] font-semibold text-[#7b877f]">
                {new Date(p.paid_at).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}
              </span>
            </>
          ) : p?.status === "refunded" ? (
            <span className="text-[#6b6762]">返金済み</span>
          ) : due ? (
            <span className="text-[#b04c22]">¥{amount.toLocaleString("ja-JP")} 未払い</span>
          ) : (
            <span className="text-[13px] font-semibold text-[#7b877f]">承認すると、支払いのお願いが届きます</span>
          )}
        </p>
        {p?.status === "paid" && !confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={busy}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] border border-[#ead2c8] bg-white px-3 text-[12.5px] font-bold text-[#a14646] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
            返金する
          </button>
        ) : due && !p ? (
          <button
            type="button"
            onClick={() => void remind()}
            disabled={busy}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-[#173f2c] px-3 text-[12.5px] font-bold text-[#f6ebc8] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}
            催促する
          </button>
        ) : null}
      </div>
      {p?.status === "paid" && confirming ? (
        <div className="mt-2 rounded-[12px] border border-[#ead2c8] bg-white px-3 py-2.5">
          <p className="text-[12.5px] leading-relaxed text-[#7b3a2a]">
            ¥{p.amount.toLocaleString("ja-JP")} を全額返金します。あなたの受け取りから戻します。取り消せません。
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="h-10 flex-1 rounded-[10px] border border-[#e6e2d6] bg-white text-[13px] font-bold text-[#5f6d64]"
            >
              やめる
            </button>
            <button
              type="button"
              onClick={() => void refund()}
              disabled={busy}
              className="h-10 flex-1 rounded-[10px] bg-[#a14646] text-[13px] font-bold text-white disabled:opacity-60"
            >
              返金する
            </button>
          </div>
        </div>
      ) : null}
      {note ? (
        <p className={cn("mt-1 text-[12px] font-bold", note.ok ? "text-[#1f6a42]" : "text-[#b04c22]")} role="status">
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
