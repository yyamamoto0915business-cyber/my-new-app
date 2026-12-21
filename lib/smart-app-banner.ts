import type { Metadata } from "next";

/**
 * Safari の上に出る「まちのは 開く／入手」のバナー。
 * 見に来た人向けのページ（ホーム・イベント・お店・キッチンカー・主催者）にだけ付ける。
 * 支払い・ログイン・QR のゲームには付けない（途中でアプリへ移ると中断するため）。
 */
export function smartAppBanner(path?: string): Pick<Metadata, "itunes"> {
  const appId = process.env.APPLE_APP_APPLE_ID?.trim();
  if (!appId || !/^\d+$/.test(appId)) return {};
  // 「開く」で見ていた画面をアプリでそのまま開く（NativeAppBridge が受け取る）
  return path ? { itunes: { appId, appArgument: `https://www.machiglyph.jp${path}` } } : { itunes: { appId } };
}
