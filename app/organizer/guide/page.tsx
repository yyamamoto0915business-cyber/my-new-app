import type { Metadata } from "next";
import { GuideView } from "@/components/guide/GuideView";
import { parseGuideTab } from "@/components/guide/guide-content";

export const metadata: Metadata = { title: "使い方ガイド | MachiGlyph" };

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

/**
 * 主催者の画面の中の使い方ガイド。/guide と同じ中身だが、主催者の上の帯と下のナビのまま見られる
 * （主催者の画面から /guide に移ると、帯・ナビ・タブが全部変わって迷うため）。最初は「主催する」のタブ。
 */
export default async function OrganizerGuidePage({ searchParams }: Props) {
  const { tab } = await searchParams;
  return (
    <div className="-mx-4 -mt-2 sm:-mx-6 sm:-mt-3 min-[1100px]:-mx-6 min-[1100px]:-my-2.5">
      <GuideView tab={tab ? parseGuideTab(tab) : "host"} basePath="/organizer/guide" defaultTab="host" />
    </div>
  );
}
