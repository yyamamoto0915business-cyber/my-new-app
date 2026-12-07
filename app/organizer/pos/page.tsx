import { Suspense } from "react";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerPlanFeatureGate } from "@/components/organizer/OrganizerPlanFeatureGate";
import { OrganizerPosPage } from "@/components/organizer/pos/OrganizerPosPage";
import { MascotLoading } from "@/components/common/MascotLoading";

export default function OrganizerPosRoutePage() {
  return (
    <OrganizerRegistrationGate>
      <OrganizerPageShell
        variant="workspace"
        contentClassName="org-pos-shell mx-auto w-full max-w-7xl pb-16 min-[1100px]:pb-2"
      >
        <Suspense
          fallback={
            <div className="org-pos">
              <MascotLoading label="レジを準備しています…" />
            </div>
          }
        >
          <OrganizerPlanFeatureGate feature="pos">
            <OrganizerPosPage />
          </OrganizerPlanFeatureGate>
        </Suspense>
      </OrganizerPageShell>
    </OrganizerRegistrationGate>
  );
}
