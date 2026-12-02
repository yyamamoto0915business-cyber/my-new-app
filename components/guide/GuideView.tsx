import Link from "next/link";
import { ArrowRight, ChevronDown, Mail } from "lucide-react";
import { ORGANIZER_CATALOG_PLANS } from "@/lib/organizer-plans";
import { StepsSliderDots } from "@/components/guide/StepsSliderDots";
import { ORGANIZER_GAME_TYPES } from "@/lib/organizer/game-types";
import {
  GUIDE_SECTIONS,
  GUIDE_TABS,
  type GuideFeature,
  type GuideTabId,
} from "@/components/guide/guide-content";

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
export function GuideView({
  tab,
  basePath = "/guide",
  defaultTab = "join",
}: {
  tab: GuideTabId;
  /** 主催者の画面の中で出すときは /organizer/guide（帯とナビを変えないため） */
  basePath?: string;
  /** ?tab なしで開くタブ */
  defaultTab?: GuideTabId;
}) {
  // 主催者の画面の中では上に別のメニューがあるので、タブを貼り付けない（下に潜ってしまうため）
  const stickyTabs = basePath === "/guide";
  const section = GUIDE_SECTIONS[tab];

  // 同じ見出しのものを、最初に出てきた順でまとめる
  const groups = new Map<string, GuideFeature[]>();
  for (const f of section.features) {
    groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  }

  return (
    // relative z-[1]：サイト全体の模様（body::before）を文字の上に重ねない
    <div className="relative z-[1] min-h-full bg-[#f4f3ef] pb-28 text-[#1f1d1a] min-[900px]:pb-14">
      {/* ── タブ（上に貼り付けて、スクロールしても切りかえられる） ── */}
      <nav
        aria-label="ガイドの種類"
        className={`${stickyTabs ? "sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-20" : ""} border-b border-[#e6e1d3] bg-[#f4f3ef]/95 backdrop-blur min-[900px]:top-[var(--mg-pc-top-nav-h,52px)]`}
      >
        <div className="mx-auto grid max-w-[1120px] grid-cols-3 gap-1.5 px-4 py-2 tablet:px-8 min-[900px]:max-w-[640px]">
          {GUIDE_TABS.map((t) => {
            const active = t.id === tab;
            return (
              <Link
                key={t.id}
                href={t.id === defaultTab ? basePath : `${basePath}?tab=${t.id}`}
                scroll={false}
                replace
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[40px] items-center justify-center rounded-full px-2 text-[14px] font-bold transition-colors ${
                  active ? "bg-[#173f2c] text-white" : "border border-[#e0dbcd] bg-white text-[#3a3631]"
                }`}
              >
                <span className="tablet:hidden">{t.shortLabel}</span>
                <span className="hidden tablet:inline">{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="mx-auto max-w-[1120px] px-4 tablet:px-8">
        {/* ── この種類のはじめに（明るい色で、見出し1行・ボタン1つ） ── */}
        <header className="pt-5">
          <p className="text-[12px] font-bold tracking-[0.12em] text-[#9a7a2a]">使い方ガイド</p>
          <h1 className="mt-1 font-serif text-[22px] font-semibold leading-snug text-[#173f2c] tablet:text-[26px]">
            {section.title}
          </h1>
          <p className={`mt-1.5 text-[14.5px] leading-[1.75] ${BODY}`}>{section.lead}</p>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              href={section.ctas[0].href}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-[#173f2c] px-5 text-[14.5px] font-bold text-white"
            >
              {section.ctas[0].label}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
            <Link
              href={section.ctas[1].href}
              className="inline-flex min-h-[40px] items-center text-[14px] font-semibold text-[#2f6b4a] underline underline-offset-4"
            >
              {section.ctas[1].label}
            </Link>
          </div>
        </header>

        {/* ── はじめかた：番号・ひとこと・本物の画面（スマホは縦、広い画面は横に並べる） ── */}
        <Section title={section.stepsTitle}>
          {/* スマホは横にスライド（縦に積むと長くなるため）。広い画面は4つ横並び */}
          <ol id={`guide-steps-${tab}`} className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden tablet:mx-0 tablet:grid tablet:grid-cols-2 tablet:overflow-visible tablet:px-0 min-[900px]:grid-cols-4">
            {section.steps.map((step, i) => (
              <li key={step.title} className={`w-[78%] shrink-0 snap-start overflow-hidden ${CARD} tablet:w-auto`}>
                <StepBody href={step.href}>
                {step.image ? (
                  // スマホの形（黒い縁・角丸）を大きく置き、下はカードの端で切る。ひと目でスマホの画面とわかるように
                  <div className="relative h-[210px] w-full shrink-0 overflow-hidden border-b border-[#ece7da] bg-gradient-to-b from-[#eef3ee] to-[#e4ebe4] min-[900px]:h-[230px]">
                    <div className="absolute left-1/2 top-4 h-[400px] w-[184px] -translate-x-1/2 overflow-hidden rounded-[28px] border-[5px] border-[#232a25] bg-white shadow-[0_10px_24px_rgba(23,63,44,0.22)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={step.image}
                        alt={`${step.title}の画面`}
                        loading="lazy"
                        className="absolute left-0 block w-full max-w-none"
                        // 大事なところが見えるよう、画面を少しスクロールした位置から見せる（高さに対する割合）
                        style={{ top: 0, height: "auto", transform: `translateY(-${(step.imageTop ?? 0) * 100}%)` }}
                      />
                    </div>
                  </div>
                ) : null}
                <div className="min-w-0 px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#173f2c] font-serif text-[13px] font-semibold text-[#f6ebc8]">
                      {i + 1}
                    </span>
                    <p className={`text-[16px] font-bold ${INK}`}>{step.title}</p>
                    {step.href ? <span className="ml-auto text-[12.5px] font-bold text-[#2f6b4a]">開く ›</span> : null}
                  </div>
                  <p className={`mt-1 text-[14px] leading-[1.65] ${BODY}`}>{step.text}</p>
                </div>
                </StepBody>
              </li>
            ))}
          </ol>
          <div className="mt-1 flex items-center justify-between text-[11.5px] text-[#8a857c]">
            <StepsSliderDots targetId={`guide-steps-${tab}`} count={section.steps.length} />
            {section.steps.some((st) => st.image) ? <span className="tablet:ml-auto">画面は見本です</span> : null}
          </div>
        </Section>

        {/* ── できること：アイコンと名前のタイル。押すと説明が開く ── */}
        <Section title={section.featuresTitle}>
          {/* 最初の6つだけ出し、残りは押すと開く（長くならないように） */}
          <FeatureTiles groups={[...groups.entries()]} />
        </Section>

        {tab === "host" ? <GameTypes /> : null}
        {tab !== "join" ? <Plans compact={tab === "store"} /> : null}

        {/* ── よくある質問（PC は2列） ── */}
        <Section title="よくある質問">
          <div className="grid gap-2 min-[900px]:grid-cols-2 min-[900px]:items-start">
            {section.faqs.slice(0, 3).map((faq) => (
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
          {section.faqs.length > 3 ? (
            <details className="group/more mt-2">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-center gap-1 rounded-full border border-[#e0dbcd] bg-white text-[13.5px] font-bold text-[#2f6b4a] [&::-webkit-details-marker]:hidden">
                ほかの質問を見る（{section.faqs.length - 3}）
                <ChevronDown className="h-4 w-4 transition-transform group-open/more:rotate-180" aria-hidden />
              </summary>
              <div className="mt-2 grid gap-2 min-[900px]:grid-cols-2 min-[900px]:items-start">
                {section.faqs.slice(3).map((faq) => (
                  <details key={faq.q} className={`group ${CARD}`}>
                    <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                      <span className="text-[13px] font-bold text-[#c9a54e]">Q</span>
                      <span className="flex-1 text-[14.5px] font-semibold leading-snug">{faq.q}</span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className={`px-4 pb-4 pl-[38px] text-[14px] leading-[1.8] ${BODY}`}>{faq.a}</p>
                  </details>
                ))}
              </div>
            </details>
          ) : null}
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

/** はじめかたの1枚。リンクがあれば、押すとその画面へ（できることと重ねないため、リンクはここに持たせる） */
function StepBody({ href, children }: { href?: string; children: React.ReactNode }) {
  const cls = "flex h-full flex-col";
  return href ? (
    <Link href={href} className={`${cls} active:bg-[#f7f5ef]`}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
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

/** できること：最初の6つだけ出し、残りは「ほかにもできること」で開く。まとまりの見出しは小さく */
function FeatureTiles({ groups }: { groups: [string, GuideFeature[]][] }) {
  const all = groups.flatMap(([group, items], gi) => items.map((f) => ({ f, accent: ACCENTS[gi % ACCENTS.length], group })));
  const first = all.slice(0, 6);
  const rest = all.slice(6);
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 tablet:grid-cols-3 min-[900px]:grid-cols-4">
        {first.map(({ f, accent }) => (
          <FeatureTile key={f.title} feature={f} accent={accent} />
        ))}
      </ul>
      {rest.length > 0 ? (
        <details className="group/more mt-2">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-center gap-1 rounded-full border border-[#e0dbcd] bg-white text-[13.5px] font-bold text-[#2f6b4a] [&::-webkit-details-marker]:hidden">
            ほかにもできること（{rest.length}）
            <ChevronDown className="h-4 w-4 transition-transform group-open/more:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-2 grid grid-cols-2 gap-2 tablet:grid-cols-3 min-[900px]:grid-cols-4">
            {rest.map(({ f, accent }) => (
              <FeatureTile key={f.title} feature={f} accent={accent} />
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function FeatureTile({ feature, accent }: { feature: GuideFeature; accent: Accent }) {
  const { Icon, title, text, plan, href, linkLabel } = feature;
  // 「FREE〜」はほとんど全部につくので出さない。有料のものだけ札をつける
  const paid = plan && !plan.startsWith("FREE") ? plan.replace("〜", "") : null;
  return (
    <li className="min-w-0 has-[details[open]]:col-span-2">
      <details className={`group h-full ${CARD}`}>
        <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-2 px-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ background: accent.bg, color: accent.fg }}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block text-[13.5px] font-bold leading-tight ${INK}`}>{title}</span>
            {paid ? (
              <span className="mt-0.5 inline-block rounded-full bg-[#f6ebc8] px-1.5 py-px text-[10.5px] font-bold text-[#6e5312]">{paid}</span>
            ) : null}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#a39e93] transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className={`px-3 pb-3 text-[13.5px] leading-[1.7] ${BODY}`}>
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
      </details>
    </li>
  );
}

function GameTypes() {
  const types = ORGANIZER_GAME_TYPES.filter((t) => t.available);
  return (
    <Section title="つくれるゲーム">
      <details className={`group ${CARD}`}>
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-2.5 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 text-[14.5px] font-semibold leading-snug">
            スタンプラリー・クイズなど{types.length}種類
            <span className="block text-[12.5px] font-normal text-[#6b665e]">参加する人は、会場のQRを読むだけ</span>
          </span>
          <span className="shrink-0 text-[13px] font-bold text-[#2f6b4a]">一覧</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-4 pb-4">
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
        </div>
      </details>
    </Section>
  );
}

function Plans({ compact = false }: { compact?: boolean }) {
  const plans = compact
    ? ORGANIZER_CATALOG_PLANS.filter((p) => p.id === "free" || p.id === "standard")
    : ORGANIZER_CATALOG_PLANS;
  return (
    <Section title="料金">
      <details className={`group ${CARD}`}>
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-2.5 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 text-[14.5px] font-semibold leading-snug">
            まずは無料ではじめられます
            <span className="block text-[12.5px] font-normal text-[#6b665e]">掲載を増やす・レジ・ゲームは有料プランで</span>
          </span>
          <span className="shrink-0 text-[13px] font-bold text-[#2f6b4a]">プランを見る</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-[#8a857c] transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-3 pb-3">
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
        </div>
      </details>
    </Section>
  );
}
