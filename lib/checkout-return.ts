import { isIosAppUserAgent } from "@/lib/native/app-shell";

/**
 * Stripe の支払い画面の戻り先。iPhone アプリから始めた支払いは、アプリの中の小さいブラウザで開くので、
 * 戻り先は /checkout/return（アプリへ戻すページ）を通す。ブラウザから始めたときは、そのまま。
 * {CHECKOUT_SESSION_ID} は Stripe が置きかえるので、そのまま残す。
 */
export function checkoutReturnUrl(request: Request, appUrl: string, path: string): string {
  if (!isIosAppUserAgent(request.headers.get("user-agent"))) return `${appUrl}${path}`;
  const to = encodeURIComponent(path).replace(/%7BCHECKOUT_SESSION_ID%7D/g, "{CHECKOUT_SESSION_ID}");
  return `${appUrl}/checkout/return?to=${to}`;
}
