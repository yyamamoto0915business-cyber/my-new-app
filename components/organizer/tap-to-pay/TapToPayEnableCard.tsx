"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTapToPay } from "@/components/organizer/tap-to-pay/useTapToPay";

/**
 * iPhone のタッチ決済を有効にする・状態を見る・かざし方を見る（Apple の決まり 3.4〜3.9・4.2・4.3）。
 * 設定の画面と、売上の受け取りの設定が終わったところで使う。
 * - 規約に同意できるのはオーナー・管理者だけ。ほかの人には「頼んでください」と出す
 * - 規約に同意したら、すぐかざし方の説明を出して、レジで試してもらう
 */
export function TapToPayEnableCard({ compact = false }: { compact?: boolean }) {
  const { state, config, inApp } = useTapToPay();
  const [working, setWorking] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [fallbackHowTo, setFallbackHowTo] = useState(false);

  async function showHowTo() {
    const m = await import("@/lib/native/pos-tap-to-pay");
    m.markPosTapHowToSeen();
    const shown = await m.showPosTapHowTo();
    if (!shown) setFallbackHowTo(true);
  }

  async function enable() {
    setWorking(true);
    const m = await import("@/lib/native/pos-tap-to-pay");
    const next = await m.prepareTap({ allowTerms: true });
    setWorking(false);
    if (next.phase === "ready") {
      setJustEnabled(true);
      // 同意のあとに、かざし方の説明（Apple の決まり 4.2）
      await showHowTo();
    }
  }

  // ブラウザ（アプリの外）・対応していない iPhone では、短い説明だけ
  if (inApp === false || state.phase === "unsupported") {
    if (compact) return null;
    return (
      <Card>
        <p className="text-[13px] leading-relaxed text-[#4a5a4f]">
          この機能は準備中です。使えるようになったら、アプリでお知らせします。
        </p>
      </Card>
    );
  }
  if (inApp === null || config === null) {
    if (compact) return null;
    return <Card><div className="h-16 animate-pulse rounded-xl bg-[#eef3ef]" /></Card>;
  }

  const canAccept = config.canAcceptTerms === true;

  return (
    <Card>
      <p className="text-[13px] leading-relaxed text-[#4a5a4f]">
        お客様のカードや Apple Pay などを、この iPhone にかざしてもらうだけで受け取れます。専用の機械はいりません。
      </p>

      <div className="mt-3">
        {state.phase === "ready" ? (
          <div className="space-y-2.5">
            <p className="flex items-center gap-2 text-[14px] font-bold text-[#1f7a4a]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1f7a4a] text-white">
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
              </span>
              {justEnabled ? "有効になりました" : "この iPhone で使えます"}
            </p>
            <Link href="/organizer/pos" className="flex h-12 items-center justify-center rounded-[14px] bg-[#1f7a4a] text-[15px] font-bold text-white">
              レジで試してみる
            </Link>
          </div>
        ) : state.phase === "preparing" ? (
          <div>
            <p className="text-[14px] font-bold text-[#163828]">準備しています…</p>
            <p className="mt-0.5 text-[12px] text-[#5f6d64]">はじめての準備は少し時間がかかります。この間はまだ使えません。</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e3ece5]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((state.progress ?? 0) * 100)}>
              <div
                className={cn("h-full rounded-full bg-[#1f7a4a] transition-[width]", state.progress == null && "w-1/3 animate-pulse")}
                style={state.progress == null ? undefined : { width: `${Math.max(4, Math.round(state.progress * 100))}%` }}
              />
            </div>
          </div>
        ) : state.phase === "os_update" ? (
          <p className="rounded-[12px] bg-[#fff8ec] px-3 py-2.5 text-[13px] leading-relaxed text-[#7a5800]">
            iOS を新しくすると使えます。iPhone の「設定」→「一般」→「ソフトウェアアップデート」から更新してください。
          </p>
        ) : config.posAllowed === false ? (
          <div className="space-y-2">
            <p className="text-[13px] leading-relaxed text-[#5f6d64]">iPhone のタッチ決済はレジの中の機能で、STANDARD プランから使えます。</p>
            <Link href="/organizer/settings/plan" className="flex h-11 items-center justify-center rounded-[12px] border border-[#cfe0d4] bg-white text-[14px] font-bold text-[#1f5c3c]">
              プランを見る
            </Link>
          </div>
        ) : config.chargesReady && (config.cardPayments === "pending" || config.cardPayments === "inactive") ? (
          <div className="space-y-2">
            <p className="text-[13px] leading-relaxed text-[#5f6d64]">
              {config.cardPayments === "pending"
                ? "Stripe が、このお店でカード払いを受けられるか確かめています。ふつうは数分で終わります。少ししてから開き直してください。"
                : "カード払いを受けるのに、Stripe から追加の情報を求められています。売上の受け取りの画面で入力してください。"}
            </p>
            {config.cardPayments === "inactive" ? (
              <Link href="/organizer/settings/payouts" className="flex h-11 items-center justify-center rounded-[12px] border border-[#cfe0d4] bg-white text-[14px] font-bold text-[#1f5c3c]">
                売上の受け取りを開く
              </Link>
            ) : null}
          </div>
        ) : state.phase === "not_ready" || config.chargesReady === false ? (
          <div className="space-y-2">
            <p className="text-[13px] leading-relaxed text-[#5f6d64]">先に、売上の受け取りの設定を済ませてください。</p>
            <Link href="/organizer/settings/payouts" className="flex h-11 items-center justify-center rounded-[12px] border border-[#cfe0d4] bg-white text-[14px] font-bold text-[#1f5c3c]">
              売上の受け取りを設定する
            </Link>
          </div>
        ) : canAccept ? (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => void enable()}
              disabled={working}
              className="flex h-12 w-full items-center justify-center rounded-[14px] bg-[#1f7a4a] text-[15px] font-bold text-white disabled:opacity-60"
            >
              {working ? "開いています…" : "iPhone のタッチ決済を有効にする"}
            </button>
            <p className="text-[11.5px] leading-relaxed text-[#6b776f]">Apple の利用規約が出ます。同意すると、このお店のどの iPhone でも使えるようになります。</p>
            {state.phase === "error" ? (
              <p className="text-[12px] text-[#a3341f]">うまく始められませんでした。通信を確かめて、もう一度お試しください。</p>
            ) : null}
          </div>
        ) : (
          <p className="rounded-[12px] bg-[#f4f8f5] px-3 py-2.5 text-[13px] leading-relaxed text-[#3d4a40]">
            有効にするには、オーナーか管理者に頼んでください。オーナー・管理者がこの画面から Apple の利用規約に同意すると、あなたの iPhone でも使えるようになります。
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => void showHowTo()}
        className="mt-3 flex h-11 w-full items-center justify-center rounded-[12px] border border-[#cfe0d4] bg-white text-[14px] font-bold text-[#1f5c3c]"
      >
        かざし方を見る
      </button>

      {fallbackHowTo ? <TapHowToSheet onClose={() => setFallbackHowTo(false)} /> : null}
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-[18px] border border-[#e6e2d6] bg-white px-4 py-4 shadow-[0_1px_4px_rgba(23,63,44,0.05)]">
      <p className="text-[16px] font-bold text-[#163828]">iPhone のタッチ決済</p>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

/** Apple の説明画面を出せない古い iOS 用（レジの説明と同じ中身） */
export function TapHowToSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="org-pos__howto" role="dialog" aria-modal="true" aria-labelledby="ttp-howto-title">
      <div className="org-pos__howto-card">
        <p className="org-pos__howto-kicker">iPhone のタッチ決済</p>
        <h2 id="ttp-howto-title">かざし方</h2>
        <ol>
          <li>
            <strong>会計する</strong>
            <span>金額を確かめて「会計する」を押すと、読み取りの画面が出ます。</span>
          </li>
          <li>
            <strong>iPhone の上のほうにかざす</strong>
            <span>お客様のカード、または Apple Pay などのスマホ・時計を、画面の上のふち近くに当ててもらいます。</span>
          </li>
          <li>
            <strong>チェックが出るまでそのまま</strong>
            <span>読み取れたら音とチェックで知らせます。暗証番号を求められたら、お客様に画面で入れてもらいます。</span>
          </li>
        </ol>
        <p className="org-pos__howto-note">使えるのは Visa・Mastercard・American Express のタッチ決済です。JCB・Suica などの交通系・iD・QUICPay・PayPay は使えません。</p>
        <button type="button" className="org-pos__howto-close" onClick={onClose}>
          わかりました
        </button>
      </div>
    </div>
  );
}
