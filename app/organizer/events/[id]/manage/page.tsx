import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { EventManageView } from "@/components/organizer/events/EventManageView";

/** 主催者：1つのイベントの管理（掲載管理でイベントを押すと開く） */
export default async function OrganizerEventManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <OrganizerRegistrationGate>
      <EventManageView eventId={id} />
    </OrganizerRegistrationGate>
  );
}
