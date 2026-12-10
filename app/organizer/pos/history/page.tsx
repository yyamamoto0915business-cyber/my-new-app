import { Suspense } from "react";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerPlanFeatureGate } from "@/components/organizer/OrganizerPlanFeatureGate";
import { OrganizerPosHistoryPage } from "@/components/organizer/pos/OrganizerPosHistoryPage";
import { MascotLoading } from "@/components/common/MascotLoading";

export default function OrganizerPosHistoryRoutePage() {
  return (
    <OrganizerRegistrationGate>
      <OrganizerPageShell
        variant="workspace"
        contentClassName="mx-auto w-full max-w-3xl pb-16 min-[900px]:pb-6"
      >
        <Suspense fallback={<MascotLoading label="売上を読みこんでいます…" />}>
          <OrganizerPlanFeatureGate feature="pos_history" mode="block">
            <OrganizerPosHistoryPage />
          </OrganizerPlanFeatureGate>
        </Suspense>
      </OrganizerPageShell>
    </OrganizerRegistrationGate>
  );
}
