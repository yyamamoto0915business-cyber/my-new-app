"use client";

import Link from "next/link";
import { ArrowRight, CalendarPlus, Check, Loader2, Sparkles, Store, UserPlus } from "lucide-react";
import { ORGANIZER_REGISTER_HREF, useListingEntry } from "@/hooks/use-listing-entry";
import { ORGANIZER_MOBILE_HOME_HREF } from "@/lib/organizer/organizer-nav";
import { setModeCookie } from "@/lib/mode-preference";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

const STEPS = [
  { icon: UserPlus, title: "登録する", body: "メールアドレスやGoogleで。1分ほど" },
  { icon: Store, title: "主催者の名前を入れる", body: "お店の名前・団体名・個人名など。あとで直せます" },
  { icon: CalendarPlus, title: "イベントやお店を作る", body: "日にち・場所・写真を入れて「公開する」を押すだけ" },
];

const POINTS = [
  "イベント・お店・キッチンカー・スタッフ募集・ゲームが載せられます",
  "申し込みの受付やチケットの販売もここで",
  "参加者として使っているアカウントのままで大丈夫です",
];

const primaryCls =
  "flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-[#1f5e3a] text-[15px] font-bold text-white shadow-[0_4px_12px_rgba(22,56,40,0.2)] active:bg-[#184a2e] hover:bg-[#184a2e]";

/** 掲載のはじめかた：はじめての人に、どこから・何をすれば載せられるかを1枚で見せる */
export function ListingStartPage() {
  const entry = useListingEntry();
  const next = encodeURIComponent(ORGANIZER_REGISTER_HREF);

  return (
    <div className="min-h-screen-dvh bg-[#fbfcf9] px-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-4 min-[900px]:bg-[#f3f4f1] min-[900px]:py-10">
      <div className="mx-auto max-w-[560px] overflow-hidden rounded-[22px] bg-white px-4 pb-6 pt-6 ring-1 ring-[#e3e8e4] min-[900px]:px-8 min-[900px]:pt-8">
        <p className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.24em] text-[#a08a68]">
          <span className="h-px w-4 bg-[#cbbba0]" aria-hidden />
          FOR ORGANIZERS
        </p>
        <h1 className="mt-1 text-[22px] font-bold leading-snug text-[#2a2218] min-[900px]:text-[26px]" style={{ fontFamily: SERIF }}>
          まちに、あなたの
          <br />
          イベントやお店を載せよう
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-[#5f6d64]">
          登録は無料。掲載1件までなら、ずっと0円です。3つの手順ではじめられます。
        </p>

        <ol className="mt-5 space-y-3">
          {STEPS.map((s, i) => {
            const done = i === 0 && entry === "member";
            return (
              <li key={s.title} className="flex gap-3 rounded-[16px] bg-[#f6f8f4] p-3">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#1f5e3a] ring-1 ring-[#dde9e1]">
                  <s.icon className="h-5 w-5" aria-hidden />
                  <span
                    className={`absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-bold text-white ${done ? "bg-[#2f7d4e]" : "bg-[#b08a2e]"}`}
                  >
                    {done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-[#163828]">
                    {s.title}
                    {done ? <span className="ml-1.5 text-[11px] font-semibold text-[#2f7d4e]">済み</span> : null}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#5f6d64]">{s.body}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <ul className="mt-4 space-y-1.5 text-[12px] text-[#4f5d54]">
          {POINTS.map((t) => (
            <li key={t} className="flex items-start gap-1.5">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2f7d4e]" aria-hidden />
              {t}
            </li>
          ))}
        </ul>

        <div className="mt-6">
          {entry === undefined ? (
            <span className={`${primaryCls} opacity-70`} aria-busy>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              確かめています…
            </span>
          ) : entry === "organizer" ? (
            <>
              <Link href={ORGANIZER_MOBILE_HOME_HREF} onClick={() => setModeCookie("ORGANIZER")} className={primaryCls}>
                主催者の画面へ
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <p className="mt-3 text-center text-[11.5px] text-[#8a968c]">もう主催者として登録されています</p>
            </>
          ) : entry === "member" ? (
            <>
              <Link href={ORGANIZER_REGISTER_HREF} className={primaryCls}>
                <Sparkles className="h-4 w-4" aria-hidden />
                主催者の名前を入れてはじめる
              </Link>
              <p className="mt-3 text-center text-[11px] text-[#8a968c]">名前を入れると、そのまま掲載を作る画面に進みます</p>
            </>
          ) : (
            <>
              <Link href={`/auth?tab=signup&next=${next}`} className={primaryCls}>
                <Sparkles className="h-4 w-4" aria-hidden />
                登録してはじめる（無料）
              </Link>
              <Link
                href={`/auth?next=${next}`}
                className="mt-3 block text-center text-[12.5px] text-[#1f5e3a] underline underline-offset-2"
              >
                アカウントをお持ちの方はログイン
              </Link>
              <p className="mt-3 text-center text-[11px] text-[#8a968c]">登録が終わると、主催者の名前を入れる画面に進みます</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
