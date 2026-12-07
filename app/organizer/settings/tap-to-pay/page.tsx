import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerWorkspacePageHeader } from "@/components/organizer/OrganizerWorkspacePageHeader";
import { TapToPayEnableCard } from "@/components/organizer/tap-to-pay/TapToPayEnableCard";

export const metadata = { title: "iPhone のタッチ決済 | MachiGlyph" };

/** 設定：iPhone のタッチ決済を有効にする・かざし方を見る（Apple の決まり 3.6・4.3） */
export default function OrganizerTapToPaySettingsPage() {
  return (
    <OrganizerPageShell contentClassName="mx-auto w-full max-w-xl space-y-3">
      <OrganizerWorkspacePageHeader compact title="iPhone のタッチ決済" subtitle="レジで、カードやスマホをこの iPhone にかざしてもらう払い方です。" />
      <TapToPayEnableCard />
    </OrganizerPageShell>
  );
}
