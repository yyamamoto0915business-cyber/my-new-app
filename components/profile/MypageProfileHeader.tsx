"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart, MapPin, Pencil, Plus, Settings, Share, Ticket } from "lucide-react";
import { ProfileBannerAvatar } from "./profile-banner-avatar";
import { AccountVisibilityChip } from "./account-visibility-chip";
import { MyAlbumProfileShareSheet } from "./posts/MyAlbumProfileShareSheet";
import { AuthorFollowButton } from "@/components/posts/AuthorFollowButton";
import { ModerationMenu } from "@/components/moderation/ModerationMenu";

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
  /** ほかの人のページのとき。編集・シェアの代わりにフォロー・チャット・「…」を出す */
  other?: {
    blockedByMe?: boolean;
    onFollowChange?: (status: "none" | "pending" | "accepted" | "self" | "rejected") => void;
    onBlockChange?: (blocked: boolean) => void;
  };
};

/**
 * マイページの上（2026-12-10〜）。インスタのプロフィールの並べ方を参考に、
 * 左に写真・右に数字、その下に名前と自己紹介、「編集」「シェア」のボタン。
 * 色・角の丸み・まちの水彩は MachiGlyph のまま。
 */
function StatBody({ value, label }: { value: number; label: string }) {
  return (
    <>
      <span className="text-[15px] font-semibold leading-tight tabular-nums text-[#18181a]">{value}</span>
      <span className="mt-px text-[12px] leading-tight text-[#6b6a66]">{label}</span>
    </>
  );
}

export function MypageProfileHeader({
  displayName,
  avatarUrl,
  bio,
  region,
  handle,
  userId,
  counts,
  other,
}: Props) {
  const isOwn = !other;
  const [shareOpen, setShareOpen] = useState(false);
  const avatarCircle = (
    <span className="relative block h-[82px] w-[82px] overflow-hidden rounded-full border-[3px] border-white shadow-[0_2px_12px_rgba(22,56,40,.12)] ring-[1.5px] ring-[#bcd9c5] min-[900px]:h-[96px] min-[900px]:w-[96px]">
      <ProfileBannerAvatar avatarUrl={avatarUrl} displayName={displayName} />
    </span>
  );

  const stats = [
    { href: "#mypage-posts", value: counts.posts, label: "投稿" },
    { href: isOwn ? "/profile/follows?tab=followers" : null, value: counts.followers, label: "フォロワー" },
    { href: isOwn ? "/profile/follows?tab=following" : null, value: counts.following, label: "フォロー中" },
  ];

  return (
    <section className="relative -mx-4 overflow-hidden min-[900px]:mx-0 min-[900px]:rounded-[18px]">
      {/* まちの水彩をうすく右上に（MachiGlyph らしさ） */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[112px]" aria-hidden>
        <Image
          src={MYPAGE_BG}
          alt=""
          fill
          priority
          className="object-cover object-[72%_center] opacity-60"
          sizes="(max-width: 899px) 100vw, 760px"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #fff 0%, rgba(255,255,255,.9) 38%, rgba(255,255,255,.4) 70%, rgba(255,255,255,.15) 100%), linear-gradient(180deg, transparent 40%, #fff 100%)",
          }}
        />
      </div>

      <div className="relative px-4 pb-2 pt-3 min-[900px]:px-2 min-[900px]:pt-4">
        {/* 1段目：写真＋数字 */}
        <div className="flex items-center gap-4 min-[900px]:gap-8">
          {isOwn ? (
            <Link href="/profile/edit" className="relative shrink-0" aria-label="プロフィール写真を編集">
              {avatarCircle}
              <span className="absolute bottom-0 right-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white bg-[#163828] text-white">
                <Plus className="h-3 w-3" strokeWidth={3} aria-hidden />
              </span>
            </Link>
          ) : (
            <div className="relative shrink-0">{avatarCircle}</div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1
                className="min-w-0 truncate text-[16px] font-semibold leading-tight tracking-[0.01em] text-[#18181a]"
                style={{ fontFamily: "'Noto Serif JP', serif" }}
              >
                {displayName}
              </h1>
              {isOwn ? <AccountVisibilityChip className="shrink-0" /> : null}
            </div>
            <ul className="mt-2.5 grid grid-cols-3 gap-1">
              {stats.map((s) => (
                <li key={s.label}>
                  {s.href ? (
                    <Link href={s.href} className="flex flex-col items-start rounded-md active:opacity-60">
                      <StatBody value={s.value} label={s.label} />
                    </Link>
                  ) : (
                    <div className="flex flex-col items-start">
                      <StatBody value={s.value} label={s.label} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2段目：自己紹介・地域 */}
        {bio || region ? (
          <div className="mt-2.5 space-y-0.5">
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

        {/* 3段目：ボタン（ほかの人のページはフォロー・チャット・「…」） */}
        {other ? (
          <div className="mg-profile-other-actions mt-3 flex items-center gap-1.5">
            {other.blockedByMe ? null : (
              <AuthorFollowButton
                authorId={userId}
                stretch
                hideAlbumLink
                onStatusChange={other.onFollowChange}
              />
            )}
            <ModerationMenu
              targetType="user"
              targetId={userId}
              authorId={userId}
              authorName={displayName}
              initialBlocked={other.blockedByMe}
              onBlockChange={other.onBlockChange}
              className="flex h-8 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#f2f1ed] text-[#5c5a56]"
              iconClassName="h-4 w-4"
            />
          </div>
        ) : (
        <div className="mt-3 flex items-stretch gap-1.5">
          <Link
            href="/profile/edit"
            className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#eef4f0] text-[12.5px] font-semibold text-[#163828] active:bg-[#e2ece5]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            プロフィール編集
          </Link>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#eef4f0] text-[12.5px] font-semibold text-[#163828] active:bg-[#e2ece5]"
          >
            <Share className="h-3.5 w-3.5" aria-hidden />
            シェア
          </button>
          <Link
            href="/coupons"
            aria-label="クーポン"
            title="クーポン"
            className="flex h-8 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#fbf3dc] text-[#9a7a2c] active:bg-[#f5e9c6]"
          >
            <Ticket className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            href="/saved"
            aria-label="お気に入り"
            title="お気に入り"
            className="flex h-8 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#fbeff3] text-[#d0567a] active:bg-[#f6e2e9]"
          >
            <Heart className="h-4 w-4" aria-hidden />
          </Link>
          {/* 設定：スマホは上のベルの右。PC はここに出す */}
          <Link
            href="/profile/menu"
            aria-label="設定・サポート"
            title="設定・サポート"
            className="hidden h-8 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#f2f1ed] text-[#5c5a56] hover:bg-[#ebe9e3] min-[900px]:flex"
          >
            <Settings className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        )}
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
