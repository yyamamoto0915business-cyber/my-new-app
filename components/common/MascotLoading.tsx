import { cn } from "@/lib/utils";
import styles from "./MascotLoading.module.css";

/**
 * 読み込み中に出すマスコット（ゲームの効果の読み込みと同じ、3つの姿を順に切りかえて歩くように見せる）。
 * - page：画面いっぱいの読み込み（真ん中に出す）
 * - panel：枠の中の読み込み（白い枠に入れる）
 * - inline：小さな場所（枠なし・小さめ）
 */
export function MascotLoading({
  label = "読み込んでいます…",
  variant = "page",
  className,
}: {
  label?: string;
  variant?: "page" | "panel" | "inline";
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center text-[13px] font-semibold text-[#566358]",
        variant === "page" && "min-h-[60dvh] px-4 py-10",
        variant === "panel" && "rounded-[1.2rem] border border-dashed border-[#cfe0d6] bg-white px-4 py-8",
        variant === "inline" && "py-5",
        className
      )}
    >
      <div className={cn(styles.mascot, variant === "inline" && styles.small)} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer/games/loading-mascot-1.png" alt="" width={380} height={500} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer/games/loading-mascot-2.png" alt="" width={380} height={500} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer/games/loading-mascot-3.png" alt="" width={380} height={500} />
      </div>
      <p>{label}</p>
    </div>
  );
}
