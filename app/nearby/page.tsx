import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { collectAreaDigest, isPrefecture, jpDateLabel, type AreaDigestItem } from "@/lib/area-digest";
import { getJstTodayYmd } from "@/lib/jst-date";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "地域の出店・イベント | まちのは", robots: { index: false } };

type Props = { searchParams: Promise<{ date?: string; pref?: string }> };

/** 地域のお知らせから開く：その日・その都道府県の出店予定とイベント */
export default async function NearbyPage({ searchParams }: Props) {
  const sp = await searchParams;
  const today = getJstTodayYmd();
  const ymd = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const pref = isPrefecture(sp.pref) ? sp.pref : null;

  let items: AreaDigestItem[] = [];
  const admin = createAdminClient();
  if (admin && pref) items = (await collectAreaDigest(admin, ymd, pref)).get(pref) ?? [];

  const tomorrow = getJstTodayYmd(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const when = ymd === today ? "今日" : ymd === tomorrow ? "明日" : "";

  return (
    <div className="relative z-[1] min-h-svh w-full bg-[#fbf9f4]">
      <div className="mx-auto w-full max-w-xl px-4 pb-16">
        <header className="flex items-center py-2">
          <Link href="/" className="flex h-10 w-10 items-center justify-center text-[#1a1a1a]" aria-label="ホームへ">
            <ChevronLeft className="h-7 w-7" strokeWidth={1.6} aria-hidden />
          </Link>
          <h1 className="flex-1 pr-10 text-center text-[16px] font-semibold text-[#173f2c]">地域の出店・イベント</h1>
        </header>

        <div className="mt-2 rounded-[18px] bg-[#173f2c] px-5 py-4 text-white">
          <p className="text-[12px] tracking-[0.08em] text-[#e3cf98]">
            {when ? `${when}・` : ""}
            {jpDateLabel(ymd)}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[20px] font-semibold">
            <MapPin className="h-5 w-5" aria-hidden />
            {pref ?? "地域が選ばれていません"}
          </p>
          <p className="mt-1 text-[12.5px] text-white/75">{pref ? `${items.length}件の出店・イベントがあります` : "お知らせの設定で地域を選んでください"}</p>
        </div>

        {pref && items.length === 0 ? (
          <p className="mt-10 text-center text-[13px] text-[#8a968c]">この日の予定はまだありません。</p>
        ) : null}

        <ul className="mt-4 space-y-2.5">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              <Link
                href={it.href}
                className="flex items-center gap-3 rounded-[16px] border border-[#ece5d3] bg-white p-3 shadow-[0_2px_10px_rgba(60,50,20,0.05)] active:scale-[0.99]"
              >
                {it.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-[12px] object-cover" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] bg-[#eef4ef] text-[11px] text-[#2f6b47]">
                    {it.label}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-[#f3efe2] px-2 py-0.5 text-[10.5px] font-semibold text-[#8a6a2e]">{it.label}</span>
                  <span className="mt-1 block truncate text-[15px] font-semibold text-[#173f2c]">{it.title}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-[#6b756e]">
                    {[it.startTime ? `${it.startTime}${it.endTime ? `〜${it.endTime}` : ""}` : null, it.place]
                      .filter(Boolean)
                      .join("・")}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#b48f45]" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-center text-[12px] text-[#8a968c]">
          <Link href="/profile/settings" className="underline underline-offset-4">
            お知らせの設定
          </Link>
          で地域を変えたり、止めたりできます
        </p>
      </div>
    </div>
  );
}
