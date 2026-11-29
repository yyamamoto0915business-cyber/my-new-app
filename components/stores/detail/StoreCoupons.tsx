"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Ticket, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { getLoginUrl } from "@/lib/auth-utils";
import type { CouponClaim, PublicStoreCoupon } from "@/lib/stores/coupon-shared";

/**
 * お店のページのクーポン。切り取り線のついたチケットの形で出す。
 * 受け取る（ログインが必要）→ お店で画面を見せる。お店が「自分で使える」にしているときは「使う」も押せる。
 * 画面には今の時刻を秒まで出し、写真の使い回しをしにくくする。
 */

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

function md(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

function periodLabel(c: Pick<PublicStoreCoupon, "startsOn" | "endsOn">): string | null {
  if (c.startsOn && c.endsOn) return `${md(c.startsOn)}〜${md(c.endsOn)}`;
  if (c.endsOn) return `${md(c.endsOn)}まで`;
  if (c.startsOn) return `${md(c.startsOn)}から`;
  return null;
}

function todayJst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function StoreCoupons({
  storeId,
  storeName,
  coupons,
  preview = false,
}: {
  storeId: string;
  storeName: string;
  coupons: PublicStoreCoupon[];
  /** プレビュー（公開前）：受け取りはできない */
  preview?: boolean;
}) {
  const [claims, setClaims] = useState<Record<string, CouponClaim>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    setToday(todayJst());
    if (preview || coupons.length === 0) return;
    let alive = true;
    fetch(`/api/stores/${storeId}/coupons/mine`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { claims?: CouponClaim[] } | null) => {
        if (!alive || !j?.claims) return;
        setClaims(Object.fromEntries(j.claims.map((c) => [c.couponId, c])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [storeId, preview, coupons.length]);

  if (coupons.length === 0) return null;

  async function claim(c: PublicStoreCoupon) {
    if (preview || busyId) return;
    setBusyId(c.id);
    setError(null);
    try {
      const res = await fetch(`/api/stores/${storeId}/coupons/${c.id}/claim`, { method: "POST" });
      if (res.status === 401) {
        window.location.assign(getLoginUrl(window.location.pathname));
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { claim?: CouponClaim; error?: string };
      if (!res.ok || !j.claim) throw new Error(j.error ?? "受け取れませんでした");
      setClaims((cur) => ({ ...cur, [c.id]: j.claim! }));
      setOpenId(c.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const opened = openId ? coupons.find((c) => c.id === openId) : null;

  return (
    <section aria-labelledby="store-coupons-h" className="mx-auto mt-5 max-w-[880px] px-4 tablet:px-6">
      <h2 id="store-coupons-h" className="mb-2.5 flex items-center gap-2 text-[13px] font-bold tracking-[0.08em] text-[#9a7a2c]">
        <Ticket className="size-4" aria-hidden />
        クーポン
      </h2>
      <ul className="grid gap-3 tablet:grid-cols-2">
        {coupons.map((c) => {
          const mine = claims[c.id];
          const notYet = Boolean(today && c.startsOn && today < c.startsOn);
          const soldOut = !mine && c.remaining === 0;
          const period = periodLabel(c);
          return (
            <li key={c.id} className="relative flex overflow-hidden rounded-[18px] border border-[#ead9a6] bg-gradient-to-br from-[#fffaf0] to-[#fbefd2] shadow-[0_6px_18px_rgba(120,90,20,0.10)]">
              {/* 左の帯（切り取り線つき） */}
              <div className="relative flex w-[64px] shrink-0 flex-col items-center justify-center bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]">
                <Ticket className="size-5" aria-hidden />
                <span className="mt-1 text-[9.5px] font-bold tracking-[0.2em]">COUPON</span>
                <span className="absolute -right-[7px] top-0 h-full w-[14px] bg-[radial-gradient(circle_at_7px_10px,#fbf6ea_5px,transparent_5.5px)] bg-[length:14px_18px]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1 px-4 py-3.5">
                <p className="text-[17px] font-semibold leading-snug text-[#163828]" style={{ fontFamily: SERIF }}>
                  {c.title}
                </p>
                {c.detail ? <p className="mt-1 text-[12.5px] leading-relaxed text-[#5b4a1c]">{c.detail}</p> : null}
                <p className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11.5px] font-semibold text-[#8a7340]">
                  {period ? <span>{period}</span> : null}
                  <span>1人1回</span>
                  {c.remaining != null && !mine ? <span>残り{c.remaining}枚</span> : null}
                </p>
                <div className="mt-2.5">
                  {preview ? (
                    <span className="inline-flex h-10 items-center rounded-[12px] bg-[#efe7d0] px-3.5 text-[12.5px] font-bold text-[#8a7340]">
                      公開後に受け取れます
                    </span>
                  ) : mine?.usedAt ? (
                    <span className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#eef1ec] px-3.5 text-[13px] font-bold text-[#6b776f]">
                      <Check className="size-4" aria-hidden />
                      使用済み
                    </span>
                  ) : mine ? (
                    <button
                      type="button"
                      onClick={() => setOpenId(c.id)}
                      className="inline-flex h-10 items-center rounded-[12px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[13.5px] font-bold text-[#f6ebc8]"
                    >
                      クーポンを見せる
                    </button>
                  ) : notYet ? (
                    <span className="inline-flex h-10 items-center rounded-[12px] bg-[#efe7d0] px-3.5 text-[12.5px] font-bold text-[#8a7340]">
                      {md(c.startsOn!)}から受け取れます
                    </span>
                  ) : soldOut ? (
                    <span className="inline-flex h-10 items-center rounded-[12px] bg-[#eef1ec] px-3.5 text-[12.5px] font-bold text-[#6b776f]">配布は終わりました</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void claim(c)}
                      disabled={busyId === c.id}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#c9a54e] px-4 text-[13.5px] font-bold text-[#173f2c] shadow-[0_3px_10px_rgba(150,110,20,0.25)] disabled:opacity-60"
                    >
                      {busyId === c.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                      受け取る
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error ? <p className="mt-2 text-[12.5px] font-semibold text-[#b91c1c]">{error}</p> : null}

      {opened && claims[opened.id] ? (
        <CouponTicketSheet
          storeId={storeId}
          storeName={storeName}
          coupon={opened}
          claim={claims[opened.id]!}
          onUsed={(cl) => setClaims((cur) => ({ ...cur, [opened.id]: cl }))}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </section>
  );
}

/** お店で見せる画面。今の時刻を秒まで出す。自分で使えるクーポンは「使う」を押せる */
function CouponTicketSheet({
  storeId,
  storeName,
  coupon,
  claim,
  onUsed,
  onClose,
}: {
  storeId: string;
  storeName: string;
  coupon: PublicStoreCoupon;
  claim: CouponClaim;
  onUsed: (c: CouponClaim) => void;
  onClose: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearInterval(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  async function redeemNow() {
    if (!window.confirm("お店の方の前で押してください。\n押すと「使用済み」になり、もう使えません。使いますか？")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/stores/${storeId}/coupons/${coupon.id}/use`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { claim?: CouponClaim; error?: string };
      if (!res.ok || !j.claim) throw new Error(j.error ?? "使えませんでした");
      onUsed(j.claim);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const used = Boolean(claim.usedAt);
  const time = now.toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const date = now.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short" });
  const period = periodLabel(coupon);

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/55 min-[600px]:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="クーポン"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-[26px] bg-[#fbf6ea] px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-4 shadow-2xl min-[600px]:rounded-[26px]"
      >
        <div className="flex items-center justify-between">
          <p className="truncate text-[12.5px] font-bold text-[#8a7340]">{storeName}</p>
          <button type="button" onClick={onClose} aria-label="閉じる" className="flex size-9 items-center justify-center rounded-full bg-black/5 text-[#344a3c]">
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className={cn("mt-3 overflow-hidden rounded-[20px] border-[1.5px] text-center", used ? "border-[#d6dbd6] bg-[#f2f3f1]" : "border-[#d9bc6e] bg-white")}>
          <div className={cn("px-4 py-4", used ? "bg-[#e3e6e2] text-[#6b776f]" : "bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]")}>
            <p className="text-[10.5px] font-bold tracking-[0.3em]">COUPON</p>
            <p className="mt-1 text-[22px] font-semibold leading-snug" style={{ fontFamily: SERIF }}>
              {coupon.title}
            </p>
            {coupon.detail ? <p className="mt-1 text-[12.5px] opacity-90">{coupon.detail}</p> : null}
          </div>
          <div className="border-t border-dashed border-[#e4d3a3] px-4 py-4">
            <p className="text-[11px] font-bold text-[#8a7340]">コード</p>
            <p className={cn("font-mono text-[30px] font-bold tracking-[0.25em]", used ? "text-[#9aa39c] line-through" : "text-[#163828]")}>{claim.code}</p>
            <p className="mt-2 text-[12px] font-semibold text-[#5f6d64]">
              {date} <span className="tabular-nums text-[15px] font-bold text-[#163828]">{time}</span>
            </p>
            {period || coupon.conditions ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#6b776f]">
                {period ? `使える期間：${period}` : ""}
                {period && coupon.conditions ? "　" : ""}
                {coupon.conditions ?? ""}
              </p>
            ) : null}
          </div>
        </div>

        {used ? (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[14px] font-bold text-[#2f6b47]">
            <Check className="size-5" aria-hidden />
            使用済み（
            {new Date(claim.usedAt!).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}）
          </p>
        ) : coupon.redeemMode === "self" ? (
          <>
            <p className="mt-4 text-center text-[12.5px] leading-relaxed text-[#5f6d64]">お店の方にこの画面を見せて、その場で「使う」を押してください。</p>
            <button
              type="button"
              onClick={() => void redeemNow()}
              disabled={busy}
              className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[15px] font-bold text-[#f6ebc8] disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              使う
            </button>
          </>
        ) : (
          <p className="mt-4 text-center text-[13px] font-semibold leading-relaxed text-[#3c4a40]">お店の方にこの画面を見せてください。<br />お店の方がコードを確かめて使用済みにします。</p>
        )}
        {error ? <p className="mt-2 text-center text-[12.5px] font-semibold text-[#b91c1c]">{error}</p> : null}
      </div>
    </div>,
    document.body,
  );
}
