import type { Metadata } from "next";

/**
 * Safari の上に出る「まちのは 開く／入手」のバナー。
 * 見に来た人向けのページ（ホーム・イベント・お店・キッチンカー・主催者）にだけ付ける。
 * 支払い・ログイン・QR のゲームには付けない（途中でアプリへ移ると中断するため）。
 */
export function smartAppBanner(): Pick<Metadata, "itunes"> {
  const appId = process.env.APPLE_APP_APPLE_ID?.trim();
  return appId && /^\d+$/.test(appId) ? { itunes: { appId } } : {};
}
