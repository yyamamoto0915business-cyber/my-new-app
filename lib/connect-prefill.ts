import type Stripe from "stripe";

/**
 * Stripe の受取設定（Express）で、MachiGlyph から先に入れておける項目。
 * 迷いやすい「事業の説明」を先に入れて、主催者が Stripe の画面で書く欄を減らす。
 */
export const CONNECT_PRODUCT_DESCRIPTION =
  "地域のイベント・マルシェ・お店の、参加費・協賛金・出店料・物販の代金を、MachiGlyph（まちの情報アプリ）を通じてカードで受け取ります。";

export function connectBusinessProfile(input: {
  name?: string | null;
  email?: string | null;
}): Stripe.AccountCreateParams.BusinessProfile {
  const name = input.name?.trim();
  const email = input.email?.trim();
  return {
    ...(name ? { name } : {}),
    product_description: CONNECT_PRODUCT_DESCRIPTION,
    ...(email ? { support_email: email } : {}),
  };
}
