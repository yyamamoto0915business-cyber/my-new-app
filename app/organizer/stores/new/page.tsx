import type { Metadata } from "next";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerStoreCreateForm } from "@/components/organizer/stores/OrganizerStoreCreateForm";

export const metadata: Metadata = {
  title: "店舗を作成 | 店舗管理",
};

export default async function OrganizerStoreNewPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  return (
    <OrganizerRegistrationGate>
      <OrganizerPageShell
        variant="workspace"
        contentClassName="mx-auto w-full max-w-6xl space-y-4 pb-16 min-[900px]:pb-2"
      >
        <OrganizerStoreCreateForm type={type === "experience" || type === "shop" || type === "kitchen" ? type : undefined} />
      </OrganizerPageShell>
    </OrganizerRegistrationGate>
  );
}
