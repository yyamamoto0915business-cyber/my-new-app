"use client";

import Link from "next/link";
import { CalendarCheck, ChevronRight, Store } from "lucide-react";
import type { EventLinkedStore } from "@/lib/stores/event-linked-store";
import { isPartnerImageUrl } from "@/lib/images/partner-image";

/**
 * イベントのページの「このイベントのお店」。
 * ホームなどでイベントを見つけた人が、お店のページと予約ボタンへ進めるようにする
 * （予約リンクはお店のもの。代わりに掲載＋アフィリエイトなら、お店のページと同じく PR と紹介料の一文を出す）。
 */
export function EventLinkedStoreCard({ store }: { store: EventLinkedStore }) {
  const trackBooking = () => {
    if (!store.trackClicks) return;
    const body = JSON.stringify({ storeId: store.id, link: "booking" });
    try {
      if (navigator.sendBeacon?.("/api/clicks", body)) return;
    } catch {
      /* sendBeacon が使えないときは下で送る */
    }
    void fetch("/api/clicks", { method: "POST", body, keepalive: true }).catch(() => {});
  };

  return (
    <section className="mt-3 rounded-[16px] border border-[#e6dfcc] bg-white p-3 min-[900px]:max-w-[520px]" aria-label="このイベントのお店">
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-[#7a6a3a]">
        <Store className="size-3.5" aria-hidden />
        このイベントのお店
        {store.editorialPr ? (
          <span className="ml-auto rounded-full border border-[#e2cf94] bg-gradient-to-b from-[#fbf1cf] to-[#f1dc98] px-2 py-px text-[10.5px] font-bold tracking-wide text-[#6b5414]">
            PR
          </span>
        ) : null}
      </div>

      <Link href={store.href} className="flex items-center gap-3 rounded-[12px] active:bg-[#f7f4ea]">
        <span className="relative size-14 shrink-0 overflow-hidden rounded-[10px] bg-[#f1ede0]">
          {store.coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- 提携先の写真は最適化を通さずそのまま出す（partner-image.ts）
            <img src={store.coverImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-[#b0913f]">
              <Store className="size-6" aria-hidden />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-bold text-[#173f2c]">{store.name}</span>
          {store.category || store.address ? (
            <span className="mt-0.5 block truncate text-[12px] text-[#6b776f]">
              {[store.category, store.address].filter(Boolean).join("・")}
            </span>
          ) : null}
          {isPartnerImageUrl(store.coverImageUrl) ? (
            <span className="mt-0.5 block text-[10.5px] text-[#9aa39d]">写真：じゃらん 遊び・体験予約</span>
          ) : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-[#a9b3ac]" aria-hidden />
      </Link>

      {store.bookingUrl ? (
        <>
          <a
            href={store.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={trackBooking}
            className="mt-2.5 flex h-11 items-center justify-center gap-1.5 rounded-[14px] border border-[#d9bc6e] bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] px-3 text-[13.5px] font-bold text-[#3b2f0b] shadow-[0_3px_10px_rgba(176,145,63,0.25)]"
          >
            <CalendarCheck className="size-4" aria-hidden />
            <span className="truncate">{store.bookingLabel}</span>
          </a>
          {store.editorialPr ? (
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#7a857e]">
              予約は外部のサイトで行います。このリンクから予約されると、まちのはに紹介料が支払われることがあります。
              {/* 楽天ウェブサービスのデータを出すときのクレジット（お店のページと同じ） */}
              {/rakuten\.co\.jp/.test(store.bookingUrl) ? (
                <>
                  {" "}
                  <a href="https://developers.rakuten.com/" target="_blank" rel="noopener noreferrer" className="underline">
                    Supported by Rakuten Developers
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
