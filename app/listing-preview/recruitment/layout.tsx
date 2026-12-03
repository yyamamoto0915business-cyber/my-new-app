import type { Metadata } from "next";

/** 主催者の作成画面の右に出す「公開したときの見た目」。検索には出さない */
export const metadata: Metadata = {
  title: "募集の見た目",
  robots: { index: false, follow: false },
};

export default function RecruitmentPreviewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
