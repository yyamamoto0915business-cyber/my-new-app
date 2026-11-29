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

/** 使い方ガイド。タブは ?tab=join|host|store で切りかえる（営業で「お店向け」だけ送れるように） */
export function GuideView({ tab }: { tab: GuideTabId }) {
  const section = GUIDE_SECTIONS[tab];

  return (
    <div className="min-h-full bg-[#f7f5ef] pb-28 text-[#2c2a28] min-[900px]:pb-16">
      {/* ── 上の帯 ── */}
      <header className="relative overflow-hidden" style={{ background: GREEN }}>
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-[0.12]"
          style={{ background: "radial-gradient(circle, #d9bc6e 0%, transparent 70%)" }}
        />
        <div className="relative mx-auto max-w-[1080px] px-4 pb-5 pt-7 tablet:px-8 tablet:pb-6 tablet:pt-10 min-[900px]:pt-12">
          <p className="text-[10px] font-semibold tracking-[0.22em] text-[#d9bc6e]">HOW TO USE</p>
          <h1 className="mt-2 font-serif text-[24px] font-medium leading-snug text-white tablet:text-[30px]">
            MachiGlyphの使い方
          </h1>
          <p className="mt-2 max-w-[560px] text-[13px] leading-relaxed text-white/75 tablet:text-[14px]">
            まちのイベント・お店・ゲームを、ひとつのアプリで。さがす人にも、ひらく人にも。
          </p>

          {/* タブ */}
          <nav
            aria-label="ガイドの種類"
            className="mt-6 grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.08] p-1 tablet:inline-grid tablet:w-auto"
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
                  className={`flex min-h-[40px] items-center justify-center rounded-xl px-2 text-[13px] font-semibold transition-colors tablet:px-5 ${
                    active ? "bg-[#f6ebc8] text-[#173f2c]" : "text-white/75 hover:text-white"
                  }`}
                >
                  <span className="tablet:hidden">{t.shortLabel}</span>
                  <span className="hidden tablet:inline">{t.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1080px] px-4 tablet:px-8">
        {/* ── この種類のはじめに ── */}
        <section className="mt-6 rounded-2xl border border-[#e6e1d3] bg-white p-5 tablet:mt-8 tablet:p-7 min-[900px]:flex min-[900px]:items-end min-[900px]:justify-between min-[900px]:gap-10">
          <div className="max-w-[620px]">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#b08a2e]">{section.kicker}</p>
            <h2 className="mt-1.5 font-serif text-[20px] font-medium leading-snug text-[#173f2c] tablet:text-[24px]">
              {section.title}
            </h2>
            <p className="mt-2 text-[13px] leading-[1.8] text-[#5f5b55] tablet:text-[14px]">{section.lead}</p>
          </div>
          <div className="mt-4 flex flex-col gap-2 tablet:flex-row min-[900px]:mt-0 min-[900px]:shrink-0">
            <Link
              href={section.ctas[0].href}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-5 text-[14px] font-semibold text-white"
              style={{ background: GREEN }}
            >
              {section.ctas[0].label}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href={section.ctas[1].href}
              className="flex min-h-[46px] items-center justify-center rounded-xl border border-[#d9d3c2] bg-white px-5 text-[14px] font-semibold text-[#173f2c]"
            >
              {section.ctas[1].label}
            </Link>
          </div>
        </section>

        {/* ── 流れ ── */}
        <section className="mt-8 tablet:mt-10">
          <SectionTitle>{section.stepsTitle}</SectionTitle>
          <ol className="mt-3 grid gap-2.5 tablet:grid-cols-2 tablet:gap-3 min-[900px]:grid-cols-4">
            {section.steps.map((step, i) => (
              <li
                key={step.title}
                className="flex gap-3 rounded-2xl border border-[#e6e1d3] bg-white p-4 min-[900px]:flex-col min-[900px]:gap-2 min-[900px]:p-5"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f6ebc8] font-serif text-[13px] font-semibold text-[#173f2c]">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#173f2c]">{step.title}</p>
                  <p className="mt-1 text-[12.5px] leading-[1.75] text-[#5f5b55]">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── できること ── */}
        <section className="mt-8 tablet:mt-10">
          <SectionTitle>{section.featuresTitle}</SectionTitle>
          <ul className="mt-3 grid gap-2.5 tablet:grid-cols-2 tablet:gap-3 min-[900px]:grid-cols-3">
            {section.features.map((f) => (
              <FeatureCard key={f.title} feature={f} />
            ))}
          </ul>
        </section>

        {tab === "host" ? (
          <>
            <GameTypes />
            <Plans />
          </>
        ) : null}

        {tab === "store" ? <Plans compact /> : null}

        {/* ── よくある質問 ── */}
        <section className="mt-8 tablet:mt-10">
          <SectionTitle>よくある質問</SectionTitle>
          <div className="mt-3 divide-y divide-[#eee9dc] overflow-hidden rounded-2xl border border-[#e6e1d3] bg-white">
            {section.faqs.map((faq) => (
              <details key={faq.q} className="group">
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-3 tablet:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef3ef] text-[11px] font-bold text-[#173f2c]">
                    Q
                  </span>
                  <span className="flex-1 text-[14px] font-medium leading-snug">{faq.q}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="px-4 pb-4 pl-[52px] text-[13px] leading-[1.8] text-[#5f5b55] tablet:px-5 tablet:pl-[56px]">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* ── お問い合わせ ── */}
        <section className="mt-8 flex flex-col items-start gap-3 rounded-2xl border border-[#e6e1d3] bg-white p-5 tablet:mt-10 tablet:flex-row tablet:items-center tablet:justify-between">
          <div>
            <p className="text-[14px] font-semibold text-[#173f2c]">わからないことがあれば</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f5b55]">
              使い方のご質問や掲載のご相談は、お気軽にどうぞ。
            </p>
          </div>
          <Link
            href="/contact"
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#d9d3c2] px-4 text-[13px] font-semibold text-[#173f2c]"
          >
            <Mail className="h-4 w-4" aria-hidden />
            お問い合わせ
          </Link>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#173f2c] tablet:text-[16px]">
      <span aria-hidden className="h-4 w-1 rounded-full bg-[#c9a54e]" />
      {children}
    </h3>
  );
}

function PlanBadge({ plan }: { plan: string }) {
  const free = plan.startsWith("FREE");
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
        free ? "bg-[#eef3ef] text-[#2f6b4a]" : "bg-[#f6ebc8] text-[#7a5d16]"
      }`}
    >
      {plan}
    </span>
  );
}

function FeatureCard({ feature }: { feature: GuideFeature }) {
  const { Icon, title, text, plan, href, linkLabel } = feature;
  return (
    <li className="flex gap-3 rounded-2xl border border-[#e6e1d3] bg-white p-4 tablet:flex-col tablet:gap-2.5 tablet:p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef3ef] text-[#173f2c]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[14px] font-semibold text-[#173f2c]">{title}</p>
          {plan ? <PlanBadge plan={plan} /> : null}
        </div>
        <p className="mt-1 text-[12.5px] leading-[1.75] text-[#5f5b55]">{text}</p>
        {href && linkLabel ? (
          <Link
            href={href}
            className="mt-2 inline-flex min-h-[32px] items-center gap-1 text-[12.5px] font-semibold text-[#2f6b4a]"
          >
            {linkLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function GameTypes() {
  const types = ORGANIZER_GAME_TYPES.filter((t) => t.available);
  return (
    <section className="mt-8 tablet:mt-10">
      <SectionTitle>つくれるゲーム（{types.length}種類）</SectionTitle>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5f5b55]">
        参加する人は、スマホで会場のQRを読むだけで始められます。
      </p>
      <ul className="mt-3 grid grid-cols-1 gap-2 tablet:grid-cols-2 min-[900px]:grid-cols-3">
        {types.map((t) => (
          <li key={t.id} className="rounded-xl border border-[#e6e1d3] bg-white px-4 py-3">
            <p className="text-[13.5px] font-semibold text-[#173f2c]">{t.label}</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#6b6762]">{t.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Plans({ compact = false }: { compact?: boolean }) {
  const plans = compact
    ? ORGANIZER_CATALOG_PLANS.filter((p) => p.id === "free" || p.id === "standard")
    : ORGANIZER_CATALOG_PLANS;
  return (
    <section className="mt-8 tablet:mt-10">
      <SectionTitle>料金プラン</SectionTitle>
      <ul
        className={`mt-3 grid gap-2.5 tablet:grid-cols-2 tablet:gap-3 ${
          compact ? "" : "min-[900px]:grid-cols-4"
        }`}
      >
        {plans.map((p) => (
          <li
            key={p.id}
            className={`relative flex flex-col rounded-2xl border bg-white p-4 tablet:p-5 ${
              p.recommended ? "border-[#c9a54e] ring-1 ring-[#c9a54e]" : "border-[#e6e1d3]"
            }`}
          >
            {p.recommended ? (
              <span className="absolute -top-2.5 right-4 rounded-full bg-[#c9a54e] px-2.5 py-0.5 text-[10px] font-bold text-white">
                おすすめ
              </span>
            ) : null}
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[13px] font-bold tracking-[0.08em] text-[#173f2c]">{p.name}</p>
              <p className="font-serif text-[18px] font-semibold text-[#173f2c]">{p.priceLabel}</p>
            </div>
            <p className="mt-1 text-[12px] font-medium text-[#b08a2e]">{p.tagline}</p>
            <p className="mt-2 text-[12.5px] leading-[1.7] text-[#5f5b55]">{p.description}</p>
            {p.includesLabel ? (
              <p className="mt-3 text-[11px] font-semibold text-[#8a857c]">{p.includesLabel}</p>
            ) : null}
            <ul className={`${p.includesLabel ? "mt-1" : "mt-3"} space-y-1`}>
              {p.features.map((feat) => (
                <li key={feat} className="flex gap-2 text-[12.5px] leading-relaxed">
                  <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#c9a54e]" />
                  {feat}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11.5px] leading-relaxed text-[#8a857c]">
        参加費・売上の受け取りには、プランとは別に売上受取の設定（Stripe）が必要です。
      </p>
    </section>
  );
}
