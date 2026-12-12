"use client";

import { useEffect, useRef, useState } from "react";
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

export function periodLabel(c: Pick<PublicStoreCoupon, "startsOn" | "endsOn">): string | null {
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

/**
 * お店で見せる画面。コードと今の時刻（秒まで・動く印つき）を大きく出す。
 * 自分で使えるクーポンは「使う」→ 画面の中で確かめてから使用済みにする。使用済みははんこで見せる。
 */
export function CouponTicketSheet({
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
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (confirming) confirmRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [confirming]);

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
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/stores/${storeId}/coupons/${coupon.id}/use`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { claim?: CouponClaim; error?: string };
      if (!res.ok || !j.claim) throw new Error(j.error ?? "使えませんでした");
      setConfirming(false);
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
  const usedLabel = claim.usedAt
    ? new Date(claim.usedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  const period = periodLabel(coupon);
  const SHEET_BG = "#fbf6ea";

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 min-[600px]:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="クーポン"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-2.5 shadow-2xl min-[600px]:rounded-[28px] min-[600px]:pt-4"
        style={{ background: SHEET_BG }}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/15 min-[600px]:hidden" aria-hidden />
        <div className="flex items-center gap-2">
          <Ticket className="size-4 shrink-0 text-[#9a7a2c]" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-[#8a7340]">{storeName}</p>
          <button type="button" onClick={onClose} aria-label="閉じる" className="flex size-10 items-center justify-center rounded-full bg-black/5 text-[#344a3c]">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* チケット */}
        <div
          className={cn(
            "relative mt-3 overflow-hidden rounded-[22px] border-[1.5px] text-center shadow-[0_10px_28px_rgba(60,45,10,0.14)]",
            used ? "border-[#d6dbd6] bg-[#f4f5f3]" : "border-[#d9bc6e] bg-white",
          )}
        >
          <div className={cn("px-5 pb-4 pt-3.5", used ? "bg-[#e6e9e5] text-[#7c877f]" : "bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]")}>
            <p className="text-[10.5px] font-bold tracking-[0.35em] opacity-80">COUPON</p>
            <p className="mt-1 text-[21px] font-semibold leading-snug [overflow-wrap:anywhere] [word-break:keep-all]" style={{ fontFamily: SERIF }}>
              {coupon.title}
            </p>
            {coupon.detail ? <p className="mt-1 text-[12.5px] leading-relaxed opacity-90">{coupon.detail}</p> : null}
          </div>

          {/* 切り取り線（左右に切りこみ） */}
          <div className="relative h-0">
            <span className="absolute -left-[11px] -top-[11px] size-[22px] rounded-full" style={{ background: SHEET_BG }} aria-hidden />
            <span className="absolute -right-[11px] -top-[11px] size-[22px] rounded-full" style={{ background: SHEET_BG }} aria-hidden />
            <span className={cn("absolute inset-x-4 top-0 border-t-2 border-dashed", used ? "border-[#d3d8d2]" : "border-[#e8d9ad]")} aria-hidden />
          </div>

          <div className="relative px-5 pb-3.5 pt-4">
            <p className="text-[11px] font-bold tracking-[0.15em] text-[#8a7340]">コード</p>
            <p className={cn("mt-0.5 font-mono text-[36px] font-bold leading-none tracking-[0.22em]", used ? "text-[#b3bab4]" : "text-[#163828]")}>
              {claim.code}
            </p>

            {used ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
                <div className="-rotate-[10deg] rounded-[14px] border-[3px] border-[#2f6b47] bg-white/85 px-5 py-2 text-[#2f6b47] shadow-sm">
                  <p className="flex items-center justify-center gap-1.5 text-[24px] font-bold tracking-[0.12em]">
                    <Check className="size-6" strokeWidth={3} />
                    使用済み
                  </p>
                  <p className="text-[12px] font-bold tabular-nums">{usedLabel}</p>
                </div>
              </div>
            ) : (
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#eef5ef] px-3.5 py-1.5">
                <span className="relative flex size-2.5" aria-hidden>
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#2f9e5c] opacity-60" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-[#2f9e5c]" />
                </span>
                <span className="text-[12.5px] font-semibold text-[#3c5a46]">{date}</span>
                <span className="text-[18px] font-bold tabular-nums text-[#163828]">{time}</span>
              </div>
            )}
          </div>

          <dl className="mx-4 mb-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-[12px] bg-black/[0.035] px-3.5 py-2 text-left text-[12.5px] leading-relaxed">
            <dt className="font-bold text-[#8a7340]">使える期間</dt>
            <dd className="text-[#3c4a40]">{period ?? "期限なし"}・1人1回</dd>
            {coupon.conditions ? (
              <>
                <dt className="font-bold text-[#8a7340]">条件</dt>
                <dd className="text-[#3c4a40]">{coupon.conditions}</dd>
              </>
            ) : null}
          </dl>
        </div>

        {/* 下の操作 */}
        {used ? (
          <>
            <p className="mt-3.5 text-center text-[13px] leading-relaxed text-[#5f6d64]">使い終わりました。ご利用ありがとうございました。</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-[14px] border-[1.5px] border-[#cfd8d1] bg-white text-[15px] font-bold text-[#344a3c]"
            >
              閉じる
            </button>
          </>
        ) : coupon.redeemMode === "self" ? (
          confirming ? (
            <div ref={confirmRef} className="mt-3.5 rounded-[16px] border-[1.5px] border-[#e6cf8f] bg-[#fff8e6] p-3.5">
              <p className="text-center text-[15px] font-bold text-[#163828]">今、使いますか？</p>
              <p className="mt-1 text-center text-[12.5px] leading-relaxed text-[#6b5a2a]">使うと「使用済み」になり、もう一度は使えません。</p>
              <div className="mt-3 grid grid-cols-[1fr_1.4fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={busy}
                  className="h-12 rounded-[14px] border-[1.5px] border-[#cfd8d1] bg-white text-[14.5px] font-bold text-[#344a3c] disabled:opacity-60"
                >
                  やめる
                </button>
                <button
                  type="button"
                  onClick={() => void redeemNow()}
                  disabled={busy}
                  className="flex h-12 items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[15px] font-bold text-[#f6ebc8] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  使う
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-3.5 text-center text-[13px] leading-relaxed text-[#3c4a40]">
                お店で使うときに、<b className="text-[#163828]">その場で</b>押してください
              </p>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="mt-2.5 flex h-[52px] w-full items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[16px] font-bold text-[#f6ebc8] shadow-[0_6px_16px_rgba(23,63,44,0.25)]"
              >
                <Ticket className="size-5" aria-hidden />
                使う
              </button>
            </>
          )
        ) : (
          <div className="mt-4 rounded-[14px] bg-[#eef5ef] px-4 py-3 text-center">
            <p className="text-[14px] font-bold text-[#163828]">お店の方にこの画面を見せてください</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#4c6355]">お店の方がコードを確かめて、使用済みにします。</p>
          </div>
        )}
        {error ? <p className="mt-2 text-center text-[12.5px] font-semibold text-[#b91c1c]">{error}</p> : null}
      </div>
    </div>,
    document.body,
  );
}
