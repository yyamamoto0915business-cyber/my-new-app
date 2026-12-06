"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadStripe, type PaymentRequest, type Stripe, type StripeElements } from "@stripe/stripe-js";
import { Check, CreditCard, Lock } from "lucide-react";
import { SlideToPay } from "@/components/pos-pay/SlideToPay";

type PayInfo = {
  status: "pending" | "paid" | "cancelled";
  amount: number;
  shop: string;
  event: string | null;
  items: { name: string; quantity: number; unitYen: number }[];
  paidAt: string | null;
};

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const PK = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

/**
 * レジのスマホ払い：お客様の支払い画面。つまみをスライドすると Apple Pay / Google Pay が開く。
 * どちらも使えないスマホでは、カード番号を入れて払う。
 */
export function PosPayClient({ saleId }: { saleId: string }) {
  const params = useSearchParams();
  const secret = params.get("s") ?? params.get("payment_intent_client_secret") ?? "";
  const [info, setInfo] = useState<PayInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [pr, setPr] = useState<PaymentRequest | null>(null);
  const [wallet, setWallet] = useState<"Apple Pay" | "Google Pay" | null>(null);
  const [walletChecked, setWalletChecked] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ method: string; at: Date } | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const cardBox = useRef<HTMLDivElement>(null);

  // 中身を読む
  useEffect(() => {
    let alive = true;
    fetch(`/api/pos/pay/${saleId}?s=${encodeURIComponent(secret)}`, { cache: "no-store" })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as PayInfo & { error?: string };
        if (!alive) return;
        if (!r.ok) setError(j.error ?? "この支払いの画面は開けません");
        else {
          setInfo(j);
          if (j.status === "paid") setDone({ method: "", at: j.paidAt ? new Date(j.paidAt) : new Date() });
        }
      })
      .catch(() => alive && setError("通信できませんでした。もう一度読みこんでください"));
    return () => {
      alive = false;
    };
  }, [saleId, secret]);

  // Stripe と、Apple Pay / Google Pay が使えるか
  useEffect(() => {
    if (!info || info.status !== "pending" || !PK) return;
    let alive = true;
    void (async () => {
      const s = await loadStripe(PK, { locale: "ja" });
      if (!s || !alive) return;
      setStripe(s);
      // カードの認証（3Dセキュア）から戻ってきたとき
      if (params.get("payment_intent_client_secret")) {
        const { paymentIntent } = await s.retrievePaymentIntent(secret);
        if (paymentIntent?.status === "succeeded") {
          setDone({ method: "カード", at: new Date() });
          return;
        }
      }
      const req = s.paymentRequest({
        country: "JP",
        currency: "jpy",
        total: { label: info.shop, amount: info.amount },
      });
      const can = await req.canMakePayment();
      if (!alive) return;
      if (can?.applePay) setWallet("Apple Pay");
      else if (can?.googlePay) setWallet("Google Pay");
      if (can?.applePay || can?.googlePay) {
        req.on("paymentmethod", async (ev) => {
          setBusy(true);
          const first = await s.confirmCardPayment(secret, { payment_method: ev.paymentMethod.id }, { handleActions: false });
          if (first.error) {
            ev.complete("fail");
            setBusy(false);
            setError(first.error.message ?? "お支払いできませんでした");
            return;
          }
          ev.complete("success");
          let status = first.paymentIntent?.status;
          if (status === "requires_action") {
            const second = await s.confirmCardPayment(secret);
            if (second.error) {
              setBusy(false);
              setError(second.error.message ?? "お支払いできませんでした");
              return;
            }
            status = second.paymentIntent?.status;
          }
          setBusy(false);
          if (status === "succeeded") setDone({ method: can?.applePay ? "Apple Pay" : "Google Pay", at: new Date() });
        });
        req.on("cancel", () => setBusy(false));
        setPr(req);
      } else {
        setShowCard(true);
      }
      setWalletChecked(true);
    })();
    return () => {
      alive = false;
    };
  }, [info, secret, params]);

  // カードの入力欄
  useEffect(() => {
    if (!showCard || !stripe || !cardBox.current || elementsRef.current) return;
    const elements = stripe.elements({
      clientSecret: secret,
      locale: "ja",
      appearance: { variables: { colorPrimary: "#173f2c", colorText: "#163828", borderRadius: "12px", fontSizeBase: "16px" } },
    });
    elements.create("payment", { wallets: { applePay: "never", googlePay: "never" }, layout: "tabs" }).mount(cardBox.current);
    elementsRef.current = elements;
  }, [showCard, stripe, secret]);

  const payWithWallet = useCallback(() => {
    setError(null);
    if (pr) pr.show();
  }, [pr]);

  const payWithCard = async () => {
    if (!stripe || !elementsRef.current) return;
    setBusy(true);
    setError(null);
    const { error: err, paymentIntent } = await stripe.confirmPayment({
      elements: elementsRef.current,
      redirect: "if_required",
      confirmParams: { return_url: window.location.href },
    });
    setBusy(false);
    if (err) setError(err.message ?? "お支払いできませんでした");
    else if (paymentIntent?.status === "succeeded") setDone({ method: "カード", at: new Date() });
  };

  if (error && !info) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#f7f6f1] px-6 text-center">
        <p className="text-[15px] font-bold text-[#163828]">{error}</p>
      </main>
    );
  }
  if (!info) {
    return <main className="min-h-[100dvh] bg-[#f7f6f1]" aria-busy />;
  }

  if (done || info.status === "paid") {
    const at = done?.at ?? new Date();
    return (
      <main className="flex min-h-[100dvh] flex-col bg-[#eef6f0] px-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))] pt-[calc(28px+env(safe-area-inset-top,0px))] text-[#163828]">
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-[#2d7a4f] text-white shadow-[0_12px_30px_rgba(45,122,79,0.3)]">
            <Check className="h-12 w-12" strokeWidth={3} aria-hidden />
          </span>
          <p className="mt-1.5 text-[19px] font-bold text-[#1f6a42]">お支払い完了</p>
          <p className="text-[56px] font-bold leading-none tabular-nums">{yen(info.amount)}</p>
          <p className="text-[14px] text-[#4f5d55]">{[info.event, info.shop].filter(Boolean).join("・")}</p>
          <p className="text-[13px] tabular-nums text-[#4f5d55]">
            {at.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            {done?.method ? `・${done.method}` : ""}
          </p>
        </div>
        <div className="rounded-[18px] bg-white px-4 py-4 text-center">
          <p className="text-[16px] font-bold">この画面を、お店の人に見せてください</p>
          <p className="mt-1 text-[12px] text-[#4f5d55]">お店のレジにも「お支払い完了」が出ています</p>
        </div>
      </main>
    );
  }

  if (info.status === "cancelled") {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#f7f6f1] px-6 text-center">
        <div>
          <p className="text-[16px] font-bold text-[#163828]">この支払いは取り消されました</p>
          <p className="mt-1 text-[13px] text-[#4f5d55]">お店の人に、もう一度 QR を出してもらってください</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col gap-4 bg-[#f7f6f1] px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-[calc(20px+env(safe-area-inset-top,0px))] text-[#163828]">
      <div className="flex items-center justify-between">
        <span className="text-[17px] font-semibold tracking-[0.04em]" style={{ fontFamily: "'Shippori Mincho', serif" }}>
          MachiGlyph
        </span>
        <span className="inline-flex items-center gap-1 text-[12px] text-[#4f5d55]">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          安全なお支払い
        </span>
      </div>

      <section className="rounded-[20px] bg-white p-4 shadow-[0_6px_20px_rgba(22,56,40,0.06)]">
        <p className="text-[15px] font-bold">{info.event ?? info.shop}</p>
        {info.event ? <p className="text-[12px] text-[#4f5d55]">{info.shop}</p> : null}
        {info.items.length > 0 ? (
          <ul className="mt-3 space-y-1.5 border-t border-[#eef0ec] pt-3 text-[14px]">
            {info.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">
                  {it.name} × {it.quantity}
                </span>
                <span className="shrink-0 tabular-nums">{yen(it.unitYen * it.quantity)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="flex flex-col items-center py-1">
        <p className="text-[13px] font-bold tracking-[0.12em] text-[#8a6a1f]">お支払い金額</p>
        <p className="text-[56px] font-bold leading-[1.1] tabular-nums">{yen(info.amount)}</p>
      </div>

      {error ? <p className="rounded-[12px] bg-[#fff1ec] px-3 py-2 text-[13px] text-[#a3341f]" role="alert">{error}</p> : null}

      {showCard ? (
        <section className="rounded-[16px] bg-white p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold">
            <CreditCard className="h-4 w-4" aria-hidden />
            カードで払う
          </p>
          <div ref={cardBox} />
          <button
            type="button"
            onClick={() => void payWithCard()}
            disabled={busy || !stripe}
            className="mt-3 h-12 w-full rounded-[14px] bg-[#173f2c] text-[15px] font-bold text-white disabled:opacity-60"
          >
            {busy ? "お支払いしています…" : `${yen(info.amount)} を支払う`}
          </button>
        </section>
      ) : null}

      <div className="flex-1" />

      {wallet && !showCard ? (
        <>
          <div className="flex items-center gap-2.5 rounded-[16px] bg-white px-3.5 py-3">
            <span className="inline-flex h-7 items-center rounded-[7px] bg-black px-2.5 text-[13px] font-bold text-white">{wallet}</span>
            <span className="flex-1 text-[14px]">で支払います</span>
          </div>
          <SlideToPay label="スライドして支払う" busy={busy} onConfirm={payWithWallet} />
        </>
      ) : null}
      {wallet ? (
        <button
          type="button"
          onClick={() => setShowCard((v) => !v)}
          className="py-1 text-center text-[13px] font-bold text-[#173f2c] underline underline-offset-2"
        >
          {showCard ? `${wallet} で払う` : "カードで払う"}
        </button>
      ) : !walletChecked ? (
        <p className="text-center text-[13px] text-[#4f5d55]">準備しています…</p>
      ) : null}
      <p className="text-center text-[11px] text-[#4f5d55]">お支払いは Stripe で安全に処理されます。カード番号はお店に伝わりません</p>
    </main>
  );
}
