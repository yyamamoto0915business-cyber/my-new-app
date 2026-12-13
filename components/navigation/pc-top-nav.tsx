"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { createClient } from "@/lib/supabase/client";
import { CommonAvatar } from "@/components/profile/common-avatar";
import { NotificationBell } from "@/components/notification-bell";
import {
  resolveAvatarUrlByRole,
  resolveProfileDisplayName,
} from "@/lib/profile-avatar";
import { OrganizerAccountMenu } from "@/components/organizer/OrganizerAccountMenu";
import { useOrganizerNavPlan } from "@/lib/organizer-pro-store";
import { isOrganizerDashboardPath } from "@/lib/top-mode-active";
import { ArrowLeftRight, Plus } from "lucide-react";
import { LISTING_START_HREF, useListingEntry } from "@/hooks/use-listing-entry";
import { getOrganizerCatalogPlan } from "@/lib/organizer-plans";
import { ORGANIZER_MOBILE_HOME_HREF } from "@/lib/organizer/organizer-nav";
import { setModeCookie } from "@/lib/mode-preference";
import { shouldHidePcGlobalNav } from "@/lib/is-auth-route";
import { ModeSwitchUnreadDot } from "@/components/navigation/ModeSwitchUnreadDot";

function isMissingAvatarColumnsError(message: string): boolean {
  return /participant_avatar_url|organizer_avatar_url|active_profile_role|42703/i.test(
    message
  );
}

/** 利用者モード → 主催者モードの入口（スマホの「主催者モードへ」と同じ行き先） */
const ORGANIZER_ENTRY_HREF = ORGANIZER_MOBILE_HOME_HREF;

const AUTH_RETURN_KEYS = ["next", "returnTo", "redirect", "callbackUrl"] as const;

function buildAuthHref(tab: "login" | "signup", searchParams: URLSearchParams): string {
  const params = new URLSearchParams();
  for (const key of AUTH_RETURN_KEYS) {
    const value = searchParams.get(key);
    if (value) params.set(key, value);
  }
  if (tab === "signup") params.set("tab", "signup");
  const qs = params.toString();
  return qs ? `/auth?${qs}` : "/auth";
}

function PcAuthNavButtons() {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const onAuth = pathname === "/auth";
  const isSignupTab = onAuth && searchParams.get("tab") === "signup";
  const loginHref = buildAuthHref("login", searchParams);
  const signupHref = buildAuthHref("signup", searchParams);

  return (
    <>
      <Link
        href={loginHref}
        aria-current={onAuth && !isSignupTab ? "page" : undefined}
        className={`whitespace-nowrap rounded-[20px] border px-[14px] py-[6px] text-[13px] font-medium transition ${
          onAuth && !isSignupTab
            ? "border-[#1e3848] bg-[#ecf6ee] text-[#1e3848]"
            : "border-[#c8dcd0] bg-transparent text-[#1e3828] hover:bg-[#ecf6ee]"
        }`}
      >
        ログイン
      </Link>
      <Link
        href={signupHref}
        aria-current={isSignupTab ? "page" : undefined}
        className={`whitespace-nowrap rounded-[20px] px-[14px] py-[6px] text-[13px] font-medium transition ${
          isSignupTab
            ? "bg-[#1e3848] text-[#f4f0e8] ring-2 ring-[#1e3848]/25"
            : "bg-[#1e3848] text-[#f4f0e8] hover:opacity-90"
        }`}
      >
        新規登録
      </Link>
    </>
  );
}

export function PcTopNav() {
  const pathname = usePathname() ?? "";
  if (shouldHidePcGlobalNav(pathname)) return null;
  return <PcTopNavInner />;
}

function PcTopNavInner() {
  const pathname = usePathname() ?? "";
  const { user } = useSupabaseUser();
  const organizerPlan = useOrganizerNavPlan();
  const organizerArea = isOrganizerDashboardPath(pathname);
  const listingEntry = useListingEntry();
  const [participantAvatarUrl, setParticipantAvatarUrl] = useState<string | null>(null);
  const [organizerAvatarUrl, setOrganizerAvatarUrl] = useState<string | null>(null);
  const [profileDisplayName, setProfileDisplayName] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    const supabase = createClient();
    if (!supabase) return;
    let cancelled = false;

    const loadProfile = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, participant_avatar_url, organizer_avatar_url, active_profile_role")
        .eq("id", user.id)
        .maybeSingle();
      let resolved = data;
      if (error && isMissingAvatarColumnsError(error.message ?? "")) {
        const { data: legacy } = await supabase
          .from("profiles")
          .select("display_name, avatar_url")
          .eq("id", user.id)
          .maybeSingle();
        resolved = legacy
          ? {
              ...legacy,
              participant_avatar_url: legacy.avatar_url ?? null,
              organizer_avatar_url: null,
              active_profile_role: "participant",
            }
          : null;
      }
      if (cancelled || !resolved) return;
      setProfileDisplayName(resolved.display_name ?? null);
      setParticipantAvatarUrl(resolved.participant_avatar_url ?? resolved.avatar_url ?? null);
      setOrganizerAvatarUrl(resolved.organizer_avatar_url ?? null);
    };

    loadProfile();
    const handleProfileUpdated = () => {
      loadProfile();
    };
    window.addEventListener("mg:profile-avatar-updated", handleProfileUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("mg:profile-avatar-updated", handleProfileUpdated);
    };
  }, [user?.id]);

  const displayName = user
    ? resolveProfileDisplayName(
        {
          display_name:
            profileDisplayName ??
            ((user.user_metadata?.display_name as string) ??
              (user.user_metadata?.name as string) ??
              null),
          email: user.email ?? null,
        },
        "アカウント"
      )
    : null;

  const avatarUrl = resolveAvatarUrlByRole(
    {
      participant_avatar_url: participantAvatarUrl,
      organizer_avatar_url: organizerAvatarUrl,
    },
    // 主催者の画面では主催者のアイコン、それ以外では参加者のアイコン（表示モードの設定は使わない）
    organizerArea ? "organizer" : "participant"
  );

  return (
    <header
      data-mg-chrome="pc-top"
      className="fixed left-0 right-0 top-0 z-[100] hidden h-[var(--mg-pc-top-nav-h)] min-h-[var(--mg-pc-top-nav-h)] items-center gap-4 border-b border-[#e8ebe6] bg-[#ffffff] px-7 pt-[env(safe-area-inset-top,0px)] min-[900px]:left-20 min-[900px]:flex"
    >
      <Link
        href={organizerArea ? ORGANIZER_ENTRY_HREF : "/"}
        className="mr-3 flex shrink-0 items-center gap-2 whitespace-nowrap text-[18px] font-semibold tracking-[0.05em] text-[#0e1610]"
        style={{ fontFamily: "'Shippori Mincho', serif" }}
        aria-label="まちのはホームへ"
      >
        {/* スマホの上の部分と同じ葉のマーク */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/leaf-mark.png" alt="" width={30} height={30} className="h-[30px] w-[30px] shrink-0 object-contain" />
        まちのは
      </Link>

      {/* 真ん中：主催者モードではモード名とプラン。利用者モードの行き先は左のメニュー（スマホの下のメニューと同じ）にまとめた（2026-12-11） */}
      {organizerArea ? (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-[20px] bg-[#173f2c] px-[14px] py-[6px] text-[13px] font-semibold text-white">
            主催者モード
          </span>
          {organizerPlan ? (
            <Link
              href="/organizer/settings/plan"
              className={`org-plan-tab-badge org-plan-chip org-plan-tab-badge--${organizerPlan}`}
              aria-label={`今のプラン：${getOrganizerCatalogPlan(organizerPlan).name}（プランの画面へ）`}
            >
              {getOrganizerCatalogPlan(organizerPlan).name}
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Spacer */}
      <div className="flex-1" />

      {/* 右側: モードの切りかえ・通知・ユーザー（参加パスは左のメニュー） */}
      <div className="flex items-center gap-2">
        {/* まだ主催者でない人（ログイン前を含む）には「＋ 掲載する」 */}
        {!organizerArea && (listingEntry === "guest" || listingEntry === "member") ? (
          <Link
            href={LISTING_START_HREF}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[20px] bg-[#1f5e3a] px-3.5 text-[13px] font-bold text-white transition hover:bg-[#184a2e]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            掲載する
          </Link>
        ) : (
        <Link
          href={organizerArea ? "/" : ORGANIZER_ENTRY_HREF}
          prefetch
          onClick={() => setModeCookie(organizerArea ? "EVENT" : "ORGANIZER")}
          className="relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[20px] border border-[#c9a54e]/60 bg-[#fbf6e8] px-3.5 text-[13px] font-semibold text-[#173f2c] transition hover:bg-[#f6ebc8]"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {organizerArea ? "利用者モードへ" : "主催者モードへ"}
          <Suspense fallback={null}>
            <ModeSwitchUnreadDot />
          </Suspense>
        </Link>
        )}
        <Suspense fallback={null}>
          <NotificationBell showLabel />
        </Suspense>
        {user ? (
          <>
            {/* 開発者の管理者だけに出る「管理者画面」ボタン（スマホの上の盾ボタンと同じ判定） */}
            <OrganizerAccountMenu compact />
          <span className="whitespace-nowrap text-[13px] text-[#3a5848]">
            {displayName}
          </span>
          <Link
            href="/profile"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#1e3848] bg-[#eef4f6]"
            aria-label="マイページへ"
          >
            <CommonAvatar
              avatarUrl={avatarUrl}
              displayName={displayName ?? "アカウント"}
              size="sm"
              className="h-7 w-7 border border-[#1e3848]/20 bg-[#eef4f6]"
              initialsClassName="text-[#1e3848]"
            />
          </Link>
          </>
        ) : (
          <Suspense
            fallback={
              <>
                <span className="inline-flex h-[34px] w-[72px] rounded-[20px] border border-[#c8dcd0]" aria-hidden />
                <span className="inline-flex h-[34px] w-[88px] rounded-[20px] bg-[#1e3848]/80" aria-hidden />
              </>
            }
          >
            <PcAuthNavButtons />
          </Suspense>
        )}
      </div>
    </header>
  );
}
