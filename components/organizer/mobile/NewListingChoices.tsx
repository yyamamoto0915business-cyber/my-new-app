import Link from "next/link";
import { ArrowRight, ChevronRight, Images } from "lucide-react";
import { LISTING_KIND_META, type ListingKind } from "@/components/organizer/mobile/listing-kinds";
import { ORG_SERIF, OrgEyebrow } from "@/components/organizer/mobile/organizer-theme";
import { PlanBadge } from "@/components/organizer/mobile/plan-badge";
import { NewListingDrafts } from "@/components/organizer/mobile/NewListingDrafts";

/**
 * 新しく掲載する。「どんな載せ方か」で3つに分ける（英字の小見出し＋明朝の見出しで区切る）。
 * - 日にちを決めて載せる：イベント（いちばん使うので大きく）・募集・ゲーム
 * - ずっと載せる：体験・教室／お店・カフェ／キッチンカー（生成りと金の囲み。押すとそれを選んだ状態で作る画面へ）
 * - 写真・動画で伝える：みんなの投稿
 * PC は上から3つの帯。日にちを決めては左2/3にイベント・右に募集とゲーム、ずっとはタイルを横向きに3つ。
 */

function GroupHead({ en, title, note }: { en: string; title: string; note: string }) {
  return (
    <div className="mb-2.5">
      <OrgEyebrow>{en}</OrgEyebrow>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[17px] font-semibold tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
          {title}
        </h2>
        <span className="text-[11.5px] text-[#8a958d]">{note}</span>
      </div>
    </div>
  );
}

function SmallCard({ kind, href, title, desc }: { kind: ListingKind; href: string; title: string; desc: string }) {
  const { Icon, color, bg } = LISTING_KIND_META[kind];
  return (
    <Link
      href={href}
      className="group flex h-full items-center gap-3 rounded-[18px] border border-[#ebe6d8] bg-white p-3 shadow-[0_2px_10px_rgba(22,56,40,0.05)] transition hover:border-[#d9bc6e] active:scale-[0.97]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]" style={{ background: bg, color }} aria-hidden>
        <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[15px] font-bold leading-snug text-[#173f2c]">
          {title}
          {kind === "game" ? <PlanBadge feature="games" /> : null}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] leading-snug text-[#7a857e]">{desc}</span>
      </span>
      <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#c4c9c5] transition group-hover:translate-x-0.5 group-hover:text-[#b0913f] tablet:block" aria-hidden />
    </Link>
  );
}

const ALWAYS: { type: string; icon: string; label: string; hint: string; tint: string }[] = [
  { type: "experience", icon: "🎨", label: "体験・教室", hint: "陶芸・味覚狩り・温泉", tint: "#fbf3e1" },
  { type: "shop", icon: "☕", label: "お店・カフェ", hint: "カフェ・飲食店・雑貨", tint: "#e9f3ec" },
  { type: "kitchen", icon: "🚚", label: "キッチンカー", hint: "出店の予定も出せる", tint: "#e8f1f9" },
];

export function NewListingChoices() {
  const EventIcon = LISTING_KIND_META.event.Icon;
  return (
    <div className="mx-auto w-full max-w-xl pb-6 tablet:max-w-[860px] min-[900px]:max-w-[1040px]">
      <header className="pt-1">
        <OrgEyebrow>NEW LISTING</OrgEyebrow>
        <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[0.06em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
          新しく掲載する
        </h1>
        <p className="mt-1.5 text-[12.5px] text-[#6b776f]">載せたいものを選ぶと、作る画面に進みます。</p>
      </header>

      <NewListingDrafts />

      <div className="mt-6 space-y-8 min-[900px]:space-y-10">
        {/* 日にちを決めて載せる：PC は左2/3にイベント、右に募集・ゲームを縦に */}
        <section className="motion-safe:animate-[ms-up_.45s_ease_both]">
          <GroupHead en="LIMITED" title="日にちを決めて載せる" note="終わったら自動で下がります" />
          <div className="grid grid-cols-2 gap-2.5 min-[900px]:grid-cols-3 min-[900px]:gap-3">
            <Link
              href="/organizer/events/new"
              className="group relative col-span-2 flex items-center gap-3.5 overflow-hidden rounded-[22px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-br from-[#245a3e] to-[#143726] p-4 text-[#f6ebc8] shadow-[0_8px_22px_rgba(14,42,29,0.22)] transition active:scale-[0.98] min-[900px]:row-span-2 min-[900px]:gap-5 min-[900px]:p-6"
            >
              <span className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full border border-[#e9d495]/20" aria-hidden />
              <span className="pointer-events-none absolute -right-4 -top-6 h-24 w-24 rounded-full bg-[#c9a54e]/15" aria-hidden />
              <span className="pointer-events-none absolute -bottom-16 left-1/3 h-32 w-32 rounded-full bg-white/[0.03]" aria-hidden />
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-[#f6ebc8] text-[#c7742c] shadow-[inset_0_-2px_0_rgba(176,145,63,0.25)] min-[900px]:h-16 min-[900px]:w-16" aria-hidden>
                <EventIcon className="h-7 w-7 min-[900px]:h-8 min-[900px]:w-8" strokeWidth={1.9} />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block text-[10px] font-semibold tracking-[0.24em] text-[#e9d495]">EVENT</span>
                <span className="mt-0.5 block text-[19px] font-semibold leading-snug text-white min-[900px]:text-[22px]" style={{ fontFamily: ORG_SERIF }}>
                  イベント
                </span>
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {["お祭り", "マルシェ", "講座", "ワークショップ"].map((t) => (
                    <span key={t} className={`${t === "ワークショップ" ? "hidden min-[900px]:inline " : ""}rounded-full border border-[#e9d495]/35 bg-white/[0.06] px-2 py-[2px] text-[10.5px] font-semibold text-[#f1e3b8]`}>
                      {t}
                    </span>
                  ))}
                </span>
              </span>
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f6ebc8] text-[#173f2c] transition group-hover:translate-x-0.5" aria-hidden>
                <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.4} />
              </span>
            </Link>
            <SmallCard kind="volunteer" href="/organizer/recruitments/new" title="募集" desc="スタッフ・出店者" />
            <SmallCard kind="game" href="/organizer/games?pick=1" title="ゲーム" desc="ラリー・クイズ" />
          </div>
        </section>

        {/* ずっと載せる：押すとそれを選んだ状態で作る画面へ。PC はタイルを横向きに */}
        <section className="motion-safe:animate-[ms-up_.45s_.08s_ease_both]">
          <GroupHead en="ALWAYS" title="ずっと載せる" note="自分のページができます" />
          <div className="rounded-[22px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-2.5 shadow-[0_4px_16px_rgba(176,145,63,0.10)] min-[900px]:p-3">
            <ul className="grid grid-cols-3 gap-2 min-[900px]:gap-3">
              {ALWAYS.map((a) => (
                <li key={a.type}>
                  <Link
                    href={`/organizer/stores/new?type=${a.type}`}
                    className="group flex h-full flex-col items-center rounded-[16px] border border-white/80 bg-white/90 px-1.5 pb-3 pt-3.5 text-center shadow-[0_1px_4px_rgba(22,56,40,0.06)] transition hover:border-[#d9bc6e] active:scale-[0.97] min-[900px]:flex-row min-[900px]:gap-3 min-[900px]:p-4 min-[900px]:text-left"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] min-[900px]:h-14 min-[900px]:w-14 min-[900px]:text-[28px]" style={{ background: a.tint }} aria-hidden>
                      {a.icon}
                    </span>
                    <span className="min-w-0 min-[900px]:flex-1">
                      <span className="mt-2 block text-[13.5px] font-bold text-[#173f2c] min-[900px]:mt-0 min-[900px]:text-[15px]">{a.label}</span>
                      <span className="mt-0.5 block text-[10.5px] leading-tight text-[#8a958d] min-[900px]:text-[11.5px]">{a.hint}</span>
                    </span>
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#c4c9c5] transition group-hover:translate-x-0.5 group-hover:text-[#b0913f] min-[900px]:block" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="px-1.5 pb-0.5 pt-2.5 text-center text-[11px] text-[#9a8550]">利用者のホームの、同じ名前のタブに並びます</p>
          </div>
        </section>

        {/* 写真・動画で伝える */}
        <section className="motion-safe:animate-[ms-up_.45s_.16s_ease_both]">
          <GroupHead en="SHARE" title="写真・動画で伝える" note="掲載とは別の投稿です" />
          <Link
            href="/organizer/posts/new"
            className="group flex items-center gap-3 rounded-[18px] border border-[#ebe6d8] bg-white p-3.5 shadow-[0_2px_10px_rgba(22,56,40,0.05)] transition hover:border-[#d9bc6e] active:scale-[0.98]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#eaf6ef] text-[#2f8f57]" aria-hidden>
              <Images className="h-[22px] w-[22px]" strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-snug text-[#173f2c]">みんなの投稿</span>
              <span className="mt-0.5 block text-[11.5px] leading-snug text-[#7a857e]">団体として、まちの様子をシェア</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#c4c9c5] transition group-hover:translate-x-0.5 group-hover:text-[#b0913f]" aria-hidden />
          </Link>
        </section>
      </div>

      {/* 作りかけは掲載管理から続ける */}
      <Link
        href="/organizer/listings"
        className="mt-7 flex items-center justify-center gap-1 rounded-[14px] py-3 text-[13px] font-semibold text-[#3f6250] active:bg-[#eef3ef]"
      >
        作りかけの下書きは「掲載管理」から続けられます
        <ChevronRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
