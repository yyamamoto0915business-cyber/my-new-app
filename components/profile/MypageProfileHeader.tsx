"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart, MapPin, Pencil, Plus, Settings, Share } from "lucide-react";
import { ProfileBannerAvatar } from "./profile-banner-avatar";
import { AccountVisibilityChip } from "./account-visibility-chip";
import { MyAlbumProfileShareSheet } from "./posts/MyAlbumProfileShareSheet";

const MYPAGE_BG = "/profile/mypage-bg.png";

type Props = {
  displayName: string;
  avatarUrl: string | null;
  bio?: string | null;
  region?: string | null;
  handle: string | null;
  /** シェアするページ（自分のアルバムの公開ページ）に使う */
  userId: string;
  counts: { posts: number; followers: number; following: number };
};

/**
 * マイページの上（2026-12-10〜）。インスタのプロフィールの並べ方を参考に、
 * 左に写真・右に数字、その下に名前と自己紹介、「編集」「シェア」のボタン。
 * 色・角の丸み・まちの水彩は MachiGlyph のまま。
 */
export function MypageProfileHeader({
  displayName,
  avatarUrl,
  bio,
  region,
  handle,
  userId,
  counts,
}: Props) {
  const [shareOpen, setShareOpen] = useState(false);

  const stats = [
    { href: "#mypage-posts", value: counts.posts, label: "投稿" },
    { href: "/profile/follows?tab=followers", value: counts.followers, label: "フォロワー" },
    { href: "/profile/follows?tab=following", value: counts.following, label: "フォロー中" },
  ];

  return (
    <section className="relative overflow-hidden rounded-[16px] border border-[#e8e6e0] bg-white shadow-[0_2px_12px_rgba(0,0,0,.05)]">
      {/* まちの水彩をうすく右上に（MachiGlyph らしさ） */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[112px]" aria-hidden>
        <Image
          src={MYPAGE_BG}
          alt=""
          fill
          priority
          className="object-cover object-[72%_center] opacity-70"
          sizes="(max-width: 899px) 100vw, 760px"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #fff 0%, rgba(255,255,255,.92) 34%, rgba(255,255,255,.45) 62%, rgba(255,255,255,.1) 100%), linear-gradient(180deg, transparent 55%, #fff 100%)",
          }}
        />
      </div>

      <div className="relative px-4 pb-3.5 pt-4 min-[900px]:px-6 min-[900px]:pt-5">
        {/* 1段目：写真＋数字 */}
        <div className="flex items-center gap-4 min-[900px]:gap-8">
          <Link href="/profile/edit" className="relative shrink-0" aria-label="プロフィール写真を編集">
            <span className="relative block h-[76px] w-[76px] overflow-hidden rounded-full border-[2.5px] border-white shadow-[0_2px_10px_rgba(22,56,40,.14)] ring-2 ring-[#cfe5d6] min-[900px]:h-[92px] min-[900px]:w-[92px]">
              <ProfileBannerAvatar avatarUrl={avatarUrl} displayName={displayName} />
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#2f7d4e] text-white">
              <Plus className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden />
            </span>
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1
                className="min-w-0 truncate text-[18px] font-bold leading-tight text-[#18181a]"
                style={{ fontFamily: "'Noto Serif JP', serif" }}
              >
                {displayName}
              </h1>
              <AccountVisibilityChip className="shrink-0" />
            </div>
            <ul className="mt-2 grid grid-cols-3">
              {stats.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="flex flex-col items-start rounded-lg py-0.5 active:bg-[#f2f7f3]">
                    <span className="text-[18px] font-bold leading-tight tabular-nums text-[#18181a]">
                      {s.value}
                    </span>
                    <span className="text-[11.5px] text-[#5c5a56]">{s.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2段目：自己紹介・地域 */}
        {bio || region ? (
          <div className="mt-3 space-y-1">
            {bio ? (
              <p className="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed text-[#2c2b28]">{bio}</p>
            ) : null}
            {region ? (
              <p className="flex items-center gap-1 text-[12px] text-[#8c8a84]">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                <span className="truncate">{region}</span>
              </p>
            ) : null}
          </div>
        ) : null}

        {/* 3段目：ボタン */}
        <div className="mt-3 flex items-stretch gap-2">
          <Link
            href="/profile/edit"
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#eef5f0] text-[12.5px] font-semibold text-[#1f5e3a] active:bg-[#e2efe6]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            プロフィール編集
          </Link>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#eef5f0] text-[12.5px] font-semibold text-[#1f5e3a] active:bg-[#e2efe6]"
          >
            <Share className="h-3.5 w-3.5" aria-hidden />
            シェア
          </button>
          <Link
            href="/saved"
            aria-label="お気に入り"
            title="お気に入り"
            className="flex h-9 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#fbeff3] text-[#d0567a] active:bg-[#f6e2e9]"
          >
            <Heart className="h-4 w-4" aria-hidden />
          </Link>
          {/* 設定：スマホは上のベルの右。PC はここに出す */}
          <Link
            href="/profile/menu"
            aria-label="設定・サポート"
            title="設定・サポート"
            className="hidden h-9 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#f2f1ed] text-[#5c5a56] hover:bg-[#ebe9e3] min-[900px]:flex"
          >
            <Settings className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>

      <MyAlbumProfileShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        path={`/users/${userId}/album`}
        handle={handle?.replace(/^@/, "") || "machi_glyph"}
        displayName={displayName}
      />
    </section>
  );
}
