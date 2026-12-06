"use client";

/**
 * iPhone アプリで、売上受取設定を Stripe の iPhone 用の部品で入力する（native-plugins/stripe-connect-onboarding）。
 * 部品が入る前のアプリ（1.0.2 (6) 以前）では使えないので、呼ぶ側は Stripe の画面で入力する。
 */
type StripeConnectOnboardingPlugin = {
  open(options: { publishableKey: string; sessionUrl: string; title?: string }): Promise<{
    loadFailed?: boolean;
    message?: string;
  }>;
};

async function loadPlugin(): Promise<StripeConnectOnboardingPlugin | null> {
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("StripeConnectOnboarding")) return null;
  return registerPlugin<StripeConnectOnboardingPlugin>("StripeConnectOnboarding");
}

/** このアプリで、アプリの中の入力が使えるか */
export async function canUseNativeConnectOnboarding(): Promise<boolean> {
  try {
    return (await loadPlugin()) !== null;
  } catch {
    return false;
  }
}

/**
 * アプリの中で入力の画面を開き、閉じるまで待つ。
 * 戻り値：closed＝入力を閉じた（読み直す）、failed＝開けなかった（Stripe の画面へ切りかえる）
 */
export async function openNativeConnectOnboarding(publishableKey: string): Promise<"closed" | "failed"> {
  try {
    const plugin = await loadPlugin();
    if (!plugin) return "failed";
    const res = await plugin.open({
      publishableKey,
      sessionUrl: new URL("/api/connect/account-session", window.location.origin).toString(),
      title: "受取設定の入力",
    });
    return res.loadFailed ? "failed" : "closed";
  } catch {
    return "failed";
  }
}
