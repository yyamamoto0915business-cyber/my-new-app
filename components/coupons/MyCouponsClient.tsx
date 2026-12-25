"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import Link from "next/link";
import { ChevronRight, Ticket } from "lucide-react";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { getLoginUrl } from "@/lib/auth-utils";
import { CouponTicketSheet, periodLabel } from "@/components/stores/detail/StoreCoupons";
import type { CouponClaim, MyCouponItem } from "@/lib/stores/coupon-shared";
import { cn } from "@/lib/utils";

/**
 * マイページの「クーポン」（2026-12）。お店で受け取ったクーポンを全部のお店からまとめて出す。
 * お店に着いたら、ここから開いてすぐ見せられる（お店のページを探し直さなくていい）。
 */

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
}

function doneLabel(item: MyCouponItem): string {
  if (item.state === "used") return `使用済み・${shortDate(item.claim.usedAt!)}`;
  if (item.state === "expired") return "期限切れ";
  return "配布が終わりました";
}

export function MyCouponsClient() {
  const [items, setItems] = useState<MyCouponItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchWithTimeout("/api/me/store-coupons", { cache: "no-store" }, 10000);
      if (res.status === 401) {
        window.location.assign(getLoginUrl("/coupons"));
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { items?: MyCouponItem[]; error?: string };
      if (!res.ok) throw new Error(j.error ?? "読み込めませんでした");
      setItems(j.items ?? []);
    } catch (e) {
      setError((e as Error).message);
      setItems((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = (items ?? []).filter((i) => i.state === "usable" || i.state === "notYet");
  const done = (items ?? []).filter((i) => i.state !== "usable" && i.state !== "notYet");
  const opened = items?.find((i) => i.claim.id === openId) ?? null;

  function onUsed(claim: CouponClaim) {
    setItems((cur) => cur?.map((i) => (i.claim.id === claim.id ? { ...i, claim, state: "used" } : i)) ?? cur);
  }

  return (
    <div className="relative z-[1] min-h-svh bg-white">
      <div className="mx-auto max-w-[720px]">
        <header className="px-4 pb-2 pt-4 min-[900px]:pt-8">
          <h1 className="font-serif text-[20px] font-semibold tracking-[0.02em] text-[#163828]">クーポン</h1>
          <p className="mt-0.5 text-[12px] text-[#7b877f]">お店で受け取ったクーポン。お店で開いて見せられます</p>
        </header>

        <main className="px-4 pb-28">
          {error ? <p className="mb-3 rounded-[10px] bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p> : null}

          {items === null ? (
            <div className="space-y-3 pt-2">
              {[0, 1].map((i) => (
                <div key={i} className="h-[104px] animate-pulse rounded-[18px] bg-[#f3f1ea]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-16 items-center justify-center rounded-full border-2 border-[#163828] text-[#163828]">
                <Ticket className="size-7" strokeWidth={1.8} aria-hidden />
              </span>
              <p className="mt-4 font-serif text-[18px] font-semibold text-[#163828]">まだクーポンはありません</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#6b776f]">お店のページでクーポンを受け取ると、ここに並びます。</p>
              <Link href="/machi" className="mt-5 inline-flex h-11 items-center rounded-full bg-[#173f2c] px-5 text-[14px] font-bold text-[#f6ebc8]">
                まちのお店を見る
              </Link>
            </div>
          ) : (
            <>
              <h2 className="mb-2 mt-2 text-[13px] font-bold text-[#163828]">
                使えるクーポン <span className="text-[#8a968c]">{active.length}</span>
              </h2>
              {active.length === 0 ? (
                <p className="rounded-[14px] bg-[#f6f4ee] px-4 py-4 text-center text-[13px] text-[#6b776f]">今使えるクーポンはありません</p>
              ) : (
                <ul className="space-y-3">
                  {active.map((item) => (
                    <li key={item.claim.id}>
                      <ActiveCard item={item} onOpen={() => setOpenId(item.claim.id)} />
                    </li>
                  ))}
                </ul>
              )}

              {done.length > 0 ? (
                <>
                  <h2 className="mb-2 mt-7 text-[13px] font-bold text-[#8a968c]">使い終わったもの</h2>
                  <ul className="divide-y divide-[#eef0ec] rounded-[16px] border border-[#eef0ec]">
                    {done.map((item) => {
                      const body = (
                        <>
                          <Thumb item={item} dim />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] text-[#8a968c]">{item.store.name}</span>
                            <span className="block truncate text-[14px] font-semibold text-[#6b776f]">{item.coupon.title}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#f1f3f0] px-2.5 py-1 text-[11px] font-bold text-[#7c877f]">{doneLabel(item)}</span>
                        </>
                      );
                      return (
                        <li key={item.claim.id}>
                          {item.state === "used" ? (
                            <button type="button" onClick={() => setOpenId(item.claim.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
                              {body}
                            </button>
                          ) : (
                            <Link href={item.store.href} className="flex items-center gap-3 px-3 py-2.5">
                              {body}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : null}
            </>
          )}
        </main>
      </div>

      {opened ? (
        <CouponTicketSheet
          storeId={opened.store.id}
          storeName={opened.store.name}
          coupon={opened.coupon}
          claim={opened.claim}
          onUsed={onUsed}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}

function Thumb({ item, dim = false }: { item: MyCouponItem; dim?: boolean }) {
  return (
    <span className={cn("relative block size-11 shrink-0 overflow-hidden rounded-[12px] bg-[#f3ecd8]", dim && "opacity-60 grayscale")}>
      {item.store.coverImageUrl ? (
        <Image src={item.store.coverImageUrl} alt="" fill sizes="44px" className="object-cover" unoptimized={isPartnerImageUrl(item.store.coverImageUrl)} />
      ) : (
        <span className="flex size-full items-center justify-center text-[#b0913f]">
          <Ticket className="size-5" aria-hidden />
        </span>
      )}
    </span>
  );
}

function ActiveCard({ item, onOpen }: { item: MyCouponItem; onOpen: () => void }) {
  const period = periodLabel(item.coupon);
  const notYet = item.state === "notYet";
  return (
    <div className="relative flex overflow-hidden rounded-[18px] border border-[#ead9a6] bg-gradient-to-br from-[#fffaf0] to-[#fbefd2] shadow-[0_6px_18px_rgba(120,90,20,0.10)]">
      <div className="relative flex w-[58px] shrink-0 flex-col items-center justify-center bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]">
        <Ticket className="size-5" aria-hidden />
        <span className="mt-1 text-[9px] font-bold tracking-[0.2em]">COUPON</span>
        <span className="absolute -right-[7px] top-0 h-full w-[14px] bg-[radial-gradient(circle_at_7px_10px,#fffaf0_5px,transparent_5.5px)] bg-[length:14px_18px]" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 px-3.5 py-3">
        <Link href={item.store.href} className="flex items-center gap-1.5 text-[12px] font-bold text-[#8a7340]">
          <span className="truncate">{item.store.name}</span>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
        </Link>
        <p className="mt-0.5 text-[16.5px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [word-break:keep-all]" style={{ fontFamily: SERIF }}>
          {item.coupon.title}
        </p>
        <p className="mt-1 text-[11.5px] font-semibold text-[#8a7340]">
          {notYet && item.coupon.startsOn ? `${periodLabel({ startsOn: item.coupon.startsOn, endsOn: null })}使えます` : (period ?? "期限なし")}
          {item.coupon.redeemMode === "staff" ? "・お店の方が確かめます" : ""}
        </p>
        <button
          type="button"
          onClick={onOpen}
          disabled={notYet}
          className="mt-2.5 inline-flex h-10 items-center gap-1.5 rounded-[12px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[13.5px] font-bold text-[#f6ebc8] disabled:border-transparent disabled:bg-none disabled:bg-[#efe7d0] disabled:text-[#8a7340]"
        >
          {notYet ? "まだ使えません" : "お店で見せる"}
        </button>
      </div>
    </div>
  );
}
