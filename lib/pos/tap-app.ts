/** 主催者 iPhone タッチ決済アプリの URL スキーム */
export const POS_TAP_APP_SCHEME = "machiglyph-pos";

export function posTapAppLink(saleId: string): string {
  return `${POS_TAP_APP_SCHEME}://tap?saleId=${encodeURIComponent(saleId)}`;
}

export function getStripeTerminalLocationId(): string | undefined {
  const raw = process.env.STRIPE_TERMINAL_LOCATION_ID?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

export const POS_TAP_PAYMENT_TYPE = "pos_tap";

/** レジのスマホ払い（MachiGlyph の支払い画面・スライドして支払う）の PaymentIntent の印 */
export const POS_WALLET_PAYMENT_TYPE = "pos_wallet";

/** スマホ払いを MachiGlyph の支払い画面で受けるか（Apple Pay のドメイン登録が済んでから有効にする） */
export function posWalletPageEnabled(): boolean {
  return process.env.POS_WALLET_PAGE === "1";
}
