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
  /** ビルド8から。ビルド7では使えない（呼んでも失敗するだけ） */
  close(): Promise<{ closed?: boolean }>;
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
  let stopWatch: (() => void) | null = null;
  try {
    const loaded = await loadPlugin();
    if (!loaded) return "failed";
    const opening = loaded.plugin.open({
      publishableKey,
      sessionUrl: new URL("/api/connect/account-session", window.location.origin).toString(),
      title: "受取設定の入力",
    });
    stopWatch = watchConnectFinished(() => {
      void loaded.plugin.close().catch(() => {});
    });
    const res = await opening;
    return res.loadFailed ? "failed" : "closed";
  } catch {
    return "failed";
  } finally {
    stopWatch?.();
  }
}

type ConnectState = { charges: boolean; submitted: boolean };

async function readConnectState(): Promise<ConnectState | null> {
  try {
    const res = await fetch("/api/organizer/billing", { cache: "no-store" });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      organizer?: { stripe_account_charges_enabled?: boolean; stripe_account_details_submitted?: boolean };
    };
    return {
      charges: j.organizer?.stripe_account_charges_enabled === true,
      submitted: j.organizer?.stripe_account_details_submitted === true,
    };
  } catch {
    return null;
  }
}

/**
 * 入力の画面を開いている間、受取設定の状態を2秒おき（10分すぎたら5秒おき）に確かめる。
 * 入力が終わった（受け取りが始まった・入力済みになった）のに Stripe の画面がくるくるのまま止まることがあるので、そのときは閉じる。
 * 最初の状態が読めたあと、「受け取りが始まった」か「入力済みになった」に変わったら onFinished を1回だけ呼ぶ。
 */
function watchConnectFinished(onFinished: () => void): () => void {
  let stopped = false;
  let timer: number | null = null;
  let first: ConnectState | null = null;
  const startedAt = Date.now();
  const tick = async () => {
    if (stopped) return;
    const now = await readConnectState();
    if (stopped) return;
    if (now) {
      if (!first) first = now;
      else if ((now.charges && !first.charges) || (now.submitted && !first.submitted)) {
        stopped = true;
        onFinished();
        return;
      }
      if (first.charges) {
        // もう受け取り中なら、見張る必要はない
        stopped = true;
        return;
      }
    }
    // 30分たったらやめる（開いたまま置いておかれたとき）
    const elapsed = Date.now() - startedAt;
    if (elapsed > 30 * 60 * 1000) return;
    // 最初の10分は2秒おき（入力を終えてから閉じるまでのくるくるを短く：5秒おきだと5〜8秒待たせていた 2026-12-09）
    timer = window.setTimeout(() => void tick(), elapsed < 10 * 60 * 1000 ? 2000 : 5000);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer !== null) window.clearTimeout(timer);
  };
}
