import type { Metadata } from "next";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { NewListingChoices } from "@/components/organizer/mobile/NewListingChoices";

export const metadata: Metadata = {
  title: "新しく掲載する | まちのは",
};

/** 主催者：新しく掲載する。何を載せるかを選んで、それぞれの作成画面へ進む（中身は NewListingChoices） */
export default function OrganizerNewListingPage() {
  return (
    <OrganizerRegistrationGate>
      <NewListingChoices />
    </OrganizerRegistrationGate>
  );
}
