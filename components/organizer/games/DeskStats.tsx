import { cn } from "@/lib/utils";

/**
 * ゲームの管理の枠（投票・くじ・アンケート・トーナメント）の上に出す数字の並び。
 * 文の中に埋もれていた数字を、ひと目で分かる小さな枠にする（イベントの管理・応募の管理と同じ見た目）。
 */
export type DeskStat = {
  label: string;
  value: string | number;
  unit?: string;
  /** 今の状態（受付中・結果発表中など）は文字で出す */
  tone?: "status" | "alert";
};

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

export function DeskStats({ stats, className }: { stats: DeskStat[]; className?: string }) {
  return (
    <dl
      className={cn("mb-4 grid gap-1.5 min-[640px]:gap-2.5", className)}
      style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
    >
      {stats.map((s) => (
        <div
          key={s.label}
          className={cn(
            "rounded-[14px] border px-2.5 py-2 min-[640px]:px-3.5 min-[640px]:py-2.5",
            s.tone === "alert" ? "border-[#f0c2aa] bg-[#fff8f3]" : s.tone === "status" ? "border-[#cfe5d7] bg-[#f1f8f3]" : "border-[#e6e1d2] bg-white"
          )}
        >
          <dt className={cn("truncate text-[10.5px] font-bold", s.tone === "alert" ? "text-[#b04c22]" : s.tone === "status" ? "text-[#2d7a4f]" : "text-[#9a8550]")}>
            {s.label}
          </dt>
          <dd className="mt-0.5 flex items-baseline gap-0.5 text-[#163828]">
            <span
              className={cn("truncate font-bold leading-none tabular-nums", s.tone === "status" ? "text-[14px]" : "text-[20px] min-[640px]:text-[24px]")}
              style={s.tone === "status" ? undefined : { fontFamily: SERIF }}
            >
              {s.value}
            </span>
            {s.unit ? <span className="shrink-0 text-[10.5px] font-semibold text-[#7b877f]">{s.unit}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
