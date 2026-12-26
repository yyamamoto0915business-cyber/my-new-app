import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Props = {
  /** 前の英字ラベル（いまは出さない。呼び出し側の互換のため残す） */
  eyebrow?: string;
  /** 見出しの前の絵文字 */
  icon?: string;
  title: string;
  href?: string;
  linkLabel?: string;
};

/**
 * まちの情報の見出し。ホームの列（ならでは・目的の列）と同じ「絵文字＋太字」にそろえる。
 */
export function MobileSectionHeading({ icon, title, href, linkLabel = "もっとみる" }: Props) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-1.5 text-[16px] font-bold text-[#1a2a20]">
        {icon ? <span aria-hidden>{icon}</span> : null}
        <span className="truncate">{title}</span>
      </h2>
      {href ? (
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold text-[#1f5e3a]"
        >
          {linkLabel}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
