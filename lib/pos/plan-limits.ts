import type { OrganizerPlanTier } from "@/lib/billing";

/** FREE プランで登録できるレジの商品の数（STANDARD 以上は無制限） */
export const FREE_POS_PRODUCT_LIMIT = 10;

/** レジに登録できる商品の上限。null は無制限 */
export function posProductLimitForTier(tier: OrganizerPlanTier): number | null {
  return tier === "free" ? FREE_POS_PRODUCT_LIMIT : null;
}

export const POS_PRODUCT_LIMIT_MESSAGE = `FREE プランで登録できる商品は ${FREE_POS_PRODUCT_LIMIT} 個までです。STANDARD プランにすると、いくつでも登録できます。`;
