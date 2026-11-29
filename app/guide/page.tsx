import type { Metadata } from "next";
import { GuideView } from "@/components/guide/GuideView";
import { parseGuideTab } from "@/components/guide/guide-content";

export const metadata: Metadata = {
  title: "使い方ガイド | MachiGlyph",
  description:
    "MachiGlyphの使い方。イベントへの参加やゲーム、イベントの主催、お店・キッチンカーの掲載とクーポンまで、できることをまとめています。",
};

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

export default async function GuidePage({ searchParams }: Props) {
  const { tab } = await searchParams;
  return <GuideView tab={parseGuideTab(tab)} />;
}
