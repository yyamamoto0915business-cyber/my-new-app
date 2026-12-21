import { isEventEndedBy } from "@/lib/event-dates";
import { notFound } from "next/navigation";
import { smartAppBanner } from "@/lib/smart-app-banner";
import Link from "next/link";
import Image from "next/image";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getOrganizerById, getOrganizerOwnerProfileId } from "@/lib/db/organizers";
import { fetchPublishedEventsByOrganizer } from "@/lib/db/events";
import type { Event } from "@/lib/db/types";
import { EventThumbnail } from "@/components/event-thumbnail";
import { OrganizerAboutTeaser } from "@/components/organizers/OrganizerAboutTeaser";
import { OrganizerRemoteImage } from "@/components/organizers/OrganizerRemoteImage";
import { formatEventDate } from "@/lib/format-date";
import { getJstTodayYmd } from "@/lib/jst-date";
import { CATEGORY_LABELS } from "@/lib/categories";
import { getPrimaryCategory } from "@/lib/inferCategory";
import { OrganizerFollowButton } from "./OrganizerFollowButton";
import { OrganizerProfileTabs } from "./OrganizerProfileTabs";
import { Camera, Clapperboard, Layers } from "lucide-react";
import { listOrganizerCommunityPosts } from "@/lib/db/community-posts";
import { countAcceptedFollowers } from "@/lib/db/user-follows";
import { createAdminClient } from "@/lib/supabase/admin";

/** フォロワーの数（数だけなのでログインしていない人にも出す。誰がフォローしているかは出さない） */
async function countPublicFollowers(profileId: string): Promise<number> {
  const admin = createAdminClient();
  if (!admin) return countAcceptedFollowers(profileId);
  const { count, error } = await admin
    .from("user_follows")
    .select("*", { count: "exact", head: true })
    .eq("followee_id", profileId)
    .eq("status", "accepted");
  if (error) return countAcceptedFollowers(profileId);
  return count ?? 0;
}
import { ModerationMenu } from "@/components/moderation/ModerationMenu";
import { getCachedAuthUser } from "@/lib/supabase/get-cached-auth-user";
import { buildOrganizerProfileDisplay } from "@/lib/organizer/organizer-display";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return smartAppBanner(`/organizers/${id}`);
}

async function fetchParticipantCounts(
  supabase: SupabaseClient,
  eventIds: string[]
): Promise<Record<string, number>> {
  if (eventIds.length === 0) return {};

  const { data } = await supabase
    .from("event_participants")
    .select("event_id")
    .in("event_id", eventIds);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const eventId = row.event_id as string;
    counts[eventId] = (counts[eventId] ?? 0) + 1;
  }
  return counts;
}

export default async function OrganizerPublicPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();

  if (!supabase) notFound();

  const [organizer, events, viewer, ownerProfileId] = await Promise.all([
    getOrganizerById(supabase, id),
    fetchPublishedEventsByOrganizer(supabase, id, 50),
    getCachedAuthUser(),
    getOrganizerOwnerProfileId(id),
  ]);
  const viewerId = viewer?.id ?? null;

  if (!organizer) notFound();

  const [participantCounts, postRows, followers] = await Promise.all([
    fetchParticipantCounts(
      supabase,
      events.map((event) => event.id)
    ),
    listOrganizerCommunityPosts(id, { limit: 90 }),
    ownerProfileId ? countPublicFollowers(ownerProfileId) : Promise.resolve(0),
  ]);
  const posts = postRows.map((r) => {
    const isVideo = r.media_type === "video";
    return {
      id: r.id,
      imageUrl: (isVideo ? r.poster_url ?? r.media_url : r.media_url) ?? "",
      isVideo,
      photoCount: isVideo ? 0 : 1 + (r.gallery_images ?? []).filter((u) => u && u !== r.media_url).length,
    };
  });

  const today = getJstTodayYmd();
  const upcomingEvents = events
    .filter((e) => !isEventEndedBy(e, today))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "").localeCompare(b.startTime || ""));
  const pastEvents = events
    .filter((e) => isEventEndedBy(e, today))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startTime || "").localeCompare(a.startTime || ""));

  const allDisplayEvents = [
    ...upcomingEvents.map((event) => ({ event, isPast: false as const })),
    ...pastEvents.map((event) => ({ event, isPast: true as const })),
  ];
  const initial = organizer.organizationName.slice(0, 1);
  const profileDisplay = buildOrganizerProfileDisplay(organizer, events, organizer.createdAt);

  const serif = "var(--font-serif-display), 'Shippori Mincho', 'Noto Serif JP', serif";
  const stat = (value: number, label: string) => (
    <div className="flex flex-col items-start">
      <span className="text-[16px] font-semibold leading-tight tabular-nums text-[#18181a]">{value}</span>
      <span className="mt-px text-[12px] leading-tight text-[#6b6a66]">{label}</span>
    </div>
  );

  const postsGrid =
    posts.length > 0 ? (
      <div className="grid grid-cols-3 gap-px min-[900px]:gap-1">
        {posts.map((p) => (
          <Link key={p.id} href={`/posts/${p.id}`} className="relative block aspect-square overflow-hidden bg-[#eef1ee] active:opacity-80 min-[900px]:rounded-[4px]">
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
        <p className="text-[15px] font-bold text-[#173f2c]">まだ投稿がありません</p>
      </div>
    );

  const listings =
    allDisplayEvents.length === 0 ? (
      <div className="px-6 py-12 text-center text-[13px] text-[#6b776f]">掲載中のイベントはまだありません</div>
    ) : (
      <div className="flex flex-col gap-3 px-4 py-4 min-[900px]:px-1">
        {allDisplayEvents.map(({ event, isPast }) => (
          <EventCard key={event.id} event={event} isPast={isPast} participantCount={participantCounts[event.id]} />
        ))}
      </div>
    );

  return (
    <div className="min-h-screen-dvh bg-white pb-24 min-[900px]:pb-12">
      {/* 主催者マイページと同じインスタの形（2026-12-11）。PC も同じ部品を真ん中の列に */}
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-1 min-[900px]:max-w-[760px] min-[900px]:px-6 min-[900px]:pt-5">
        <section className="relative -mx-4 overflow-hidden min-[900px]:mx-0 min-[900px]:rounded-[18px]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[112px]" aria-hidden>
            <Image src="/profile/mypage-bg.png" alt="" fill priority className="object-cover object-[72%_center] opacity-60" sizes="(max-width: 899px) 100vw, 760px" />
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
              <span className="relative flex h-[82px] w-[82px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#eef5f0] text-[28px] font-bold text-[#1f6a42] shadow-[0_2px_12px_rgba(22,56,40,.12)] ring-[1.5px] ring-[#bcd9c5] min-[900px]:h-[96px] min-[900px]:w-[96px]">
                {organizer.avatarUrl?.trim() ? (
                  <OrganizerRemoteImage src={organizer.avatarUrl} fill className="object-cover" sizes="96px" fallback={<span>{initial}</span>} />
                ) : (
                  <span>{initial}</span>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h1 className="min-w-0 truncate text-[16px] font-semibold leading-tight tracking-[0.01em] text-[#18181a] min-[900px]:text-[18px]" style={{ fontFamily: serif }}>
                    {organizer.organizationName}
                  </h1>
                  <span className="shrink-0 rounded-full bg-[#f6ebc8] px-1.5 py-px text-[9.5px] font-bold tracking-wider text-[#8a6d1f]">主催者</span>
                  {ownerProfileId ? (
                    <ModerationMenu
                      targetType="user"
                      targetId={ownerProfileId}
                      authorId={ownerProfileId}
                      authorName={organizer.organizationName}
                      viewerId={viewerId}
                      className="ml-auto shrink-0 text-[#6a7a68]"
                      iconClassName="h-5 w-5"
                    />
                  ) : null}
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1">
                  {stat(posts.length, "投稿")}
                  {stat(followers, "フォロワー")}
                  {stat(upcomingEvents.length, "掲載中")}
                </div>
              </div>
            </div>

            {profileDisplay.heroBio || profileDisplay.activityArea ? (
              <div className="mt-2.5 space-y-0.5">
                {profileDisplay.heroBio ? (
                  <p className="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed text-[#2c2b28]">{profileDisplay.heroBio}</p>
                ) : null}
                {profileDisplay.activityArea ? (
                  <p className="flex items-center gap-1 text-[12px] text-[#8c8a84]">
                    <LocationIcon size={12} color="#8c8a84" />
                    <span className="truncate">{profileDisplay.activityArea}</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <OrganizerFollowButton fullWidth mobileStyle targetUserId={ownerProfileId} viewerId={viewerId} />
              <Link
                href="/messages"
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#c9d8cd] bg-white text-[13px] font-bold text-[#173f2c]"
              >
                相談する
              </Link>
            </div>
          </div>
        </section>

        {profileDisplay.aboutBio ? (
          <div className="rounded-[14px] border border-[#eceae3] bg-white px-3 py-2.5">
            <OrganizerAboutTeaser bio={profileDisplay.aboutBio} />
          </div>
        ) : null}

        <OrganizerProfileTabs posts={postsGrid} listings={listings} initial={posts.length === 0 && allDisplayEvents.length > 0 ? "listings" : "posts"} />
      </div>
    </div>
  );
}

/* ─── Reusable sub-components ─── */


function formatEventScheduleLine(event: Event): string {
  const datePart = formatEventDate(event.date);
  if (!event.startTime) return datePart;
  const timePart = event.endTime
    ? `${event.startTime}-${event.endTime}`
    : event.startTime;
  return `${datePart} ${timePart}`;
}

function EventCard({
  event,
  isPast,
  participantCount,
}: {
  event: Event;
  isPast?: boolean;
  participantCount?: number;
}) {
  const category = getPrimaryCategory(event);
  const categoryLabel = category ? CATEGORY_LABELS[category] : null;

  return (
    <Link href={`/events/${event.id}`} className="group flex items-center gap-2.5 lg:gap-3">
      <div
        className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[8px] lg:h-[100px] lg:w-[130px] lg:rounded-[10px]"
        style={{ background: "#e8f5e4" }}
      >
        <EventThumbnail imageUrl={event.imageUrl} alt={event.title} rounded="none" fill />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap gap-1.5">
          {categoryLabel ? (
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{ background: "#eef5ef", color: "#3a8040" }}
            >
              {categoryLabel}
            </span>
          ) : null}
          {isPast ? (
            <span
              className="rounded-full px-2 py-0.5 text-[11px]"
              style={{ background: "#f0f0f0", border: "1px solid #ddd", color: "#888" }}
            >
              終了
            </span>
          ) : null}
        </div>
        <h3
          className="mb-0.5 line-clamp-1 text-[13px] font-semibold transition-opacity group-hover:opacity-80 lg:mb-1 lg:line-clamp-2 lg:text-[15px]"
          style={{ color: "#1a2818" }}
        >
          {event.title}
        </h3>
        <div className="flex flex-col gap-px lg:gap-0.5">
          <div className="flex items-center gap-1 text-[11px] lg:gap-1.5 lg:text-[12.5px]" style={{ color: "#607060" }}>
            <CalendarIcon size={12} color="#607060" />
            {formatEventScheduleLine(event)}
          </div>
          <div className="flex items-center gap-1 text-[11px] lg:gap-1.5 lg:text-[12.5px]" style={{ color: "#607060" }}>
            <LocationIcon size={12} color="#607060" />
            <span className="truncate">{event.location}</span>
          </div>
          {participantCount != null && participantCount > 0 ? (
            <div className="flex items-center gap-1 text-[11px] lg:gap-1.5 lg:text-[12.5px]" style={{ color: "#607060" }}>
              <UsersIcon size={12} color="#607060" />
              参加者 {participantCount}人
            </div>
          ) : null}
        </div>
      </div>
      <svg
        className="mt-1 shrink-0 self-start lg:hidden"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#98a898"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </Link>
  );
}

/* ─── Icon components ─── */

function LocationIcon({ size = 13, color = "#3a8040" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="11" r="3" />
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
    </svg>
  );
}

function CalendarIcon({ size = 13, color = "#3a8040", strokeWidth = 1.8 }: { size?: number; color?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function UsersIcon({ size = 13, color = "#3a8040" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 00-3-3.87" />
      <path d="M16 3.13a4 4 0 010 7.75" />
    </svg>
  );
}

