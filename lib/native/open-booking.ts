"use client";

import type { MouseEvent } from "react";
import { isIosAppShell } from "@/lib/native/app-shell";

/**
 * 外の予約ページ（じゃらんなど）へのリンクを押したとき。
 * iPhone アプリでは、Safari に移らずアプリの中の小さいブラウザで開く（「完了」でお店のページに戻れる）。
 * ブラウザでは何もしない（リンクのとおり新しいタブで開く）。
 */
export function openBookingInApp(e: MouseEvent<HTMLAnchorElement>, url: string): void {
  if (!isIosAppShell()) return;
  e.preventDefault();
  void (async () => {
    try {
      const { Capacitor } = await import("@capacitor/core");
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser")) {
        const { Browser } = await import("@capacitor/browser");
        await Browser.open({ url, presentationStyle: "popover" });
        return;
      }
    } catch {
      /* 開けなければ下で開く */
    }
    window.open(url, "_blank", "noopener");
  })();
}
