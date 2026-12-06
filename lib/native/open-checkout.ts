"use client";

import { isIosAppShell } from "@/lib/native/app-shell";

/**
 * Stripe の支払い画面を開く。iPhone アプリでは、アプリの中の小さいブラウザで開く（Safari に移ってアプリに戻れなくなるのを防ぐ）。
 * 支払い画面を閉じたら onClosed（なければ、今の画面を読み直す）。ブラウザでは今までどおり画面を移る。
 */
export async function goToCheckout(url: string, onClosed?: () => void): Promise<void> {
  if (isIosAppShell()) {
    try {
      const { Capacitor } = await import("@capacitor/core");
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser")) {
        const { Browser } = await import("@capacitor/browser");
        const startedAt = window.location.pathname + window.location.search;
        const handle = await Browser.addListener("browserFinished", () => {
          void handle.remove();
          // 支払いのあとアプリへ戻るリンクで、もう別の画面に移っていたら何もしない
          if (window.location.pathname + window.location.search !== startedAt) return;
          if (onClosed) onClosed();
          else window.location.reload();
        });
        await Browser.open({ url, presentationStyle: "fullscreen" });
        return;
      }
    } catch {
      /* 開けなければ、今までどおり */
    }
  }
  window.location.href = url;
}
