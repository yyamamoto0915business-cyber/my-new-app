"use client";

import type { Event } from "@/lib/db/types";
import { getEventStatus } from "@/lib/events";
import { EventDetailPcHeroCard } from "@/components/events/detail/pc/EventDetailPcHeroCard";
import { EventDetailPcMainSections } from "@/components/events/detail/pc/EventDetailPcMainSections";
import { EventDetailPcSidebar } from "@/components/events/detail/pc/EventDetailPcSidebar";
import { EventDetailPcVolunteerBanner } from "@/components/events/detail/pc/EventDetailPcVolunteerBanner";
import { useEventVolunteerRecruitment } from "@/hooks/use-event-volunteer-recruitment";

type Props = {
  eventId: string;
  event: Event;
  organizerId?: string;
  organizerAvatarUrl?: string;
  organizerRegion?: string;
  organizerBio?: string;
  organizerName: string;
  shareUrl: string;
  receptionLabel: string;
  participationReception: string;
  /** @deprecated 購入CTAは EventPurchaseCard に統合。互換のため残す */
  pcActionsSlot?: React.ReactNode;
  /** このイベントで遊べるゲーム。 */
  gamesSlot?: React.ReactNode;
};

export function EventDetailPcView({
  eventId,
  event,
  organizerId,
  organizerAvatarUrl,
  organizerRegion,
  organizerBio,
  organizerName,
  shareUrl,
  receptionLabel,
  participationReception,
  gamesSlot,
}: Props) {
  const isAvailable = getEventStatus(event) === "available";
  const { recruitment, hasRecruitment } = useEventVolunteerRecruitment(eventId);

  return (
    <div className="hidden min-[1100px]:block">
      <div className="grid grid-cols-1 items-start gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 pr-6">
          <div className="overflow-hidden rounded-2xl border border-[#e8edd8] bg-white shadow-[0_1px_4px_rgba(44,42,40,0.05)]">
            <EventDetailPcHeroCard
              event={event}
              receptionLabel={receptionLabel}
              participationReception={participationReception}
              isAvailable={isAvailable}
              embedded
            />
            {hasRecruitment ? (
              <EventDetailPcVolunteerBanner
                eventId={eventId}
                recruitmentId={recruitment?.id}
                embedded
              />
            ) : null}
          </div>

          {gamesSlot ? <div className="mt-4">{gamesSlot}</div> : null}

          <EventDetailPcMainSections
            eventId={eventId}
            event={event}
            organizerId={organizerId}
            organizerAvatarUrl={organizerAvatarUrl}
            organizerRegion={organizerRegion}
            organizerBio={organizerBio}
            organizerName={organizerName}
            hasVolunteerRecruitment={hasRecruitment}
            recruitment={recruitment}
          />
        </div>

        <div className="sticky top-[90px] flex flex-col gap-2.5 py-2">
          <EventDetailPcSidebar
            event={event}
            shareUrl={shareUrl}
            date={event.date}
            startTime={event.startTime}
            endTime={event.endTime}
            recurrence={event.recurrence ?? "none"}
            recurrenceCount={event.recurrenceCount}
            endDate={event.endDate}
            location={event.location}
            address={event.address}
            receptionLabel={receptionLabel}
            priceNote={event.priceNote}
            organizerId={organizerId}
            organizerAvatarUrl={organizerAvatarUrl}
            organizerBio={organizerBio}
            organizerName={organizerName}
            isAvailable={isAvailable}
          />
        </div>
      </div>
    </div>
  );
}
