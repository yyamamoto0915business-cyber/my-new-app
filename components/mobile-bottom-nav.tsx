"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useScopedUnreadCount } from "@/hooks/use-scoped-unread-count";
import { isMessagesConversationRoute } from "@/lib/is-messages-conversation-route";
import { isProfileEditRoute } from "@/lib/is-profile-edit-route";
import { isEventFormRoute } from "@/lib/is-event-form-route";
import { isAuthRoute } from "@/lib/is-auth-route";
import { isPlayRoute, isStandaloneRoute } from "@/lib/is-play-route";
import { isCheckinScanRoute } from "@/lib/is-checkin-scan-route";
import { isOrganizerDashboardPath } from "@/lib/top-mode-active";
import { cn } from "@/lib/utils";
import { prefetchMypageSummary } from "@/lib/prefetch-mypage-summary";
import { prefetchMyPosts } from "@/lib/prefetch-my-posts";
import { setModeCookie } from "@/lib/mode-preference";
import { Sparkles } from "lucide-react";
import { ParticipationPassIcon } from "@/components/pass/ParticipationPassIcon";
import { PlayResumeBar } from "@/components/play/PlayResume";

const MOBILE_ITEMS = [
  { id: "home" as const, href: "/", label: "ホーム", icon: "home" },
  // みんなの投稿は下の2番目（インスタのリールと同じ位置）。上の切りかえタブはやめた
  { id: "posts" as const, href: "/posts", label: "みんなの投稿", icon: "posts" },
  { id: "pass" as const, href: "/pass", label: "参加パス", icon: "pass" },
  { id: "messages" as const, href: "/messages", label: "チャット", icon: "messages" },
  { id: "profile" as const, href: "/profile", label: "マイページ", icon: "profile" },
] as const;

function NavIcon({ icon, active }: { icon: string; active: boolean }) {
  const stroke = active ? "#2f7d4e" : "#7a8a80";
  if (icon === "home") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    );
  }
  if (icon === "pass") {
    return <ParticipationPassIcon className="h-5 w-5" stroke={stroke} />;
  }
  if (icon === "messages") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    );
  }
  if (icon === "posts") {
    return <Sparkles className="h-5 w-5" stroke={stroke} strokeWidth={2} aria-hidden />;
  }
  if (icon === "profile") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    );
  }
  return null;
}

/** モバイル用5項目ナビ（ホーム/みんなの投稿/参加パス/チャット/マイページ）。マイアルバムはマイページの中から開く。 */
export function MobileBottomNav() {
  /** 初回から DOM に Link を出す（SSR 含む）→ ビューポート内プリフェッチが効き、モバイルのタップが速くなりやすい */
  const pathname = usePathname() ?? "";
  const authRoute = isAuthRoute(pathname);
  // 利用者のチャット（/messages）に出る会話の分だけ。主催者として参加している会話は主催者のチャットに出る
  const unreadCount = useScopedUnreadCount("member", !authRoute);
  /** pathname 依存の active 表示はマウント後に揃える（SSR/CSR の不一致を防ぐ） */
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const items = MOBILE_ITEMS;

  const getHref = (item: (typeof MOBILE_ITEMS)[number]) => item.href;

  const isActive = (item: (typeof MOBILE_ITEMS)[number]) => {
    if (!hydrated) return false;
    if (item.id === "home") {
      return pathname === "/";
    }
    if (item.id === "posts") return pathname === "/posts" || pathname.startsWith("/posts/");
    if (item.id === "profile") return pathname.startsWith("/profile");
    /** QR読み取り・受付（/checkin/〜）も参加パスの一部として扱う */
    if (item.id === "pass") {
      return pathname.startsWith("/pass") || pathname.startsWith("/checkin");
    }
    /** messages は href がそのままプレフィックスになる */
    return pathname.startsWith(item.href);
  };

  const showBadge = (icon: string) =>
    hydrated &&
    (icon === "profile" || icon === "messages") &&
    unreadCount > 0;

  if (
    authRoute ||
    // 主催者モードは専用の下部ナビ（OrganizerBottomNav）を出す
    isOrganizerDashboardPath(pathname) ||
    isPlayRoute(pathname) ||
    isStandaloneRoute(pathname) ||
    isCheckinScanRoute(pathname) ||
    isMessagesConversationRoute(pathname) ||
    isProfileEditRoute(pathname) ||
    isEventFormRoute(pathname) ||
    // 投稿の作成・編集は、下の「投稿する」バーと重ならないよう隠す
    pathname === "/posts/new" ||
    /^\/posts\/[^/]+\/edit$/.test(pathname) ||
    pathname === "/application-form-preview" ||
    pathname === "/applications-confirm-preview" ||
    pathname.includes("/application-form")
  ) {
    return null;
  }

  return (
    <nav
      data-mg-chrome="mobile-bottom"
      // 前と同じく、画面の下にぴったり付く帯にする
      className="fixed bottom-0 left-0 right-0 z-[45] border-t border-[#dde9e1] bg-[#f7fbf8]/98 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-4px_16px_rgba(22,56,40,0.05)] backdrop-blur-sm min-[900px]:hidden"
      aria-label="モバイルナビゲーション"
      role="navigation"
      suppressHydrationWarning
    >
      <PlayResumeBar />
      <div className="mx-auto flex w-full items-stretch justify-around gap-0 px-1 tablet:max-w-[560px]">
        {items.map((item) => {
          const href = getHref(item);
          const active = isActive(item);
          return (
          <Link
            key={item.id}
            href={href}
            prefetch
            onTouchStart={item.id === "profile" ? () => { void prefetchMypageSummary(); void prefetchMyPosts(); } : undefined}
            onMouseEnter={item.id === "profile" ? () => { void prefetchMypageSummary(); void prefetchMyPosts(); } : undefined}
            onClick={
              // 前の上の切りかえタブと同じく、どちらを見ていたかを覚えておく
              item.id === "home"
                ? () => setModeCookie("EVENT")
                : item.id === "posts"
                  ? () => setModeCookie("VOLUNTEER")
                  : undefined
            }
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative mx-0.5 flex min-h-[48px] flex-1 touch-manipulation flex-col items-center justify-center gap-px px-0.5 py-1 text-[10px] transition-colors",
              active ? "text-[#2f7d4e]" : "text-[#7a8a80]"
            )}
            suppressHydrationWarning
          >
            <span
              className={cn(
                "relative inline-flex items-center justify-center rounded-full px-3 py-1",
                active && "bg-[#eef6f2]"
              )}
              suppressHydrationWarning
            >
              <NavIcon icon={item.icon} active={active} />
              {showBadge(item.icon) && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium leading-none text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </span>
            <span className="whitespace-nowrap text-center text-[10px] leading-tight">
              {item.label}
            </span>
          </Link>
        );})}
      </div>
    </nav>
  );
}
