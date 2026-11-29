import Link from "next/link";
import { ArrowRight, ChevronDown, Mail } from "lucide-react";
import { ORGANIZER_CATALOG_PLANS } from "@/lib/organizer-plans";
import { ORGANIZER_GAME_TYPES } from "@/lib/organizer/game-types";
import {
  GUIDE_SECTIONS,
  GUIDE_TABS,
  type GuideFeature,
  type GuideTabId,
} from "@/components/guide/guide-content";

const GREEN = "#173f2c";
/** 本文の文字色（うすすぎると読みにくいので濃いめ） */
const BODY = "text-[#3a3631]";
/** 項目の名前（緑ではなく黒に近い色にして、本文と見分けやすく） */
const INK = "text-[#1f1d1a]";
/** まとまりごとの色（ひと目で区切りがわかるように） */
const ACCENTS = [
  { fg: "#2f7d4e", bg: "#e6f3ea" },
  { fg: "#b0701c", bg: "#fbf0dc" },
  { fg: "#2f6fa8", bg: "#e6f0fa" },
  { fg: "#b8476b", bg: "#fbe8ee" },
] as const;
type Accent = (typeof ACCENTS)[number];
const CARD = "rounded-2xl border border-[#e3ded2] bg-white shadow-[0_1px_2px_rgba(31,29,26,0.04)]";

/**
 * 使い方ガイド。タブは ?tab=join|host|store で切りかえる（営業で「お店向け」だけ送れるように）。
 * スクロールを減らすため、説明は短く・PC では横に並べる。
 */
export function GuideView({ tab }: { tab: GuideTabId }) {
  const section = GUIDE_SECTIONS[tab];

  // 同じ見出しのものを、最初に出てきた順でまとめる
  const groups = new Map<string, GuideFeature[]>();
  for (const f of section.features) {
    groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  }
  const groupCols = groups.size >= 4 ? "min-[900px]:grid-cols-4" : "min-[900px]:grid-cols-3";

  return (
    // relative z-[1]：サイト全体の模様（body::before）を文字の上に重ねない
    <div className="relative z-[1] min-h-full bg-[#f4f3ef] pb-28 text-[#1f1d1a] min-[900px]:pb-14">
      {/* ── 上の帯：タイトル・タブ・この種類のはじめに ── */}
      <header style={{ background: GREEN }}>
        <div className="mx-auto max-w-[1120px] px-4 pb-6 pt-5 tablet:px-8 min-[900px]:pb-7 min-[900px]:pt-7">
          <div className="min-[900px]:flex min-[900px]:items-center min-[900px]:justify-between min-[900px]:gap-6">
            <h1 className="font-serif text-[20px] font-medium text-white tablet:text-[24px]">
              MachiGlyphの使い方
            </h1>
            <nav
              aria-label="ガイドの種類"
              className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.08] p-1 min-[900px]:mt-0 min-[900px]:inline-grid"
            >
              {GUIDE_TABS.map((t) => {
                const active = t.id === tab;
                return (
                  <Link
                    key={t.id}
                    href={t.id === "join" ? "/guide" : `/guide?tab=${t.id}`}
                    scroll={false}
                    replace
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[42px] items-center justify-center rounded-xl px-2 text-[14px] font-semibold transition-colors tablet:px-5 ${
                      active ? "bg-[#f6ebc8] text-[#173f2c]" : "text-white/80 hover:text-white"
                    }`}
                  >
                    <span className="tablet:hidden">{t.shortLabel}</span>
                    <span className="hidden tablet:inline">{t.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="mt-5 border-t border-white/10 pt-5 min-[900px]:flex min-[900px]:items-center min-[900px]:justify-between min-[900px]:gap-10">
            <div>
              <h2 className="font-serif text-[19px] font-medium leading-snug text-[#f6ebc8] tablet:text-[22px]">
                {section.title}
              </h2>
              <p className="mt-1.5 text-[14px] leading-[1.75] text-white/85">{section.lead}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 min-[900px]:mt-0 min-[900px]:flex min-[900px]:shrink-0">
              <Link
                href={section.ctas[0].href}
                className="flex min-h-[46px] items-center justify-center gap-1 rounded-xl bg-[#d9bc6e] px-3 text-center text-[14px] font-bold leading-tight text-[#173f2c] min-[900px]:px-5"
              >
                {section.ctas[0].label}
                <ArrowRight className="hidden h-4 w-4 shrink-0 tablet:block" aria-hidden />
              </Link>
              <Link
                href={section.ctas[1].href}
                className="flex min-h-[46px] items-center justify-center rounded-xl border border-white/35 px-3 text-center text-[14px] font-semibold leading-tight text-white min-[900px]:px-5"
              >
                {section.ctas[1].label}
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1120px] px-4 tablet:px-8">
        {/* ── 流れ（スマホは2×2、広い画面は横4つ） ── */}
        <Section title={section.stepsTitle}>
          <ol className={`grid grid-cols-2 overflow-hidden ${CARD} tablet:grid-cols-4`}>
            {section.steps.map((step, i) => (
              <li
                key={step.title}
                className="border-[#efebe0] p-3.5 tablet:p-4 [&:nth-child(-n+2)]:border-b [&:nth-child(odd)]:border-r tablet:[&:nth-child(-n+2)]:border-b-0 tablet:[&:not(:last-child)]:border-r"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#173f2c] font-serif text-[12px] font-semibold text-[#f6ebc8]">
                    {i + 1}
                  </span>
                  <p className={`text-[15px] font-bold ${INK}`}>{step.title}</p>
                </div>
                <p className={`mt-1.5 text-[13px] leading-[1.65] tablet:text-[13.5px] ${BODY}`}>{step.text}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* ── できること（まとまりごとに1枚。PC は横に並べる） ── */}
        <Section title={section.featuresTitle}>
          <div className={`grid gap-3 tablet:grid-cols-2 ${groupCols}`}>
            {[...groups.entries()].map(([group, items], gi) => {
              const accent = ACCENTS[gi % ACCENTS.length];
              return (
                <div key={group} className={`${CARD} overflow-hidden`}>
                  <p
                    className="flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-bold"
                    style={{ background: accent.bg, color: accent.fg }}
                  >
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: accent.fg }} />
                    {group}
                  </p>
                  <ul className="divide-y divide-[#f0ece2] px-4 pb-3.5 pt-1">
                    {items.map((f) => (
                      <FeatureRow key={f.title} feature={f} accent={accent} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </Section>

        {tab === "host" ? <GameTypes /> : null}
        {tab !== "join" ? <Plans compact={tab === "store"} /> : null}

        {/* ── よくある質問（PC は2列） ── */}
        <Section title="よくある質問">
          <div className="grid gap-2 min-[900px]:grid-cols-2 min-[900px]:items-start">
            {section.faqs.map((faq) => (
              <details key={faq.q} className={`group ${CARD}`}>
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="text-[13px] font-bold text-[#c9a54e]">Q</span>
                  <span className="flex-1 text-[14.5px] font-semibold leading-snug">{faq.q}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className={`px-4 pb-4 pl-[38px] text-[14px] leading-[1.8] ${BODY}`}>{faq.a}</p>
              </details>
            ))}
          </div>
          <p className={`mt-4 flex flex-wrap items-center gap-x-1 text-[14px] ${BODY}`}>
            解決しないときは
            <Link
              href="/contact"
              className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-[#2f6b4a] underline underline-offset-4"
            >
              <Mail className="h-4 w-4" aria-hidden />
              お問い合わせ
            </Link>
            へ。
          </p>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7 tablet:mt-9">
      <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold text-[#173f2c] tablet:text-[18px]">
        <span aria-hidden className="h-[18px] w-1 rounded-full bg-[#c9a54e]" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function PlanBadge({ plan }: { plan: string }) {
  const free = plan.startsWith("FREE");
  return (
    <span
      className={`shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-bold tracking-wide ${
        free ? "bg-[#e4efe7] text-[#2a6143]" : "bg-[#f6ebc8] text-[#6e5312]"
      }`}
    >
      {plan}
    </span>
  );
}

function FeatureRow({ feature, accent }: { feature: GuideFeature; accent: Accent }) {
  const { Icon, title, text, plan, href, linkLabel } = feature;
  return (
    <li className="flex gap-3 py-3 last:pb-0">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        style={{ background: accent.bg, color: accent.fg }}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <p className={`text-[15px] font-bold ${INK}`}>{title}</p>
          {plan ? <PlanBadge plan={plan} /> : null}
        </div>
        <p className={`mt-0.5 text-[13px] leading-[1.65] ${BODY}`}>
          {text}
          {href && linkLabel ? (
            <>
              {" "}
              <Link href={href} className="whitespace-nowrap font-semibold text-[#2f6b4a] underline underline-offset-2">
                {linkLabel}
              </Link>
            </>
          ) : null}
        </p>
      </div>
    </li>
  );
}

function GameTypes() {
  const types = ORGANIZER_GAME_TYPES.filter((t) => t.available);
  return (
    <Section title={`つくれるゲーム（${types.length}種類）`}>
      <div className={`${CARD} p-4`}>
        <ul className="flex flex-wrap gap-1.5">
          {types.map((t) => (
            <li
              key={t.id}
              title={t.description}
              className="rounded-full bg-[#eef3ef] px-3 py-1.5 text-[13px] font-semibold text-[#173f2c]"
            >
              {t.label}
            </li>
          ))}
        </ul>
        <p className={`mt-3 text-[13px] leading-relaxed ${BODY}`}>
          参加する人は、スマホで会場のQRを読むだけで始められます。
        </p>
      </div>
    </Section>
  );
}

function Plans({ compact = false }: { compact?: boolean }) {
  const plans = compact
    ? ORGANIZER_CATALOG_PLANS.filter((p) => p.id === "free" || p.id === "standard")
    : ORGANIZER_CATALOG_PLANS;
  return (
    <Section title="料金プラン">
      <ul className={`grid grid-cols-2 gap-2.5 ${compact ? "" : "min-[900px]:grid-cols-4"}`}>
        {plans.map((p) => (
          <li
            key={p.id}
            className={`relative rounded-2xl border bg-white p-3.5 tablet:p-4 ${
              p.recommended ? "border-[#c9a54e] ring-1 ring-[#c9a54e]" : "border-[#e6e1d3]"
            }`}
          >
            {p.recommended ? (
              <span className="absolute -top-2.5 right-3 rounded-full bg-[#c9a54e] px-2 py-px text-[10.5px] font-bold text-white">
                おすすめ
              </span>
            ) : null}
            <p className="text-[12.5px] font-bold tracking-[0.08em] text-[#173f2c]">{p.name}</p>
            <p className="mt-0.5 font-serif text-[19px] font-semibold text-[#173f2c]">{p.priceLabel}</p>
            <p className="mt-0.5 text-[12.5px] font-semibold text-[#9a7a2a]">{p.tagline}</p>
            <ul className="mt-2 space-y-1">
              {p.highlights.map((h) => (
                <li key={h} className="flex gap-1.5 text-[13px] leading-snug">
                  <span aria-hidden className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#c9a54e]" />
                  {h}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] leading-relaxed text-[#6b665e]">
        くわしい内容は、主催者登録のあとの「主催者プラン」で見られます。参加費・売上の受け取りには、プランとは別に売上受取の設定（Stripe）が必要です。
      </p>
    </Section>
  );
}
