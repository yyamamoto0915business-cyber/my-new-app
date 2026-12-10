/**
 * 主催者プラン画面の表示用カタログ。
 * 課金が動くのは STANDARD（月額980円）・GAME（月額2,980円）・TEAM（月額5,980円）。
 * 機能の出し分けは lib/billing.ts の canUseOrganizerFeature。
 */
import type { OrganizerPlanTier } from "@/lib/billing";

export const ORGANIZER_CATALOG_PLAN_IDS = ["free", "standard", "game", "team"] as const;

export type OrganizerCatalogPlanId = (typeof ORGANIZER_CATALOG_PLAN_IDS)[number];

export type OrganizerCatalogPlanTone = "free" | "standard" | "game" | "team";

export type OrganizerCatalogPlan = {
  id: OrganizerCatalogPlanId;
  name: string;
  priceLabel: string;
  monthlyPriceLabel: string;
  tagline: string;
  description: string;
  includesLabel: string | null;
  /** カードに常時出す主要機能（3つ） */
  highlights: readonly string[];
  extraFeatures: readonly string[];
  features: readonly string[];
  ctaLabel: string;
  recommended: boolean;
  /** true のとき Web で申し込める（STRIPE_PRICE_ORGANIZER_980 / _GAME_2980 / _TEAM_5980） */
  checkoutEnabled: boolean;
  /** iPhone アプリ（App Store）で申し込めるか。省略時は checkoutEnabled と同じ */
  appleEnabled?: boolean;
  tone: OrganizerCatalogPlanTone;
};

export const ORGANIZER_CATALOG_PLANS: readonly OrganizerCatalogPlan[] = [
  {
    id: "free",
    name: "FREE",
    priceLabel: "¥0",
    monthlyPriceLabel: "月額0円",
    tagline: "はじめての掲載向け",
    description: "イベントやお店を、1件まで公開できる無料プラン。",
    includesLabel: null,
    highlights: ["掲載1件", "申込受付", "レジ"],
    extraFeatures: ["基本的な参加者管理", "レジ・iPhone のタッチ決済（商品10個まで）", "カード・スマホ払いの手数料 4.6%（Stripe の決済手数料 3.6% を含む）"],
    features: [
      "公開中の掲載1件",
      "参加申込受付",
      "基本的な参加者管理",
      "QR受付・参加パス",
      "レジ・iPhone のタッチ決済（商品10個まで）",
      "カード・スマホ払いの手数料 4.6%（Stripe の決済手数料 3.6% を含む）",
      "投稿・アルバム・マップ",
    ],
    ctaLabel: "続ける",
    recommended: false,
    checkoutEnabled: false,
    tone: "free",
  },
  {
    id: "standard",
    name: "STANDARD",
    priceLabel: "¥980 / 月",
    monthlyPriceLabel: "月額980円",
    tagline: "本格的に運営する",
    description: "掲載とレジの商品の数に制限なし。これまでの売上と CSV も。",
    includesLabel: "FREEの機能に加えて",
    highlights: ["掲載無制限", "参加者管理", "レジの商品無制限"],
    extraFeatures: ["これまでの売上・月ごとの合計・CSV", "カード・スマホ払いの手数料は Stripe の 3.6% だけ", "応募者管理", "下書き・過去の活動管理"],
    features: [
      "掲載数無制限",
      "参加者・応募者管理",
      "レジの商品無制限",
      "これまでの売上・月ごとの合計・CSV",
      "カード・スマホ払いの手数料は Stripe の決済手数料 3.6% だけ",
      "下書き・過去の活動管理",
    ],
    ctaLabel: "これに変える",
    recommended: true,
    checkoutEnabled: true,
    tone: "standard",
  },
  {
    id: "game",
    name: "GAME",
    priceLabel: "¥2,980 / 月",
    monthlyPriceLabel: "月額2,980円",
    tagline: "イベントを盛り上げる",
    description: "スタンプラリーやクイズ、謎解きなど、参加型のゲームを作れるプラン。",
    includesLabel: "STANDARDの機能に加えて",
    highlights: ["スタンプラリー", "クイズ", "チェックポイント"],
    extraFeatures: ["景品管理", "ゲーム参加者管理"],
    features: [
      "スタンプラリー",
      "クイズラリー",
      "QRチェックポイント",
      "景品管理",
      "ゲーム参加者管理",
    ],
    ctaLabel: "GAMEをはじめる",
    recommended: false,
    checkoutEnabled: true,
    tone: "game",
  },
  {
    id: "team",
    name: "TEAM",
    priceLabel: "¥5,980 / 月",
    monthlyPriceLabel: "月額5,980円",
    tagline: "複数人で運営する",
    description: "メンバーを招待して、役割を分けて一緒に運営できます。",
    includesLabel: "GAMEの機能に加えて",
    highlights: ["5人までチーム", "招待リンク", "権限設定"],
    extraFeatures: ["チームで当日の受付・レジ"],
    features: [
      "5名までチーム管理",
      "招待リンクでメンバーを追加",
      "メンバーの権限設定（管理者・編集者・スタッフ）",
      "チームで当日の受付・レジ",
    ],
    ctaLabel: "TEAMをはじめる",
    recommended: false,
    checkoutEnabled: true,
    // アプリでは、App Store から TEAM の商品が返ってきたときだけ出す（審査で承認されるまでは出ない。OrganizerPlanPageBody）
    appleEnabled: true,
    tone: "team",
  },
];

export function getOrganizerCatalogPlan(
  id: OrganizerCatalogPlanId
): OrganizerCatalogPlan {
  const plan = ORGANIZER_CATALOG_PLANS.find((p) => p.id === id);
  if (!plan) return ORGANIZER_CATALOG_PLANS[0];
  return plan;
}

/** プランの段階とカタログの ID は同じ値 */
export function getCurrentOrganizerCatalogPlanId(
  tier: OrganizerPlanTier
): OrganizerCatalogPlanId {
  return tier;
}

export function getOrganizerCatalogPlanName(tier: OrganizerPlanTier): string {
  return getOrganizerCatalogPlan(getCurrentOrganizerCatalogPlanId(tier)).name;
}
