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

// Capacitor の部品（registerPlugin の戻り値）は、どんな名前でも「アプリの処理」として受けるので、then も持っているように見える。
// そのまま async 関数で返すと、Promise がそれを then で待ってしまい、いつまでも終わらない。必ず箱に入れて返す。
let cached: { plugin: StripeConnectOnboardingPlugin } | null = null;

async function loadPlugin(): Promise<{ plugin: StripeConnectOnboardingPlugin } | null> {
  if (cached) return cached;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("StripeConnectOnboarding")) return null;
  cached = { plugin: registerPlugin<StripeConnectOnboardingPlugin>("StripeConnectOnboarding") };
  return cached;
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
    const loaded = await loadPlugin();
    if (!loaded) return "failed";
    const res = await loaded.plugin.open({
      publishableKey,
      sessionUrl: new URL("/api/connect/account-session", window.location.origin).toString(),
      title: "受取設定の入力",
    });
    return res.loadFailed ? "failed" : "closed";
  } catch {
    return "failed";
  }
}
