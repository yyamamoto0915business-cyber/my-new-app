"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, Check, CreditCard } from "lucide-react";
import { cn } from "@/lib/utils";
import { VENDOR_FEE_MIN_YEN, VENDOR_FEE_PLATFORM_RATE, calcVendorFee } from "@/lib/recruitment-fee";

type RefundPolicy = "" | "full" | "none" | "custom";

/**
 * 募集を作る画面（出店者募集・出店料が有料のとき）：出店料の受け取り方と、中止のときの返金の決まり。
 * アプリでカード払いにすると、承認したお店にだけ支払いのお願いが届き、主催者の口座に入る（手数料 5%）。
 */
export function VendorFeeOnlineSettings({
  amount,
  online,
  onOnline,
  refundPolicy,
  onRefundPolicy,
  refundNote,
  onRefundNote,
}: {
  amount: number;
  online: boolean;
  onOnline: (v: boolean) => void;
  refundPolicy: RefundPolicy;
  onRefundPolicy: (v: RefundPolicy) => void;
  refundNote: string;
  onRefundNote: (v: string) => void;
}) {
  /** 売上の受取設定（Stripe）ができているか。null＝確かめ中 */
  const [chargesEnabled, setChargesEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/organizer/billing", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { organizer?: { stripe_account_charges_enabled?: boolean } } | null) => {
        if (alive) setChargesEnabled(Boolean(j?.organizer?.stripe_account_charges_enabled));
      })
      .catch(() => alive && setChargesEnabled(false));
    return () => {
      alive = false;
    };
  }, []);

  const { platformFee, organizerNet } = calcVendorFee(amount);
  const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
  const pct = Math.round(VENDOR_FEE_PLATFORM_RATE * 100);

  const choice = (active: boolean) =>
    cn(
      "flex min-h-[64px] flex-1 items-start gap-2.5 rounded-[14px] border px-3 py-2.5 text-left transition",
      active ? "border-[#173f2c] bg-[#f1f8f3] shadow-[0_0_0_1px_#173f2c_inset]" : "border-[#e8e6e0] bg-[#fafaf8]"
    );

  return (
    <div className="mt-3 space-y-2.5">
      <p className="text-[12px] font-bold text-[#3c4a41]">受け取り方</p>
      <div role="radiogroup" aria-label="出店料の受け取り方" className="flex flex-col gap-2 @min-[600px]/form:flex-row">
        <button type="button" role="radio" aria-checked={online} onClick={() => onOnline(true)} className={choice(online)}>
          <CreditCard className={cn("mt-0.5 h-4 w-4 shrink-0", online ? "text-[#173f2c]" : "text-[#8a968c]")} aria-hidden />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#163828]">
              アプリでカード払い
              <span className="rounded-full bg-[#f6ecd5] px-1.5 py-px text-[10px] font-bold text-[#8a6a1f]">おすすめ</span>
            </span>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-[#6b766f]">
              承認したお店にだけ、支払いのお願いが届きます。集金・催促の手間がいりません
            </span>
          </span>
        </button>
        <button type="button" role="radio" aria-checked={!online} onClick={() => onOnline(false)} className={choice(!online)}>
          <Banknote className={cn("mt-0.5 h-4 w-4 shrink-0", !online ? "text-[#173f2c]" : "text-[#8a968c]")} aria-hidden />
          <span className="min-w-0">
            <span className="block text-[13.5px] font-bold text-[#163828]">当日払い・振込など</span>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-[#6b766f]">払い方は、上のメモに書いておきましょう</span>
          </span>
        </button>
      </div>

      {online ? (
        <>
          {chargesEnabled === false ? (
            <div className="flex items-start gap-2 rounded-[12px] border border-[#f0d6c4] bg-[#fff8f3] px-3 py-2.5 text-[12px] leading-relaxed text-[#8a3f1c]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                売上の受取設定がまだです。設定するまで、出店者はカードで払えません（募集ページには金額だけが出ます）。
                <Link href="/organizer/settings/payouts" target="_blank" className="ml-1 font-bold underline underline-offset-2">
                  受取設定をする
                </Link>
              </span>
            </div>
          ) : null}

          {amount >= VENDOR_FEE_MIN_YEN ? (
            <dl className="overflow-hidden rounded-[12px] border border-[#ebe5d3] bg-[#fffdf7] text-[12.5px]">
              <div className="flex justify-between px-3 py-1.5">
                <dt className="text-[#6b766f]">出店者が払う金額</dt>
                <dd className="font-bold tabular-nums text-[#163828]">{yen(amount)}</dd>
              </div>
              <div className="flex justify-between px-3 py-1.5">
                <dt className="text-[#6b766f]">手数料（{pct}%）</dt>
                <dd className="tabular-nums text-[#6b766f]">−{yen(platformFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#efe8d3] bg-[#fbf5e3] px-3 py-1.5">
                <dt className="font-bold text-[#7a5f1c]">あなたの受け取り（1店あたり）</dt>
                <dd className="font-bold tabular-nums text-[#7a5f1c]">{yen(organizerNet)}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-[12px] text-[#b04c22]">金額を入れると、受け取りの金額が出ます（{VENDOR_FEE_MIN_YEN}円から）</p>
          )}

          <div>
            <p className="text-[12px] font-bold text-[#3c4a41]">中止のときの返金</p>
            <div role="radiogroup" aria-label="中止のときの返金" className="mt-1.5 flex flex-wrap gap-1.5">
              {(
                [
                  ["full", "全額返金"],
                  ["none", "返金なし"],
                  ["custom", "自分で書く"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={refundPolicy === v}
                  onClick={() => onRefundPolicy(refundPolicy === v ? "" : v)}
                  className={cn(
                    "inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 text-[12.5px] font-bold",
                    refundPolicy === v ? "border-[#173f2c] bg-[#173f2c] text-white" : "border-[#e8e6e0] bg-[#fafaf8] text-[#3c4a41]"
                  )}
                >
                  {refundPolicy === v ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                  {label}
                </button>
              ))}
            </div>
            {refundPolicy ? (
              <input
                type="text"
                value={refundNote}
                onChange={(e) => onRefundNote(e.target.value)}
                maxLength={200}
                placeholder={
                  refundPolicy === "custom" ? "例：前日までの中止は全額、当日の雨天中止は半額を返金" : "補足があれば（任意）例：雨天でも開催します"
                }
                aria-label="返金の決まりのメモ"
                className="mt-2 w-full rounded-[10px] border border-[#e8e6e0] bg-white px-3 py-2 text-[16px] outline-none focus:border-[#173f2c] min-[1100px]:text-[14px]"
              />
            ) : null}
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#8a968c]">
              出店者の支払いの画面に出ます。返金は、応募の管理から1店ずつできます
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
