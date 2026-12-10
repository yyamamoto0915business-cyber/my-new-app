"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { useSearchParams } from "next/navigation";
import { SupabaseSetupGuide } from "@/components/supabase-setup-guide";
import { ProfilePageSkeleton } from "@/components/profile/ProfilePageSkeleton";
import { MypageProfileHeader } from "@/components/profile/MypageProfileHeader";
import { handleFromEmail } from "@/lib/posts/my-album-view";
import { MypageMobileOrganize } from "@/components/profile/mypage-mobile-organize";
import { MyPostsHubClient } from "@/components/profile/posts/MyPostsHubClient";
import { MypageNextEvent } from "@/components/profile/mypage-next-event";
import {
  prefetchMypageSummary,
  type MypageSummaryResponse,
} from "@/lib/prefetch-mypage-summary";


function fallbackDisplayName(user: {
  user_metadata?: Record<string, unknown>;
  email?: string | null;
}): string {
  return (
    (user.user_metadata?.display_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split("@")[0] ??
    "ゲスト"
  );
}

function emptySummary(displayName: string): MypageSummaryResponse {
  return {
    profile: {
      displayName,
      avatarUrl: null,
      bio: null,
      region: null,
      isOrganizerRegistered: false,
    },
    stats: { participated: 0, posts: 0, volunteer: 0, favorites: 0, followers: 0, following: 0 },
    counts: {
      planned: 0,
      interested: 0,
      passes: 0,
      volunteerApplications: 0,
    },
    nextEvent: null,
    nextVolunteer: null,
    posts: [],
    activity: [],
  };
}


function ProfileContent() {
  const { user, loading: authLoading } = useSupabaseUser();
  const searchParams = useSearchParams();
  // アルバムの招待リンク（?join=）などから来た人は、ログインのあとも同じ所へ戻す
  const loginNext = searchParams.toString() ? `/profile?${searchParams.toString()}` : "/profile";
  const [summary, setSummary] = useState<MypageSummaryResponse | null>(null);
  const [noSupabase] = useState(() => createClient() === null);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    prefetchMypageSummary()
      .then((data) => {
        if (cancelled) return;
        setSummary(data);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.id]);


  if (authLoading) return <ProfilePageSkeleton />;

  const displayName =
    summary?.profile.displayName ||
    (user ? fallbackDisplayName(user) : "ゲスト");
  const data = summary ?? emptySummary(displayName);

  return (
    <div className="mg-profile-mobile-page mg-mypage-mobile-white max-[899px]:overflow-x-hidden min-[900px]:flex min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:flex-col min-[900px]:bg-white">
      {noSupabase && (
        <div className="px-4 pt-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
            <p className="font-medium">プロフィールの保存には Supabase の設定が必要です。</p>
            <div className="mt-3">
              <SupabaseSetupGuide backHref="/" backLabel="← トップへ" />
            </div>
          </div>
        </div>
      )}

      {!user && !noSupabase && (
        <div className="flex min-h-screen-dvh items-center justify-center px-4">
          <div
            className="w-full max-w-sm rounded-2xl border border-[#DEDAD2] bg-white px-6 py-8 text-center"
            style={{ boxShadow: "0 4px 16px rgba(0,0,0,.08)" }}
          >
            <p className="text-[#52504c]">ログインするとプロフィールや参加予定を確認できます。</p>
            <Link
              href={`/auth?next=${encodeURIComponent(loginNext)}`}
              className="mt-4 inline-block rounded-xl bg-[#2F8F57] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 transition-opacity"
            >
              ログインはこちら
            </Link>
          </div>
        </div>
      )}

      {user && (
        <>
          {/* スマホ・PC 共通：同じ形（PC は中央にまとめる。主催者のマイページと同じ考え方） */}
          <div className="mx-auto flex w-full max-w-screen-sm flex-col gap-2.5 px-4 pt-1.5 pb-4 min-[900px]:max-w-[760px] min-[900px]:gap-3 min-[900px]:px-6 min-[900px]:pt-5 min-[900px]:pb-10">
            <MypageProfileHeader
              displayName={displayName}
              avatarUrl={data.profile.avatarUrl}
              bio={data.profile.bio}
              region={data.profile.region}
              handle={handleFromEmail(user.email)}
              userId={user.id}
              counts={{
                posts: data.stats.posts,
                followers: data.stats.followers,
                following: data.stats.following,
              }}
            />

            {/* 次に行くイベント（参加者がマイページでいちばん知りたいこと） */}
            <MypageNextEvent event={data.nextEvent} />

            {/* 主催者として登録済みの人は、掲載は主催者モードで行う（マイページは利用者のことだけ）。まだの人には登録への案内として出す */}
            {/* 読みこみが終わるまで出さない（前は読みこみ中に「主催者ではない」と見なして一瞬出し、主催者の人にもちらついて見えた） */}
            {summary && !summary.profile.isOrganizerRegistered ? (
              <MypageMobileOrganize isOrganizerRegistered={false} />
            ) : null}

            {/* 自分の投稿（前のマイアルバムの画面をそのままここに入れた。インスタのプロフィールと同じ形） */}
            <div id="mypage-posts" className="mt-1.5 border-t border-[#eceee9] pt-[2px] max-[899px]:-mx-4 scroll-mt-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px)+8px)] min-[900px]:scroll-mt-[calc(var(--mg-pc-top-nav-h,52px)+12px)]">
              <Suspense fallback={null}>
                <MyPostsHubClient embedded />
              </Suspense>
            </div>
          </div>

        </>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
