import { getEventForPublicPage } from "@/lib/get-event-for-page";
import { OrganizerOtherEventsSection } from "@/components/events/OrganizerOtherEventsSection";
import { getEventStatus } from "@/lib/events";
import { notFound } from "next/navigation";
import { smartAppBanner } from "@/lib/smart-app-banner";
import { EventDetailTabs } from "./event-detail-tabs";
import { EventPrimaryActions } from "./event-detail-cta-block";
import { CompactEventListSection } from "@/components/events/CompactEventListSection";
import { EventDetailSupportBanner } from "@/components/events/detail/EventDetailSupportBanner";
import { EventPurchasePrimaryCta } from "@/components/events/detail/purchase/EventPurchasePrimaryCta";
import { EventApplyConfirmPreviewOverlay } from "@/components/events/detail/EventApplyConfirmPreviewOverlay";
import { formatEventScheduleLabel } from "@/lib/event-recurrence";
import { Suspense } from "react";
import { EventGamesSection } from "@/components/events/detail/EventGamesSection";
import { EventGameJoinCta } from "@/components/events/detail/EventGameJoinCta";
import { listPublishedGamesForEvent } from "@/lib/organizer/public-games";
import { getPlayDb } from "@/lib/organizer/play";
import { getEventLinkedStore } from "@/lib/stores/event-linked-store";
import { EventLinkedStoreCard } from "@/components/events/detail/EventLinkedStoreCard";

const SITE_BASE =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://my-new-app-self-iota.vercel.app";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return smartAppBanner(`/events/${id}`);
}

function receptionLabel(isAvailable: boolean, status: ReturnType<typeof getEventStatus>) {
  if (!isAvailable) {
    if (status === "ended") return "終了";
    if (status === "full") return "満員";
  }
  return "参加受付中";
}

function participationReceptionText(
  participationMode: "required" | "optional" | "none"
) {
  if (participationMode === "optional") return "当日そのまま参加できます";
  if (participationMode === "none") return "当日そのまま参加できます";
  return "事前申込・当日受付";
}

import { ListingViewBeacon } from "@/components/analytics/ListingViewBeacon";

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  const event = await getEventForPublicPage(id);

  if (!event) {
    notFound();
  }

  const playDb = getPlayDb();
  const [linkedGames, linkedStore] = await Promise.all([
    playDb ? listPublishedGamesForEvent(playDb, id) : Promise.resolve([]),
    getEventLinkedStore(event.storeId),
  ]);
  const gamesSection = <EventGamesSection games={linkedGames} eventId={id} />;

  const status = getEventStatus(event);
  const isAvailable = status === "available";
  const organizerId = "organizerId" in event ? event.organizerId : null;
  const organizerProfileId =
    "organizerProfileId" in event ? event.organizerProfileId : null;
  const organizerAvatarUrl = "organizerAvatarUrl" in event ? event.organizerAvatarUrl : null;
  const organizerRegion = "organizerRegion" in event ? event.organizerRegion : null;
  const organizerBio = "organizerBio" in event ? event.organizerBio : null;
  const otherEvents = "otherEvents" in event ? (event.otherEvents ?? []) : [];
  const relatedEvents = "relatedEvents" in event ? (event.relatedEvents ?? []) : [];
  const shareUrl = `${SITE_BASE.replace(/\/$/, "")}/events/${id}`;

  const isOrganizerPreview = event.isOrganizerPreview === true;

  const participationModeProp = (event.participationMode ??
    (event.requiresRegistration ? "required" : "none")) as
    | "required"
    | "optional"
    | "none";

  const reception = receptionLabel(isAvailable, status);
  // 予約がお店の予約ボタン（外部のサイト）からのイベントは「当日そのまま」ではないので、そう書く
  const participationReception =
    linkedStore?.bookingUrl && participationModeProp !== "required"
      ? "予約制（下の「このイベントのお店」の予約ボタンから）"
      : participationReceptionText(participationModeProp);

  const primaryActionsProps = {
    eventId: id,
    participationMode: participationModeProp,
    price: event.price ?? 0,
    isAvailable,
    title: event.title,
    date: event.date,
    startTime: event.startTime,
    endTime: event.endTime,
    address: event.address,
    location: event.location,
    latitude: event.latitude,
    longitude: event.longitude,
    hideSave: true,
  };

  /** 申込制のみ購入/申込CTA。任意・自由参加は参加予定のまま */
  const primaryActions = isAvailable ? (
    <div className="w-full space-y-2">
      {/* 申し込み済みでゲームがあれば、いちばん上に「ゲームに参加する」 */}
      {linkedGames.length > 0 ? <EventGameJoinCta eventId={id} /> : null}
      {participationModeProp === "required" ? (
        <EventPurchasePrimaryCta event={event} variant="mobile" />
      ) : (
        <EventPrimaryActions {...primaryActionsProps} layout="mobile" />
      )}
    </div>
  ) : null;

  const applyConfirmPreviewEvent = {
    title: event.title,
    dateLabel: formatEventScheduleLabel(
      event.date,
      event.startTime,
      event.endTime,
      event.recurrence ?? "none",
      event.recurrenceCount,
      event.endDate
    ),
    placeLabel: [event.location, event.address].filter(Boolean).join(" ") || null,
    priceLabel:
      (event.price ?? 0) === 0
        ? "無料"
        : `¥${Number(event.price).toLocaleString("ja-JP")}${
            event.priceNote ? `（${event.priceNote}）` : ""
          }`,
  };

  return (
    <div className="min-h-screen-dvh bg-[#fbf9f3]">
      <ListingViewBeacon kind="event" id={event.id} disabled={isOrganizerPreview} />
      {isOrganizerPreview ? (
        <div className="border-b border-amber-200/80 bg-amber-50 px-4 py-2.5 text-center text-[13px] text-amber-900 min-[900px]:text-sm">
          プレビュー表示です。未公開のため、一般ユーザーには表示されません。
        </div>
      ) : null}
      <div className="mx-auto w-full">
        <main className="min-[900px]:pb-0">
          <EventDetailTabs
            eventId={id}
            eventTitle={event.title}
            shareUrl={shareUrl}
            event={event}
            organizerId={organizerId ?? undefined}
            organizerProfileId={organizerProfileId ?? undefined}
            organizerAvatarUrl={organizerAvatarUrl ?? undefined}
            organizerRegion={organizerRegion ?? undefined}
            organizerBio={organizerBio ?? undefined}
            organizerName={event.organizerName}
            primaryActionsSlot={primaryActions}
            gamesSlot={linkedGames.length > 0 ? gamesSection : null}
            supportBannerSlot={<EventDetailSupportBanner eventId={id} />}
            linkedStoreSlot={linkedStore ? <EventLinkedStoreCard store={linkedStore} /> : null}
            receptionLabel={reception}
            participationReception={participationReception}
          />

          <div className="mx-auto mt-10 max-w-[880px] px-4 tablet:px-6">
            {relatedEvents.length > 0 && (
              <CompactEventListSection
                title="関連イベント"
                subtitle="同じテーマや近い地域のイベントです。"
                events={relatedEvents.slice(0, 4)}
                moreHref="/events"
                moreLabel="イベント一覧へ"
                showOrganizerName
              />
            )}
            {otherEvents.length > 0 && (
              <OrganizerOtherEventsSection
                events={otherEvents}
                organizerName={event.organizerName}
                organizerId={organizerId ?? undefined}
              />
            )}
          </div>
        </main>
      </div>

      <Suspense fallback={null}>
        <EventApplyConfirmPreviewOverlay event={applyConfirmPreviewEvent} />
      </Suspense>
    </div>
  );
}
