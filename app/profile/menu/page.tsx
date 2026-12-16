"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  HandHeart,
  HelpCircle,
  Lock,
  LogOut,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resetMypageSummaryPrefetch } from "@/lib/prefetch-mypage-summary";

const CARD_SHADOW = "0 4px 20px rgba(47,107,79,.07), 0 1px 3px rgba(0,0,0,.04)";

type Row = { href: string; icon: LucideIcon; title: string; sub: string };
type Group = { label: string; rows: Row[] };

const GROUPS: Group[] = [
  {
    label: "アカウント",
    rows: [
      { href: "/profile/edit", icon: UserRound, title: "プロフィール設定", sub: "名前・アイコン・自己紹介" },
      { href: "/profile/privacy", icon: Lock, title: "公開 / 非公開", sub: "見せる範囲を選ぶ" },
      { href: "/profile/settings", icon: Bell, title: "お知らせの設定", sub: "地域の出店・イベント" },
      { href: "/profile/account", icon: ShieldCheck, title: "アカウント・削除", sub: "メール・パスワード・退会" },
    ],
  },
  {
    label: "活動",
    rows: [{ href: "/profile/volunteer", icon: HandHeart, title: "ボランティア応募履歴", sub: "応募したイベントを見る" }],
  },
  {
    label: "サポート",
    rows: [{ href: "/contact", icon: HelpCircle, title: "ヘルプ・お問い合わせ", sub: "困ったときはこちら" }],
  },
];

const FOOTER_LINKS = [
  { href: "/terms", label: "利用規約" },
  { href: "/privacy", label: "プライバシーポリシー" },
  { href: "/commerce", label: "特定商取引法に基づく表記" },
  { href: "/contact", label: "お問い合わせ" },
] as const;

/**
 * マイページの「設定・サポート」。
 * マイページに自分の投稿を並べるようにしたので、設定は右上の「設定」からこの画面で開く（インスタと同じ考え方）。
 */
export default function ProfileMenuPage() {
  const router = useRouter();

  const handleLogout = async () => {
    resetMypageSummaryPrefetch();
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    router.push("/");
  };

  return (
    <div className="mg-mypage-mobile-white mx-auto flex w-full max-w-screen-sm flex-col gap-5 px-4 pt-2 pb-8 min-[900px]:max-w-[560px] min-[900px]:pt-6">
      <div>
        <Link
          href="/profile"
          className="-ml-2 inline-flex h-9 items-center gap-0.5 rounded-full px-2 text-[13px] font-semibold text-[#2f6b4f] active:bg-[#eef6f2]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          マイページ
        </Link>
        <h1 className="mt-1 px-1 text-[22px] font-bold tracking-tight text-[#18181a]">設定・サポート</h1>
        <p className="mt-0.5 px-1 text-[12px] text-[#8a877e]">アカウントや公開範囲をととのえます</p>
      </div>

      {GROUPS.map((group) => (
        <section key={group.label}>
          <h2 className="mb-1.5 px-2 text-[11px] font-bold tracking-[0.12em] text-[#8a9a90]">{group.label}</h2>
          <div
            className="overflow-hidden rounded-[18px] border border-[#e6ece8] bg-white"
            style={{ boxShadow: CARD_SHADOW }}
          >
            {group.rows.map(({ href, icon: Icon, title, sub }) => (
              <Link
                key={href}
                href={href}
                className="flex min-h-[60px] items-center gap-3.5 border-b border-[#eef1ee] px-4 py-3 transition-colors last:border-b-0 active:bg-[#f3f8f5] min-[900px]:hover:bg-[#f7faf8]"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-white"
                  style={{ background: "linear-gradient(135deg, #5DBB86 0%, #2F8F57 100%)", boxShadow: "0 2px 6px rgba(47,143,87,.28)" }}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-semibold text-[#18181a]">{title}</div>
                  <div className="mt-0.5 truncate text-[11.5px] text-[#8a877e]">{sub}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#c5ccc7]" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <button
        type="button"
        onClick={handleLogout}
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#f1d4d4] bg-white text-[14px] font-semibold text-[#C53030] transition-colors active:bg-[#fff5f5]"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        ログアウト
      </button>

      <nav aria-label="フッターナビゲーション" className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 px-2 pt-1">
        {FOOTER_LINKS.map((l) => (
          <Link key={l.href + l.label} href={l.href} className="text-[11.5px] text-[#8a9a90] underline-offset-2 hover:underline">
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
