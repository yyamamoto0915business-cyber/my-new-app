import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { OrganizerListingsMobile } from "@/components/organizer/mobile/OrganizerListingsMobile";

export default function OrganizerListingsPage() {
  return (
    <OrganizerRegistrationGate>
      {/* スマホ・PC 共通：種類をまたいだ1つの一覧（見本「02_掲載管理」）。PC では中央にまとめる */}
      <div className="min-[1100px]:mx-auto min-[1100px]:w-full min-[1100px]:max-w-[960px] min-[1100px]:pt-3 min-[1100px]:pb-10">
        <OrganizerListingsMobile />
      </div>
    </OrganizerRegistrationGate>
  );
}
