"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CalendarDays, Check, ChevronLeft, CreditCard, Loader2, MapPin, RotateCcw, ShieldCheck, Store } from "lucide-react";
import { MascotLoading } from "@/components/common/MascotLoading";
import { cn } from "@/lib/utils";
import { goToCheckout } from "@/lib/native/open-checkout";

/**
 * 出店者：出店料のお支払い（承認されたあと、通知から開く）。
 * カードで払う → Stripe の画面 → ここに戻って「支払い済み」。
 */

type Data = {
  recruitment: {
    id: string;
    title: string;
    startAt: string | null;
    endAt: string | null;
    place: string | null;
    imageUrl: string | null;
    organizerName: string | null;
    feeAmount: number | null;
    feeNote: string | null;
    feeOnline: boolean;
    refundText: string | null;
  };
  application: { id: string; status: string } | null;
  payment: { status: "paid" | "refunded"; amount: number; paidAt: string; refundedAt: string | null } | null;
  canPay: boolean;
  reason: string | null;
};

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

/** 募集の日時は時差を付けずに保存しているので、UTC の時刻のまま見せる */
function dateLabel(startAt: string | null, endAt: string | null): string | null {
  if (!startAt) return null;
  const d = new Date(startAt);
  const day = d.toLocaleDateString("ja-JP", { timeZone: "UTC", month: "numeric", day: "numeric", weekday: "short" });
  const s = startAt.slice(11, 16);
  const e = endAt ? endAt.slice(11, 16) : "";
  return `${day} ${s}${e ? `〜${e}` : ""}`;
}

function paidLabel(iso: string): string {
  return new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const REASON_TEXT: Record<string, string> = {
  not_applied: "この募集には、まだ申し込んでいません。",
  not_accepted: "出店が決まったら、ここからお支払いいただけます。主催者からの連絡をお待ちください。",
  not_online: "この募集の出店料は、アプリでは受け付けていません。払い方は主催者にご確認ください。",
  organizer_not_ready: "主催者のお支払いの受け取りの準備がまだです。少し時間をおいて開くか、主催者にご確認ください。",
  too_small: "この金額はカードで払えません。払い方は主催者にご確認ください。",
};

function VendorFeeContent() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const justPaid = useSearchParams().get("paid") === "1";
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [needLogin, setNeedLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/recruitments/${id}/fee`, { cache: "no-store" });
    if (res.status === 401) {
      setNeedLogin(true);
      setData(null);
      return;
    }
    setData(res.ok ? ((await res.json()) as Data) : null);
  }, [id]);

  useEffect(() => {
    if (id) void load();
  }, [id, load]);

  // Stripe から戻った直後は、通知の受け取りが少し遅れることがあるので、何度か読み直す
  useEffect(() => {
    if (!justPaid || !data || data.payment?.status === "paid") return;
    let n = 0;
    const t = window.setInterval(() => {
      n += 1;
      void load();
      if (n >= 6) window.clearInterval(t);
    }, 2000);
    return () => window.clearInterval(t);
  }, [justPaid, data, load]);

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/recruitments/${id}/fee`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "お支払いの画面を開けませんでした");
        return;
      }
      void goToCheckout(json.url);
    } finally {
      setBusy(false);
    }
  };

  if (data === undefined) return <MascotLoading label="出店料を確かめています…" />;

  if (needLogin) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <p className="text-[15px] font-bold text-[#163828]">ログインすると、出店料をお支払いできます</p>
        <Link
          href={`/auth?next=${encodeURIComponent(`/volunteer/${id}/fee`)}`}
          className="mt-4 inline-flex h-11 items-center rounded-[12px] bg-[#173f2c] px-5 text-[14px] font-bold text-[#f6ebc8]"
        >
          ログインする
        </Link>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <p className="text-[15px] font-bold text-[#163828]">募集が見つかりませんでした</p>
      </div>
    );
  }

  const r = data.recruitment;
  const paid = data.payment?.status === "paid";
  const refunded = data.payment?.status === "refunded";
  const amount = data.payment?.amount ?? r.feeAmount ?? 0;
  const when = dateLabel(r.startAt, r.endAt);
  const waiting = justPaid && !paid && !refunded;

  return (
    <div className="min-h-screen-dvh bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_45%,#f7f9f6_100%)] px-4 pb-28 pt-3">
      <div className="mx-auto w-full max-w-[520px]">
        <Link
          href={`/volunteer/${r.id}`}
          className="-ml-1 inline-flex items-center gap-0.5 rounded-full px-1.5 py-1 text-[12.5px] font-bold text-[#5f6d64] active:bg-[#eef1ec]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          募集ページ
        </Link>

        <section className="mt-2 overflow-hidden rounded-[24px] border border-[#e6e1d2] bg-white shadow-[0_10px_28px_-16px_rgba(22,56,40,0.35)]">
          {/* 募集のカード */}
          <div className="flex items-start gap-3 border-b border-[#f0ece2] px-4 py-4">
            <span className="relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-[14px] bg-[#eef2ec]">
              {r.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[#8aa093]">
                  <Store className="h-6 w-6" aria-hidden />
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">出店料のお支払い</p>
              <h1 className="mt-0.5 text-[17px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere]" style={{ fontFamily: SERIF }}>
                {r.title}
              </h1>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] font-semibold text-[#5f6d64]">
                {when ? (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                    {when}
                  </span>
                ) : null}
                {r.place ? (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                    <span className="truncate">{r.place}</span>
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          {/* 金額 */}
          <div className="px-5 pb-5 pt-5 text-center">
            <p className="text-[12px] font-bold text-[#8a7a55]">出店料</p>
            <p className="mt-1 text-[#163828]" style={{ fontFamily: SERIF }}>
              <span className="text-[20px] font-semibold">¥</span>
              <span className="text-[44px] font-semibold leading-none tabular-nums">{amount.toLocaleString("ja-JP")}</span>
            </p>
            {r.feeNote ? <p className="mt-1.5 text-[12px] text-[#6b665e]">{r.feeNote}</p> : null}
            {r.organizerName ? <p className="mt-1 text-[11.5px] text-[#8a968c]">お支払い先：{r.organizerName}</p> : null}

            {paid ? (
              <div className="mt-5 rounded-[16px] bg-[#e6f4ea] px-4 py-3.5 text-[#1f6a42]">
                <p className="flex items-center justify-center gap-1.5 text-[15px] font-bold">
                  <Check className="h-5 w-5" aria-hidden />
                  お支払い済み
                </p>
                <p className="mt-0.5 text-[12px]">{paidLabel(data.payment!.paidAt)} に受け付けました。当日をお楽しみに。</p>
              </div>
            ) : refunded ? (
              <div className="mt-5 rounded-[16px] bg-[#f1efea] px-4 py-3.5 text-[#5f5a50]">
                <p className="flex items-center justify-center gap-1.5 text-[15px] font-bold">
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  返金しました
                </p>
                <p className="mt-0.5 text-[12px]">カード会社によって、戻るまで数日かかることがあります。</p>
              </div>
            ) : waiting ? (
              <div className="mt-5 flex items-center justify-center gap-2 rounded-[16px] bg-[#f6faf7] px-4 py-3.5 text-[13px] font-bold text-[#2d7a4f]">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                お支払いを確かめています…
              </div>
            ) : data.canPay ? (
              <>
                <button
                  type="button"
                  onClick={() => void pay()}
                  disabled={busy}
                  className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[15px] font-bold text-[#f6ebc8] shadow-[0_6px_16px_rgba(14,42,29,0.22)] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
                  {busy ? "お支払いの画面を開いています…" : "カードで支払う"}
                </button>
                <p className="mt-2 flex items-center justify-center gap-1 text-[11.5px] text-[#7b877f]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  お支払いは Stripe の画面で行います。カードの番号は MachiGlyph に残りません
                </p>
              </>
            ) : (
              <p className="mt-5 rounded-[16px] bg-[#fbf7ea] px-4 py-3.5 text-left text-[13px] leading-relaxed text-[#6b5a2a]">
                {REASON_TEXT[data.reason ?? ""] ?? "いまはお支払いできません。"}
              </p>
            )}
            {error ? <p className="mt-2 text-[12.5px] font-bold text-[#b04c22]">{error}</p> : null}
          </div>

          {/* 返金の決まり */}
          {r.refundText ? (
            <div className={cn("border-t border-[#f0ece2] bg-[#fcfbf7] px-5 py-3.5")}>
              <p className="text-[11px] font-bold tracking-[0.08em] text-[#a3812f]">中止のときの返金</p>
              <p className="mt-0.5 text-[13px] text-[#3f5248]">{r.refundText}</p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default function VendorFeePage() {
  return (
    <Suspense fallback={<MascotLoading label="出店料を確かめています…" />}>
      <VendorFeeContent />
    </Suspense>
  );
}
