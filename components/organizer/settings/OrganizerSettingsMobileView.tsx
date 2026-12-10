"use client";

import { getOrganizerAccess } from "@/lib/organizer/team";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crown,
  ExternalLink,
  HelpCircle,
  Landmark,
  LayoutGrid,
  Layers,
  MapPin,
  Pencil,
  Plus,
  UserRound,
  UsersRound,
  CreditCard,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { ProfileBannerAvatar } from "@/components/profile/profile-banner-avatar";
import { OrganizerLogoutButton } from "@/components/organizer/OrganizerLogoutButton";
import { cn } from "@/lib/utils";
import { useOrganizerTeams } from "@/components/organizer/team/OrganizerTeamSwitcher";
import { useOrganizerRole } from "@/hooks/use-organizer-role";
import { useTapInApp } from "@/components/organizer/tap-to-pay/useTapInApp";
import type { DashboardResponse } from "@/app/api/organizer/dashboard/route";
import { OrgEyebrow, ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";

/** 利用者のマイページと同じ帯の絵（モードを切り替えても同じ形に見えるようにする） */
const MYPAGE_BG = "/profile/mypage-bg.png";
const ORG_GREEN = "#173f2c";

export type OrganizerSettingsMobileViewProps = {
  planLabel: string;
  slots: string;
  receiving: string | null;
  displayEmail: string;
  displayName: string;
  organizationName: string;
  contactVal: string;
  orgLoading: boolean;
  billingLoading: boolean;
};

type Stats = { listed: number; applications: number; games: number };

/** 主催者の id とアイコン（主催者プロフィールの画像。なければ前の「主催者モードのアイコン」） */
function useOrganizerIdentity(userId: string | undefined) {
  const [organizerId, setOrganizerId] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const access = await getOrganizerAccess(supabase, userId);
        const org = access ? { id: access.organizerId } : null;
        if (cancelled || !org) return;
        setOrganizerId(org.id as string);
        const [{ data: op }, { data: profile }] = await Promise.all([
          supabase.from("organizer_profiles").select("avatar_url").eq("organizer_id", org.id).maybeSingle(),
          supabase.from("profiles").select("organizer_avatar_url").eq("id", userId).maybeSingle(),
        ]);
        if (cancelled) return;
        setAvatarUrl(
          ((op?.avatar_url as string | null) || (profile?.organizer_avatar_url as string | null)) ?? null
        );
      } catch {
        /* アイコンが取れなくても頭文字で出す */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return { organizerId, avatarUrl };
}

/** 主催者としての実績（これまでの合計）。ホームの「今日・今やること」の数字とは分ける */
function useOrganizerStats(): Stats | null {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const [dashRes, gamesRes] = await Promise.all([
          fetch("/api/organizer/dashboard", { cache: "no-store", signal: controller.signal }),
          fetch("/api/organizer/games", { cache: "no-store", signal: controller.signal }),
        ]);
        const dash = dashRes.ok ? ((await dashRes.json()) as DashboardResponse) : null;
        const games = gamesRes.ok ? ((await gamesRes.json()) as { games?: unknown[] }) : null;
        // 今を表す数：掲載中（公開中）・新しい申込・作ったゲーム（前の「開いたイベント」は下書きを数えず、0のままに見えた）
        setStats({
          listed: dash?.kpis.hosting ?? 0,
          applications: dash?.kpis.pendingApplications ?? 0,
          games: games?.games?.length ?? 0,
        });
      } catch {
        /* 取れないときは「–」のまま */
      }
    })();
    return () => controller.abort();
  }, []);
  return stats;
}

function MenuGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 px-1">
        <OrgEyebrow>{label}</OrgEyebrow>
      </div>
      <div className="overflow-hidden rounded-[16px] border border-[#e6e2d6] bg-white shadow-[0_1px_4px_rgba(23,63,44,0.05)]">{children}</div>
    </section>
  );
}

function SettingRow({
  href,
  icon,
  title,
  sub,
  badge,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  sub?: string;
  badge?: { label: string; tone: "ok" | "warn" };
}) {
  return (
    <Link
      href={href}
      className="flex min-h-[60px] items-center gap-3 border-b border-[#f0ede4] px-4 py-2.5 last:border-b-0 active:bg-[#f7f5ee]"
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4ef]"
        style={{ color: ORG_GREEN }}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-[14px] font-semibold text-[#1f2a24]">{title}</span>
          {badge ? (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                badge.tone === "ok" ? "bg-[#e3f2e7] text-[#1f7a4a]" : "bg-[#fde9ef] text-[#b84060]"
              )}
            >
              {badge.label}
            </span>
          ) : null}
        </span>
        {sub ? <span className="mt-0.5 block truncate text-[12px] text-[#6b776f]">{sub}</span> : null}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#c5c2ba]" aria-hidden />
    </Link>
  );
}

type MypageData = {
  bio: string | null;
  area: string | null;
  followers: number;
  posts: { id: string; imageUrl: string; isVideo: boolean; photoCount: number; likeCount: number }[];
};

function useOrganizerMypageData(): MypageData | null | "error" {
  const [data, setData] = useState<MypageData | null | "error">(null);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/organizer/mypage", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error("bad");
        setData((await res.json()) as MypageData);
      } catch {
        if (!controller.signal.aborted) setData("error");
      }
    })();
    return () => controller.abort();
  }, []);
  return data;
}

function HeadStat({ value, label, href }: { value: string; label: string; href?: string }) {
  const body = (
    <>
      <span className="text-[16px] font-semibold leading-tight tabular-nums text-[#18181a]">{value}</span>
      <span className="mt-px text-[12px] leading-tight text-[#6b6a66]">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} className="flex flex-col items-start rounded-md active:opacity-60">
      {body}
    </Link>
  ) : (
    <div className="flex flex-col items-start">{body}</div>
  );
}

/**
 * 主催者マイページ。利用者のマイページと同じインスタの形：
 * 左に団体のアイコン・右に数字（投稿・フォロワー・掲載中）、名前と自己紹介、ボタン、その下に団体として出した投稿の一覧。
 * プラン・チーム・売上の受け取りなどの設定は、右上の歯車（/organizer/settings/menu）にまとめた。
 */
export function OrganizerSettingsMobileView({
  receiving,
  displayName,
  organizationName,
  orgLoading,
  billingLoading,
}: OrganizerSettingsMobileViewProps) {
  const { user } = useSupabaseUser();
  const { organizerId, avatarUrl } = useOrganizerIdentity(user?.id);
  const stats = useOrganizerStats();
  const mypage = useOrganizerMypageData();
  const role = useOrganizerRole();
  const canEditProfile = role === "owner";
  const canPost = role === "owner" || role === "admin" || role === "editor";

  const orgName = organizationName || (orgLoading ? "" : "団体名が未設定です");
  const data = mypage && mypage !== "error" ? mypage : null;
  const num = (n: number | undefined) => (n == null ? "–" : String(n));

  return (
    <div className="mx-auto mt-1 flex w-full max-w-xl flex-col gap-3 pb-4 min-[900px]:mt-4 min-[900px]:max-w-[760px] min-[900px]:pb-10">
      <section className="relative -mx-4 overflow-hidden min-[900px]:mx-0 min-[900px]:rounded-[18px]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[112px]" aria-hidden>
          <Image src={MYPAGE_BG} alt="" fill priority className="object-cover object-[72%_center] opacity-60" sizes="(max-width: 899px) 100vw, 760px" />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, #fff 0%, rgba(255,255,255,.9) 38%, rgba(255,255,255,.4) 70%, rgba(255,255,255,.15) 100%), linear-gradient(180deg, transparent 40%, #fff 100%)",
            }}
          />
        </div>

        <div className="relative px-4 pb-2 pt-3 min-[900px]:px-2 min-[900px]:pt-4">
          <div className="flex items-center gap-4 min-[900px]:gap-8">
            {(() => {
              const circle = (
                <span className="relative block h-[82px] w-[82px] overflow-hidden rounded-full border-[3px] border-white shadow-[0_2px_12px_rgba(22,56,40,.12)] ring-[1.5px] ring-[#bcd9c5] min-[900px]:h-[96px] min-[900px]:w-[96px]">
                  <ProfileBannerAvatar avatarUrl={avatarUrl} displayName={organizationName || displayName} />
                </span>
              );
              return canEditProfile ? (
                <Link href="/organizer/settings/profile" className="relative shrink-0" aria-label="団体のアイコンを編集">
                  {circle}
                  <span className="absolute bottom-0 right-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white bg-[#163828] text-white">
                    <Plus className="h-3 w-3" strokeWidth={3} aria-hidden />
                  </span>
                </Link>
              ) : (
                <span className="relative shrink-0">{circle}</span>
              );
            })()}

            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                {orgLoading ? (
                  <div className="h-5 w-32 animate-pulse rounded bg-[#e8ede4]" />
                ) : (
                  <h1 className="min-w-0 truncate text-[16px] font-semibold leading-tight tracking-[0.01em] text-[#18181a]" style={{ fontFamily: ORG_SERIF }}>
                    {orgName}
                  </h1>
                )}
                <span className="shrink-0 rounded-full bg-[#f6ebc8] px-1.5 py-px text-[9.5px] font-bold tracking-wider text-[#8a6d1f]">主催者</span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1">
                <HeadStat value={num(data?.posts.length)} label="投稿" />
                <HeadStat value={num(data?.followers)} label="フォロワー" />
                <HeadStat value={num(stats?.listed)} label="掲載中" href="/organizer/listings" />
              </div>
            </div>
          </div>

          {data?.bio || data?.area ? (
            <div className="mt-2.5 space-y-0.5">
              {data.bio ? <p className="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed text-[#2c2b28]">{data.bio}</p> : null}
              {data.area ? (
                <p className="flex items-center gap-1 text-[12px] text-[#8c8a84]">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="truncate">{data.area}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 flex items-stretch gap-1.5">
            {canEditProfile ? (
              <Link
                href="/organizer/settings/profile"
                className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#eef4f0] text-[12.5px] font-semibold text-[#163828] active:bg-[#e2ece5]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                プロフィール編集
              </Link>
            ) : null}
            {organizerId ? (
              <Link
                href={`/organizers/${organizerId}`}
                className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#eef4f0] text-[12.5px] font-semibold text-[#163828] active:bg-[#e2ece5]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                公開ページ
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* やり残し：売上の受け取りが未設定のときだけ、プランの上に出す */}
      {receiving === "未設定" && !billingLoading ? (
        <Link
          href="/organizer/settings/payouts"
          className="flex items-center gap-3 rounded-[16px] border border-[#e6d29b] bg-[#fbf3e1] px-4 py-3 active:bg-[#f6ebc8]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#173f2c] text-[#f6ebc8]" aria-hidden>
            <Landmark className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-bold text-[#173f2c]">売上の受け取りを設定しましょう</span>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-[#7a5d18]">カードやスマホ払いの売上を受け取るには、口座の登録が必要です</span>
          </span>
          <span className="shrink-0 text-[12px] font-bold text-[#173f2c]">設定する ›</span>
        </Link>
      ) : null}

      {/* 団体として出した投稿（インスタの写真の一覧） */}
      <section id="organizer-posts" className="-mx-4 min-[900px]:mx-0">
        <div className="flex items-center justify-center gap-1.5 border-y border-[#eceae3] py-2 text-[12px] font-semibold tracking-wider text-[#163828]">
          <LayoutGrid className="h-4 w-4" aria-hidden />
          投稿
        </div>
        {mypage === null ? (
          <div className="grid grid-cols-3 gap-px">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-square animate-pulse bg-[#eef1ee]" />
            ))}
          </div>
        ) : data && data.posts.length > 0 ? (
          <div className="grid grid-cols-3 gap-px">
            {canPost ? (
              <Link
                href="/organizer/posts/new"
                aria-label="新しく投稿する"
                className="flex aspect-square flex-col items-center justify-center gap-1.5 bg-[#f3f9f5] text-[#2f6b4a] active:bg-[#e6f1ea]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-[#9cc4ac]">
                  <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden />
                </span>
                <span className="text-[11.5px] font-semibold">投稿する</span>
              </Link>
            ) : null}
            {data.posts.map((p) => (
              <Link key={p.id} href={`/posts/${p.id}`} className="relative block aspect-square overflow-hidden bg-[#eef1ee] active:opacity-80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                {p.isVideo ? (
                  <span className="absolute right-1.5 top-1.5 text-white drop-shadow" aria-label="動画">
                    <Clapperboard className="h-4 w-4" />
                  </span>
                ) : p.photoCount > 1 ? (
                  <span className="absolute right-1.5 top-1.5 text-white drop-shadow" aria-label="複数枚">
                    <Layers className="h-4 w-4" />
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#173f2c] text-[#173f2c]">
              <Camera className="h-6 w-6" strokeWidth={1.6} aria-hidden />
            </span>
            <p className="text-[15px] font-bold text-[#173f2c]">{data ? "まだ投稿がありません" : "投稿を読みこめませんでした"}</p>
            <p className="text-[12.5px] leading-relaxed text-[#6b776f]">
              {data ? "団体として、まちの様子を写真や動画でシェアしましょう。" : "少し待って、もう一度開いてください。"}
            </p>
            {data && canPost ? (
              <Link href="/organizer/posts/new" className="mt-1 rounded-full bg-[#173f2c] px-5 py-2 text-[13px] font-bold text-[#f6ebc8] active:opacity-85">
                最初の投稿をする
              </Link>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

/** 主催者の設定・サポート（マイページの歯車から開く）。プラン・チーム・売上の受け取り・アカウント・ヘルプ */
export function OrganizerSettingsMenuView({
  planLabel,
  slots,
  receiving,
  billingLoading,
}: Pick<OrganizerSettingsMobileViewProps, "planLabel" | "slots" | "receiving" | "billingLoading">) {
  const tapInApp = useTapInApp();
  const receivingOk = receiving === "設定済み";
  const teams = useOrganizerTeams();
  const currentTeam = teams && teams.teams.length > 1 ? teams.teams.find((t) => t.organizerId === teams.current) : undefined;
  const teamLine = currentTeam ? `使用中：${currentTeam.name}（ここで切りかえ）` : null;

  return (
    <div className="mx-auto mt-3 flex w-full max-w-xl flex-col gap-3.5 pb-28 min-[900px]:max-w-[720px] min-[900px]:pb-10">
      <div className="flex items-center gap-1 px-0.5">
        <Link href="/organizer/settings" aria-label="マイページへ戻る" className="flex h-9 w-9 items-center justify-center rounded-full text-[#173f2c] active:bg-[#eef4ef]">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Link>
        <h1 className="text-[18px] font-bold text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
          設定・サポート
        </h1>
      </div>

      {/* 現在のプラン（プランの入口はここだけ） */}
      <Link
        href="/organizer/settings/plan"
        className="relative flex items-center gap-3 overflow-hidden rounded-[16px] border border-[#e6e2d6] bg-white px-4 py-3.5 shadow-[0_1px_4px_rgba(23,63,44,0.05)]"
      >
        <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#c9a54e] via-[#e6d29b] to-[#c9a54e]" aria-hidden />
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#e6d29b]"
          aria-hidden
        >
          <Crown className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold text-[#a3812f]">いまのプラン</span>
          {billingLoading ? (
            <span className="mt-1 block h-6 w-28 animate-pulse rounded bg-[#f3ecd8]" />
          ) : (
            <>
              <span
                className="block truncate text-[19px] font-bold leading-tight tracking-[0.03em] text-[#173f2c]"
                style={{ fontFamily: ORG_SERIF }}
              >
                {planLabel}
              </span>
              <span className="mt-0.5 block truncate text-[12px] text-[#6b776f]">
                {slots === "無制限" ? "掲載は無制限" : slots === "—" ? "" : `今月の掲載 ${slots}件`}
              </span>
            </>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center text-[12px] font-bold text-[#173f2c]">
          プランを見る
          <ChevronRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>

      {/* 使う目的ごとに分けて並べる（運営・お金・アカウント・サポート） */}
      <MenuGroup label="運営">
        <SettingRow
          href="/organizer/team"
          icon={<UsersRound className="h-[18px] w-[18px]" />}
          title="チーム・メンバー"
          sub={teamLine ?? "メンバーを招待して、一緒に運営する"}
        />
      </MenuGroup>

      <MenuGroup label="お金">
        <SettingRow
          href="/organizer/settings/payouts"
          icon={<Landmark className="h-[18px] w-[18px]" />}
          title="売上の受け取り"
          sub="カード売上を口座で受け取る"
          badge={
            billingLoading
              ? undefined
              : receivingOk
                ? { label: "設定済み", tone: "ok" }
                : { label: receiving ?? "未設定", tone: "warn" }
          }
        />
        {/* iPhone のタッチ決済は、部品の入ったアプリでだけ出す（Apple の決まり：正式に始まるまで宣伝しない） */}
        {tapInApp ? (
          <SettingRow
            href="/organizer/settings/tap-to-pay"
            icon={<CreditCard className="h-[18px] w-[18px]" />}
            title="iPhone のタッチ決済"
            sub="有効にする・かざし方を見る"
          />
        ) : null}
      </MenuGroup>

      <MenuGroup label="アカウント・サポート">
        <SettingRow
          href="/organizer/settings/account"
          icon={<UserRound className="h-[18px] w-[18px]" />}
          title="アカウント・削除"
          sub="ログインの情報・アカウントの削除"
        />
        <SettingRow href="/contact" icon={<HelpCircle className="h-[18px] w-[18px]" />} title="ヘルプ・お問い合わせ" sub="困ったときはこちら" />
      </MenuGroup>

      <div className="flex justify-center pt-1">
        <OrganizerLogoutButton variant="quiet" />
      </div>
    </div>
  );
}
