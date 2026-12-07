"use client";

import { useEffect } from "react";

/**
 * iPhone のタッチ決済を、アプリを開いたとき・前に戻ってきたときに前もって準備する（Apple の決まり 1.5・5.6）。
 * アプリの中で、主催者で、売上の受け取りが済んでいるときだけ。Apple の規約の画面はここでは出さない。
 */
export function TapToPayWarmup() {
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (cancelled || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PosTapToPay")) return;
      const { prepareTap } = await import("@/lib/native/pos-tap-to-pay");
      if (!cancelled) await prepareTap({ allowTerms: false });
    };
    void run();
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
