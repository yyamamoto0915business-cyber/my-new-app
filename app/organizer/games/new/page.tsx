"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerPlanFeatureGate } from "@/components/organizer/OrganizerPlanFeatureGate";
import { OrganizerGameCreateSwitch } from "@/components/organizer/games/OrganizerGameCreateSwitch";
import { isDevPreviewSuccessQuery } from "@/lib/dev-publish-success-preview";
import { MascotLoading } from "@/components/common/MascotLoading";

function OrganizerGameCreatePageEntry() {
  const previewSuccess = isDevPreviewSuccessQuery(useSearchParams().get("previewSuccess"));
  const content = (
    <OrganizerPageShell
      variant="workspace"
      contentClassName="mx-auto w-full max-w-7xl pb-16 min-[1100px]:pb-2"
    >
      <OrganizerPlanFeatureGate feature="games" mode="block">
        <OrganizerGameCreateSwitch />
      </OrganizerPlanFeatureGate>
    </OrganizerPageShell>
  );
  if (previewSuccess) return content;
  return <OrganizerRegistrationGate>{content}</OrganizerRegistrationGate>;
}

export default function OrganizerGameCreatePage() {
  return (
    <Suspense
      fallback={
        <MascotLoading label="作成画面を準備しています…" />
      }
    >
      <OrganizerGameCreatePageEntry />
    </Suspense>
  );
}
