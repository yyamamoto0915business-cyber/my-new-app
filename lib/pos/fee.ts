import type { OrganizerPlanTier } from "@/lib/billing";

/**
 * レジ・当日販売（スマホ払い・タッチ決済）の手数料（2026-12-11 から）
 * - お金は MachiGlyph の Stripe で受けて主催者へ送る形（transfer_data）なので、Stripe の決済手数料は MachiGlyph が払う。
 *   その分を主催者の受け取りから引く。
 * - FREE：Stripe の決済手数料 3.6% ＋ MachiGlyph 1% ＝ 4.6%
 * - STANDARD・GAME・TEAM：Stripe の決済手数料 3.6% だけ（MachiGlyph の手数料は 0%）
 * - 現金の会計には手数料はかからない
 * 率は千分率（36 = 3.6%）で持って、小数の誤差を出さない。
 */
export const POS_STRIPE_FEE_PERMILLE = 36;
export const POS_FREE_PLAN_EXTRA_PERMILLE = 10;

export function posFeePermilleForTier(tier: OrganizerPlanTier): number {
  return tier === "free" ? POS_STRIPE_FEE_PERMILLE + POS_FREE_PLAN_EXTRA_PERMILLE : POS_STRIPE_FEE_PERMILLE;
}

/**
 * オンライン決済の手数料（円・四捨五入）。主催者の受け取りから引く。
 * permille を渡さないときは、高いほう（FREE の率）で計算する
 */
export function calcPosPlatformFeeYen(
  totalYen: number,
  permille: number = POS_STRIPE_FEE_PERMILLE + POS_FREE_PLAN_EXTRA_PERMILLE
): number {
  if (totalYen <= 0) return 0;
  return Math.round((totalYen * permille) / 1000);
}

export function calcPosOrganizerNetYen(totalYen: number, feeYen?: number): number {
  const fee = feeYen ?? calcPosPlatformFeeYen(totalYen);
  return Math.max(0, totalYen - fee);
}
