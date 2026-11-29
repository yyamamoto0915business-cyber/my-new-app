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
const BODY = "text-[#45403a]";

/** 使い方ガイド。タブは ?tab=join|host|store で切りかえる（営業で「お店向け」だけ送れるように） */
export function GuideView({ tab }: { tab: GuideTabId }) {
  const section = GUIDE_SECTIONS[tab];

  const toc = [
    { id: "flow", label: section.stepsTitle },
    { id: "features", label: section.featuresTitle },
    ...(tab === "host" ? [{ id: "games", label: "つくれるゲーム" }] : []),
    ...(tab !== "join" ? [{ id: "plans", label: "料金プラン" }] : []),
    { id: "faq", label: "よくある質問" },
  ];

  // 同じ見出しのものを、最初に出てきた順でまとめる
  const groups = new Map<string, GuideFeature[]>();
  for (const f of section.features) {
    groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  }

  return (
    <div className="min-h-full bg-[#f7f5ef] pb-28 text-[#2c2a28] min-[900px]:pb-20">
      {/* ── 上の帯：タイトル・タブ・この種類のはじめに ── */}
      <header className="relative overflow-hidden" style={{ background: GREEN }}>
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-[0.14]"
          style={{ background: "radial-gradient(circle, #d9bc6e 0%, transparent 70%)" }}
        />
        <div className="relative mx-auto max-w-[1080px] px-4 pb-7 pt-6 tablet:px-8 tablet:pb-9 tablet:pt-9">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#d9bc6e]">HOW TO USE</p>
          <h1 className="mt-1.5 font-serif text-[24px] font-medium leading-snug text-white tablet:text-[30px]">
            MachiGlyphの使い方
          </h1>

          <nav
            aria-label="ガイドの種類"
            className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.08] p-1 tablet:inline-grid"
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
                  className={`flex min-h-[44px] items-center justify-center rounded-xl px-2 text-[14px] font-semibold transition-colors tablet:px-6 ${
                    active ? "bg-[#f6ebc8] text-[#173f2c]" : "text-white/80 hover:text-white"
                  }`}
                >
                  <span className="tablet:hidden">{t.shortLabel}</span>
                  <span className="hidden tablet:inline">{t.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-7 min-[900px]:flex min-[900px]:items-end min-[900px]:justify-between min-[900px]:gap-12">
            <div className="max-w-[600px]">
              <h2 className="font-serif text-[21px] font-medium leading-snug text-white tablet:text-[26px]">
                {section.title}
              </h2>
              <p className="mt-2.5 text-[14px] leading-[1.85] text-white/85 tablet:text-[15px]">{section.lead}</p>
            </div>
            <div className="mt-5 flex flex-col gap-2 tablet:flex-row min-[900px]:mt-0 min-[900px]:shrink-0">
              <Link
                href={section.ctas[0].href}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#d9bc6e] px-6 text-[15px] font-bold text-[#173f2c]"
              >
                {section.ctas[0].label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href={section.ctas[1].href}
                className="flex min-h-[48px] items-center justify-center rounded-xl border border-white/35 px-6 text-[15px] font-semibold text-white"
              >
                {section.ctas[1].label}
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* スマホ・タブレット：ページ内の目次 */}
      <nav aria-label="このページの目次" className="min-[900px]:hidden">
        <ul className="mx-auto flex max-w-[1080px] gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] tablet:px-8">
          {toc.map((item) => (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                className="flex min-h-[36px] items-center rounded-full border border-[#ddd6c4] bg-white px-3.5 text-[13px] font-medium text-[#173f2c]"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mx-auto max-w-[1080px] px-4 tablet:px-8 min-[900px]:mt-10 min-[900px]:grid min-[900px]:grid-cols-[180px_minmax(0,1fr)] min-[900px]:gap-12">
        {/* PC：左の目次 */}
        <aside className="hidden min-[900px]:block">
          <nav
            aria-label="このページの目次"
            className="sticky top-[calc(var(--mg-pc-top-nav-h,52px)+24px)]"
          >
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#9a8a5c]">CONTENTS</p>
            <ul className="mt-3 space-y-0.5 border-l-2 border-[#e6e1d3]">
              {toc.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="-ml-0.5 block border-l-2 border-transparent py-2 pl-4 text-[14px] text-[#45403a] transition-colors hover:border-[#c9a54e] hover:text-[#173f2c]"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
            <Link
              href="/contact"
              className="mt-6 flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-[#2f6b4a]"
            >
              <Mail className="h-4 w-4" aria-hidden />
              お問い合わせ
            </Link>
          </nav>
        </aside>

        <div className="min-w-0">
          {/* ── 流れ ── */}
          <Section id="flow" title={section.stepsTitle} first>
            <ol className="overflow-hidden rounded-2xl border border-[#e6e1d3] bg-white min-[900px]:grid min-[900px]:grid-cols-4">
              {section.steps.map((step, i) => (
                <li
                  key={step.title}
                  className="flex gap-3.5 border-b border-[#efebe0] p-4 last:border-b-0 tablet:p-5 min-[900px]:flex-col min-[900px]:gap-3 min-[900px]:border-b-0 min-[900px]:border-r min-[900px]:last:border-r-0"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#173f2c] font-serif text-[14px] font-semibold text-[#f6ebc8]">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#173f2c]">{step.title}</p>
                    <p className={`mt-1 text-[14px] leading-[1.8] ${BODY}`}>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {/* ── できること（まとまりごと） ── */}
          <Section id="features" title={section.featuresTitle}>
            <div className="space-y-6">
              {[...groups.entries()].map(([group, items]) => (
                <div key={group}>
                  <p className="mb-2.5 text-[13px] font-bold tracking-[0.04em] text-[#9a7a2a]">{group}</p>
                  <ul className="grid gap-2.5 tablet:grid-cols-2 tablet:gap-3">
                    {items.map((f) => (
                      <FeatureCard key={f.title} feature={f} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          {tab === "host" ? <GameTypes /> : null}
          {tab !== "join" ? <Plans compact={tab === "store"} /> : null}

          {/* ── よくある質問 ── */}
          <Section id="faq" title="よくある質問">
            <div className="divide-y divide-[#eee9dc] overflow-hidden rounded-2xl border border-[#e6e1d3] bg-white">
              {section.faqs.map((faq) => (
                <details key={faq.q} className="group">
                  <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-3 tablet:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef3ef] text-[12px] font-bold text-[#173f2c]">
                      Q
                    </span>
                    <span className="flex-1 text-[15px] font-semibold leading-snug text-[#2c2a28]">{faq.q}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <p className={`px-4 pb-4 pl-[52px] text-[14px] leading-[1.85] tablet:px-5 tablet:pl-[56px] ${BODY}`}>
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </Section>

          {/* ── お問い合わせ ── */}
          <section className="mt-8 flex flex-col items-start gap-3 rounded-2xl border border-[#e6e1d3] bg-white p-5 tablet:flex-row tablet:items-center tablet:justify-between">
            <div>
              <p className="text-[15px] font-bold text-[#173f2c]">わからないことがあれば</p>
              <p className={`mt-1 text-[14px] leading-relaxed ${BODY}`}>
                使い方のご質問や掲載のご相談は、お気軽にどうぞ。
              </p>
            </div>
            <Link
              href="/contact"
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#d9d3c2] px-4 text-[14px] font-semibold text-[#173f2c]"
            >
              <Mail className="h-4 w-4" aria-hidden />
              お問い合わせ
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}

function Section({
  id,
  title,
  first = false,
  children,
}: {
  id: string;
  title: string;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-[calc(var(--mg-pc-top-nav-h,52px)+16px)] ${first ? "mt-2 min-[900px]:mt-0" : "mt-10 tablet:mt-12"}`}
    >
      <h3 className="mb-3.5 flex items-center gap-2.5 font-serif text-[19px] font-semibold text-[#173f2c] tablet:text-[21px]">
        <span aria-hidden className="h-5 w-1 rounded-full bg-[#c9a54e]" />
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
      className={`rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
        free ? "bg-[#e4efe7] text-[#2a6143]" : "bg-[#f6ebc8] text-[#6e5312]"
      }`}
    >
      {plan}
    </span>
  );
}

function FeatureCard({ feature }: { feature: GuideFeature }) {
  const { Icon, title, text, plan, href, linkLabel } = feature;
  return (
    <li className="flex gap-3.5 rounded-2xl border border-[#e6e1d3] bg-white p-4 tablet:p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef3ef] text-[#173f2c]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[15px] font-bold text-[#173f2c]">{title}</p>
          {plan ? <PlanBadge plan={plan} /> : null}
        </div>
        <p className={`mt-1.5 text-[14px] leading-[1.8] ${BODY}`}>{text}</p>
        {href && linkLabel ? (
          <Link
            href={href}
            className="mt-1.5 inline-flex min-h-[36px] items-center gap-1 text-[14px] font-semibold text-[#2f6b4a]"
          >
            {linkLabel}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function GameTypes() {
  const types = ORGANIZER_GAME_TYPES.filter((t) => t.available);
  return (
    <Section id="games" title={`つくれるゲーム（${types.length}種類）`}>
      <p className={`-mt-1 mb-3 text-[14px] leading-relaxed ${BODY}`}>
        参加する人は、スマホで会場のQRを読むだけで始められます。
      </p>
      <ul className="grid grid-cols-1 gap-2 tablet:grid-cols-2 min-[1100px]:grid-cols-3">
        {types.map((t) => (
          <li key={t.id} className="rounded-xl border border-[#e6e1d3] bg-white px-4 py-3">
            <p className="text-[14.5px] font-bold text-[#173f2c]">{t.label}</p>
            <p className={`mt-0.5 text-[13px] leading-relaxed ${BODY}`}>{t.description}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Plans({ compact = false }: { compact?: boolean }) {
  const plans = compact
    ? ORGANIZER_CATALOG_PLANS.filter((p) => p.id === "free" || p.id === "standard")
    : ORGANIZER_CATALOG_PLANS;
  return (
    <Section id="plans" title="料金プラン">
      <ul className="grid gap-3 tablet:grid-cols-2">
        {plans.map((p) => (
          <li
            key={p.id}
            className={`relative flex flex-col rounded-2xl border bg-white p-5 ${
              p.recommended ? "border-[#c9a54e] ring-1 ring-[#c9a54e]" : "border-[#e6e1d3]"
            }`}
          >
            {p.recommended ? (
              <span className="absolute -top-2.5 right-4 rounded-full bg-[#c9a54e] px-2.5 py-0.5 text-[11px] font-bold text-white">
                おすすめ
              </span>
            ) : null}
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[14px] font-bold tracking-[0.08em] text-[#173f2c]">{p.name}</p>
              <p className="font-serif text-[20px] font-semibold text-[#173f2c]">{p.priceLabel}</p>
            </div>
            <p className="mt-1 text-[13px] font-semibold text-[#9a7a2a]">{p.tagline}</p>
            <p className={`mt-2 text-[14px] leading-[1.75] ${BODY}`}>{p.description}</p>
            {p.includesLabel ? (
              <p className="mt-3 text-[12px] font-semibold text-[#7a756c]">{p.includesLabel}</p>
            ) : null}
            <ul className={`${p.includesLabel ? "mt-1.5" : "mt-3"} space-y-1.5`}>
              {p.features.map((feat) => (
                <li key={feat} className="flex gap-2 text-[14px] leading-relaxed text-[#2c2a28]">
                  <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#c9a54e]" />
                  {feat}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[13px] leading-relaxed text-[#6b665e]">
        参加費・売上の受け取りには、プランとは別に売上受取の設定（Stripe）が必要です。
      </p>
    </Section>
  );
}
