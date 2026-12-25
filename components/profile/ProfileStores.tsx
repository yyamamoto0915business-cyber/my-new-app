"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import Link from "next/link";
import { ChevronRight, Store, Truck } from "lucide-react";
import type { ProfileStore, ProfileStoreOwner } from "@/app/api/users/[id]/stores/route";

function storeHref(s: ProfileStore) {
  return s.kind === "kitchen_car" ? `/kitchen-cars/${s.id}` : `/stores/${s.id}`;
}

/** その人が出しているお店・キッチンカー（なければ空）と、プロフィールが空のときに代わりに出す運営のアイコン・紹介文 */
export function useProfileStores(ownerId: string | null | undefined) {
  const [stores, setStores] = useState<ProfileStore[]>([]);
  const [owner, setOwner] = useState<ProfileStoreOwner | null>(null);
  useEffect(() => {
    if (!ownerId) {
      setStores([]);
      setOwner(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/users/${ownerId}/stores`)
      .then((r) => (r.ok ? r.json() : { stores: [] }))
      .then((d: { stores?: ProfileStore[]; owner?: ProfileStoreOwner | null }) => {
        if (cancelled) return;
        setStores(Array.isArray(d.stores) ? d.stores : []);
        setOwner(d.owner ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ownerId]);
  return { stores, owner };
}

/** プロフィールの下・タブの上に出すお店のカード（インスタのお店のアカウントのリンクのような1行） */
export function ProfileStoreLinks({ stores }: { stores: ProfileStore[] }) {
  if (stores.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 px-4 pb-3 pt-1 min-[900px]:px-0">
      {stores.map((s) => {
        const Icon = s.kind === "kitchen_car" ? Truck : Store;
        const photo = s.coverImageUrl || s.galleryImages[0] || null;
        return (
          <Link
            key={s.id}
            href={storeHref(s)}
            className="flex items-center gap-3 rounded-[16px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] px-3 py-2.5 no-underline transition active:scale-[0.99]"
          >
            <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[12px] bg-white">
              {photo ? (
                <Image src={photo} alt="" fill sizes="44px" className="object-cover" unoptimized={isPartnerImageUrl(photo)} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[#b0913f]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[10.5px] font-bold tracking-[0.12em] text-[#b0913f]">
                <Icon className="h-3 w-3" aria-hidden />
                {s.kind === "kitchen_car" ? "キッチンカー" : "お店・教室"}
                {s.category ? `・${s.category}` : ""}
              </span>
              <span className="mt-0.5 block truncate text-[14px] font-bold text-[#163828]">{s.name}</span>
            </span>
            <span className="flex shrink-0 items-center text-[12px] font-bold text-[#1f5e3a]">
              お店のページ
              <ChevronRight className="h-4 w-4" aria-hidden />
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** 投稿がまだないとき、お店の写真で一覧を埋める（押すとお店のページへ） */
export function ProfileStorePhotos({ stores }: { stores: ProfileStore[] }) {
  const photos: { src: string; store: ProfileStore }[] = [];
  for (const s of stores) {
    const list = [s.coverImageUrl, ...s.galleryImages].filter((u): u is string => Boolean(u));
    for (const src of [...new Set(list)]) photos.push({ src, store: s });
  }
  if (photos.length === 0) return null;
  const names = [...new Set(photos.map((p) => p.store.name))];
  return (
    <div>
      <p className="px-4 pb-2 pt-3 text-[12px] font-bold text-[#7b877f] min-[900px]:px-0">
        {names.join("・")}の写真
      </p>
      <div className="grid grid-cols-3 gap-[2px]">
        {photos.slice(0, 12).map(({ src, store }) => (
          <Link key={src} href={storeHref(store)} className="relative block aspect-[4/5] overflow-hidden bg-[#f1f3f0]" aria-label={`${store.name}のページへ`}>
            <Image src={src} alt="" fill sizes="(max-width: 760px) 33vw, 250px" className="object-cover" unoptimized={isPartnerImageUrl(src)} />
          </Link>
        ))}
      </div>
    </div>
  );
}
