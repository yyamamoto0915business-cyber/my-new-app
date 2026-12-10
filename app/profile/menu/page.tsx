"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  HandHeart,
  HelpCircle,
  Lock,
  LogOut,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resetMypageSummaryPrefetch } from "@/lib/prefetch-mypage-summary";
import { MypageMobileFooterLinks } from "@/components/profile/mypage-mobile-footer-links";

const MG_GREEN = "#2F8F57";
const MG_GREEN_SOFT = "#EAF6EF";
const CARD_SHADOW = "0 2px 12px rgba(0,0,0,.06), 0 1px 3px rgba(0,0,0,.04)";

const ROWS = [
  { href: "/profile/edit", icon: UserRound, title: "プロフィール設定" },
  { href: "/profile/volunteer", icon: HandHeart, title: "ボランティア応募履歴" },
  { href: "/profile/privacy", icon: Lock, title: "公開 / 非公開" },
  { href: "/profile/account", icon: UserRound, title: "アカウント・削除" },
  { href: "/contact", icon: HelpCircle, title: "ヘルプ・お問い合わせ" },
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
    <div className="mg-mypage-mobile-white mx-auto flex w-full max-w-screen-sm flex-col gap-3 px-4 pt-2 pb-6 min-[900px]:max-w-[560px] min-[900px]:pt-6">
      <div className="flex items-center gap-1">
        <Link
          href="/profile"
          className="-ml-2 flex h-9 items-center gap-0.5 rounded-full px-2 text-[13px] font-semibold text-[#2f6b4f] active:bg-[#eef6f2]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          マイページ
        </Link>
      </div>
      <h1 className="px-1 text-[17px] font-bold text-[#18181a]">設定・サポート</h1>

      <section
        className="overflow-hidden rounded-[14px] border border-[#e8e6e0] bg-white"
        style={{ boxShadow: CARD_SHADOW }}
      >
        {ROWS.map(({ href, icon: Icon, title }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-[52px] items-center gap-3 border-b border-[#eceae3] px-4 py-2.5 transition-colors last:border-b-0 hover:bg-[#fafaf8]"
          >
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: MG_GREEN_SOFT, color: MG_GREEN }}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 text-[14px] font-medium text-[#18181a]">{title}</div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#c5c2ba]" aria-hidden />
          </Link>
        ))}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-[#eceae3] px-4 py-3 text-[13px] font-semibold"
          style={{ color: "#C53030", backgroundColor: "#FFF5F5" }}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          ログアウト
        </button>
      </section>

      <MypageMobileFooterLinks />
    </div>
  );
}
