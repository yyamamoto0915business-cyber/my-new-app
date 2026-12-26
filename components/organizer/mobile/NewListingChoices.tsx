import Link from "next/link";
import { ArrowRight, ChevronRight, Footprints, Images, Store } from "lucide-react";
import { LISTING_KIND_META } from "@/components/organizer/mobile/listing-kinds";
import { ORG_SERIF, OrgEyebrow } from "@/components/organizer/mobile/organizer-theme";
import { PlanBadge } from "@/components/organizer/mobile/plan-badge";
import { NewListingDrafts } from "@/components/organizer/mobile/NewListingDrafts";

/**
 * 新しく掲載する。大きいカードは2枚だけ（日にちを決めて載せる＝イベント／ずっと載せる＝お店・教室）。
 * お店・教室はキッチンカーもまとめて1枚。体験・お店・キッチンカーのどれかは作る画面のいちばん上で選ぶ。
 * 募集・ゲーム・みんなの投稿は「ほかに作れるもの」として同じ大きさの小さいタイルで1列に。
 * スマホは大きいカードを縦に2枚、PC は横に2枚（同じ高さ）。
 */

function BigCard({
  href,
  dark,
  en,
  title,
  note,
  noteMore,
  tags,
  mark,
  icon,
}: {
  href: string;
  dark: boolean;
  en: string;
  title: string;
  note: string;
  /** PC だけ note のあとに足す説明 */
  noteMore: string;
  tags: string[];
  /** 右上に薄く透かす明朝の一文字 */
  mark: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`group relative flex h-full min-h-[200px] flex-col overflow-hidden rounded-[24px] p-4 transition duration-300 hover:-translate-y-0.5 active:scale-[0.98] min-[900px]:min-h-[260px] min-[900px]:p-7 ${
        dark
          ? "bg-[radial-gradient(120%_90%_at_100%_0%,#2f6e4c_0%,#1d4a33_45%,#11301f_100%)] text-[#f6ebc8] shadow-[0_10px_28px_-8px_rgba(14,42,29,0.45)] ring-1 ring-inset ring-[#e9d495]/40"
          : "bg-[radial-gradient(120%_90%_at_100%_0%,#fff8e6_0%,#fbf0d6_50%,#f3e2b8_100%)] text-[#173f2c] shadow-[0_10px_28px_-8px_rgba(176,145,63,0.4)] ring-1 ring-inset ring-[#d9bc6e]/60"
      }`}
    >
      {/* 透かしの一文字と、金の細い線 */}
      <span
        className={`pointer-events-none absolute -right-3 -top-6 select-none text-[120px] leading-none min-[900px]:-right-2 min-[900px]:-top-8 min-[900px]:text-[180px] ${dark ? "text-white/[0.06]" : "text-[#b0913f]/[0.12]"}`}
        style={{ fontFamily: ORG_SERIF }}
        aria-hidden
      >
        {mark}
      </span>
      <span className={`pointer-events-none absolute inset-[5px] rounded-[20px] border ${dark ? "border-[#e9d495]/15" : "border-white/70"}`} aria-hidden />

      <span
        className={`absolute right-3.5 top-4 flex h-7 w-7 items-center justify-center rounded-full min-[900px]:hidden ${dark ? "bg-[#f6ebc8] text-[#173f2c]" : "bg-[#173f2c] text-[#f6ebc8]"}`}
        aria-hidden
      >
        <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
      </span>
      <span
        className={`relative flex h-11 w-11 items-center justify-center rounded-full min-[900px]:h-14 min-[900px]:w-14 ${
          dark ? "bg-[#f6ebc8] text-[#b8692a] shadow-[0_4px_12px_rgba(0,0,0,0.25)]" : "bg-white text-[#2f6b4a] shadow-[0_4px_12px_rgba(176,145,63,0.25)]"
        }`}
        aria-hidden
      >
        {icon}
      </span>

      <span className="relative mt-3.5 block min-[900px]:mt-6">
        <span className={`flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.28em] min-[900px]:text-[10.5px] ${dark ? "text-[#e9d495]" : "text-[#a8873a]"}`}>
          <span className={`h-px w-4 ${dark ? "bg-[#e9d495]/70" : "bg-[#b0913f]/70"}`} aria-hidden />
          {en}
        </span>
        <span className={`mt-1 block text-[19px] font-semibold leading-tight tracking-[0.06em] min-[900px]:text-[26px] ${dark ? "text-white" : "text-[#173f2c]"}`} style={{ fontFamily: ORG_SERIF }}>
          {title}
        </span>
        <span className={`mt-1 block text-[11px] min-[900px]:text-[12.5px] ${dark ? "text-[#cfe0d5]" : "text-[#6f7a72]"}`}>
          {note}
          <span className="hidden min-[900px]:inline">・{noteMore}</span>
        </span>
      </span>

      {/* 下の段：何を載せるかを細い文字で並べ、右に小さい矢印 */}
      <span className={`relative mt-auto flex items-center justify-between gap-2 border-t pt-2.5 min-[900px]:mt-6 min-[900px]:pt-4 ${dark ? "border-[#e9d495]/20" : "border-[#d9bc6e]/40"}`}>
        <span className={`flex flex-wrap gap-x-2 text-[10.5px] min-[900px]:gap-x-0 font-medium leading-relaxed tracking-[0.02em] min-[900px]:text-[12px] ${dark ? "text-[#f1e3b8]/90" : "text-[#8a6f2c]"}`}>
          {tags.map((t, i) => (
            <span key={t} className="whitespace-nowrap">
              {i > 0 ? <span className="hidden px-1 opacity-60 min-[900px]:inline">·</span> : null}
              {t}
            </span>
          ))}
        </span>
        <span
          className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full transition duration-300 group-hover:translate-x-0.5 min-[900px]:flex ${
            dark ? "bg-[#f6ebc8] text-[#173f2c]" : "bg-[#173f2c] text-[#f6ebc8]"
          }`}
          aria-hidden
        >
          <ArrowRight className="h-3.5 w-3.5 min-[900px]:h-4 min-[900px]:w-4" strokeWidth={2.4} />
        </span>
      </span>
    </Link>
  );
}

/** ほかに作れるもの：大きいカードと同じ作り（やわらかいグラデーション・内側の細い線・白い丸のアイコン）の小さいボタン */
function MoreButton({ href, icon, color, from, to, ring, en, title, desc, mark, badge }: { href: string; icon: React.ReactNode; color: string; from: string; to: string; ring: string; en: string; title: string; /** 何ができるか。スマホは1つずつ行を分け（言葉の途中で折り返さない）、PC はつなげて1行 */ desc: string[]; /** 右下に薄く透かす明朝の一文字 */ mark: string; badge?: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group relative flex h-full flex-col overflow-hidden rounded-[22px] shadow-[0_8px_22px_-10px_rgba(22,56,40,0.28)] ring-1 ring-inset transition duration-300 hover:-translate-y-0.5 active:scale-[0.97] min-h-[150px] p-3 min-[900px]:min-h-[176px] min-[900px]:p-5"
      style={{ background: `radial-gradient(120% 90% at 100% 0%, ${from} 0%, ${to} 100%)`, ["--tw-ring-color" as string]: ring }}
    >
      <span
        className="pointer-events-none absolute -bottom-5 -right-1 select-none text-[84px] leading-none opacity-[0.10] min-[900px]:-bottom-8 min-[900px]:text-[130px]"
        style={{ fontFamily: ORG_SERIF, color }}
        aria-hidden
      >
        {mark}
      </span>
      <span className="pointer-events-none absolute inset-[4px] rounded-[18px] border border-white/70" aria-hidden />
      <span className="relative flex items-start justify-between">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[0_4px_10px_rgba(22,56,40,0.12)] min-[900px]:h-12 min-[900px]:w-12" style={{ color }} aria-hidden>
          {icon}
        </span>
        <ChevronRight className="h-4 w-4 text-[#173f2c]/30 transition duration-300 group-hover:translate-x-0.5 group-hover:text-[#173f2c]/60" aria-hidden />
      </span>
      <span className="relative mt-auto block pt-3">
        <span className="block text-[9px] font-semibold tracking-[0.24em]" style={{ color }}>
          {en}
        </span>
        <span className="flex items-center gap-1 text-[15px] font-semibold leading-snug tracking-[0.04em] text-[#173f2c] min-[900px]:text-[17px]" style={{ fontFamily: ORG_SERIF }}>
          {title}
          {badge}
        </span>
        <span className="mt-1 block text-[10.5px] leading-[1.45] text-[#5f6b63] min-[900px]:text-[12px]">
          {desc.map((d) => (
            <span key={d} className="block whitespace-nowrap min-[900px]:inline">
              {d}
            </span>
          ))}
        </span>
      </span>
    </Link>
  );
}

export function NewListingChoices() {
  const ev = LISTING_KIND_META.event;
  const vo = LISTING_KIND_META.volunteer;
  return (
    <div className="mx-auto w-full max-w-xl pb-6 tablet:max-w-[820px] min-[900px]:max-w-[960px]">
      <header className="pt-1">
        <OrgEyebrow>NEW LISTING</OrgEyebrow>
        <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[0.06em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
          新しく掲載する
        </h1>
        <p className="mt-1.5 text-[12.5px] text-[#6b776f]">載せたいものを選ぶと、作る画面に進みます。</p>
      </header>

      <NewListingDrafts />

      <section className="mt-6 grid grid-cols-2 gap-2.5 motion-safe:animate-[ms-up_.45s_ease_both] min-[900px]:gap-4" aria-label="載せ方を選ぶ">
        <BigCard
          href="/organizer/events/new"
          dark
          en="EVENT"
          title="イベント"
          note="日にちを決めて載せる"
          noteMore="終わったら自動で下がる"
          tags={["お祭り", "マルシェ", "フリマ", "ライブ"]}
          mark="祭"
          icon={<ev.Icon className="h-5 w-5 min-[900px]:h-7 min-[900px]:w-7" strokeWidth={1.9} />}
        />
        <BigCard
          href="/organizer/stores/new"
          dark={false}
          en="ALWAYS"
          title="お店・教室"
          note="ずっと載せる"
          noteMore="自分のページができる"
          tags={["教室", "お店", "レストラン", "キッチンカー"]}
          mark="店"
          icon={<Store className="h-5 w-5 min-[900px]:h-7 min-[900px]:w-7" strokeWidth={1.9} />}
        />
      </section>

      <section className="mt-8 motion-safe:animate-[ms-up_.45s_.1s_ease_both]">
        <div className="mb-2.5 flex items-center gap-2">
          <OrgEyebrow>MORE</OrgEyebrow>
          <span className="text-[15px] font-semibold tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
            ほかに作れるもの
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 min-[900px]:gap-4">
          <MoreButton
            href="/organizer/games?pick=1"
            icon={<Footprints className="h-5 w-5" strokeWidth={1.9} />}
            color="#6b57b8"
            from="#f7f3ff"
            to="#ebe3fb"
            ring="#d8ccf3"
            en="GAME"
            title="まち歩き"
            desc={["ラリーやクイズ、", "投票などを作る"]}
            mark="歩"
            badge={<PlanBadge feature="games" />}
          />
          <MoreButton
            href="/organizer/recruitments/new"
            icon={<vo.Icon className="h-5 w-5" strokeWidth={1.9} />}
            color={vo.color}
            from="#fff6f8"
            to="#fbe6ec"
            ring="#f1cfd9"
            en="RECRUIT"
            title="募集"
            desc={["スタッフや出店者", "を募集する"]}
            mark="募"
          />
          <MoreButton
            href="/organizer/posts/new"
            icon={<Images className="h-5 w-5" strokeWidth={1.9} />}
            color="#2f8f57"
            from="#f4fbf6"
            to="#e2f2e8"
            ring="#c9e4d3"
            en="POST"
            title="投稿"
            desc={["写真・動画で", "様子を発信する"]}
            mark="写"
          />
        </div>
      </section>

      {/* 作りかけは掲載管理から続ける */}
      <Link
        href="/organizer/listings"
        className="mx-auto mt-6 flex w-fit items-center gap-1 rounded-full px-4 py-2 text-[12px] font-medium text-[#6b776f] transition hover:text-[#173f2c] active:bg-[#eef3ef]"
      >
        作ったものは<span className="font-semibold text-[#2f6b4a]">掲載管理</span>から
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </div>
  );
}
