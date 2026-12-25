"use client";

import type { Event } from "@/lib/db/types";
import { EventHomepage } from "@/components/events/detail/EventHomepage";
import { EventOrganizerConsultProvider } from "./event-organizer-consult-provider";

type Props = {
  eventId: string;
  eventTitle: string;
  shareUrl: string;
  event: Event;
  organizerId?: string;
  organizerProfileId?: string | null;
  organizerAvatarUrl?: string;
  organizerRegion?: string;
  organizerBio?: string;
  organizerName: string;
  primaryActionsSlot: React.ReactNode;
  /** このイベントで遊べるゲームの欄 */
  gamesSlot?: React.ReactNode;
  supportBannerSlot?: React.ReactNode;
  linkedStoreSlot?: React.ReactNode;
  receptionLabel: string;
  participationReception: string;
};

/** イベントの公開ページ。相談の窓口（主催者へのメッセージ）を用意して、ホームページ型の本体を出す */
export function EventDetailTabs({
  eventId,
  eventTitle,
  shareUrl,
  event,
  organizerId,
  organizerProfileId,
  organizerAvatarUrl,
  organizerRegion,
  organizerBio,
  organizerName,
  primaryActionsSlot,
  gamesSlot,
  supportBannerSlot,
  linkedStoreSlot,
  receptionLabel,
  participationReception,
}: Props) {
  return (
    <EventOrganizerConsultProvider
      eventId={eventId}
      eventTitle={eventTitle}
      organizerId={organizerId}
      organizerUserId={organizerProfileId}
      organizerName={organizerName}
    >
      <EventHomepage
        eventId={eventId}
        event={event}
        shareUrl={shareUrl}
        organizerId={organizerId}
        organizerAvatarUrl={organizerAvatarUrl}
        organizerRegion={organizerRegion}
        organizerBio={organizerBio}
        organizerName={organizerName}
        primaryActionsSlot={primaryActionsSlot}
        gamesSlot={gamesSlot}
        supportSlot={supportBannerSlot}
        linkedStoreSlot={linkedStoreSlot}
        receptionLabel={receptionLabel}
        participationReception={participationReception}
      />
    </EventOrganizerConsultProvider>
  );
}
