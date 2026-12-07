"use client";

/**
 * レジのカードタッチ（Tap to Pay on iPhone）。iPhone アプリの部品（native-plugins/pos-tap-to-pay）を呼ぶ。
 * 部品が入る前のアプリ・ブラウザ・対応していない iPhone では使えない（そのときはカードタッチを選べないようにする）。
 */
type PosTapToPayPlugin = {
  isSupported(options: { origin: string }): Promise<{ supported: boolean; reason?: string }>;
  collect(options: {
    origin: string;
    clientSecret: string;
    locationId: string;
    onBehalfOf?: string;
    merchantDisplayName?: string;
  }): Promise<{ status: "paid" | "canceled" | "failed"; message?: string; paymentIntentId?: string }>;
  cancel(): Promise<{ canceled: boolean }>;
  /** iOS 18 以上：Apple の「かざし方」の画面を出す。出せなかったら shown: false */
  showHowToTap(): Promise<{ shown: boolean; reason?: string }>;
};

// Capacitor の部品は then も持っているように見えるので、async 関数でそのまま返さず箱に入れる
let cached: { plugin: PosTapToPayPlugin } | null = null;

async function loadPlugin(): Promise<{ plugin: PosTapToPayPlugin } | null> {
  if (cached) return cached;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PosTapToPay")) return null;
  cached = { plugin: registerPlugin<PosTapToPayPlugin>("PosTapToPay") };
  return cached;
}

/** この iPhone でカードタッチが使えるか（アプリの部品があり、iPhone が対応していて、Apple の許可がある） */
export async function isPosTapSupported(): Promise<boolean> {
  try {
    const loaded = await loadPlugin();
    if (!loaded) return false;
    const res = await loaded.plugin.isSupported({ origin: window.location.origin });
    return res.supported === true;
  } catch {
    return false;
  }
}

export type PosTapResult = { status: "paid" | "canceled" | "failed"; message?: string };

/** 会計（saleId）のカードを読んで、支払いを確定する */
export async function collectPosTap(saleId: string): Promise<PosTapResult> {
  try {
    const loaded = await loadPlugin();
    if (!loaded) return { status: "failed", message: "このアプリではiPhone のタッチ決済を使えません" };
    const res = await fetch(`/api/organizer/pos/terminal/session?saleId=${encodeURIComponent(saleId)}`, {
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      alreadyPaid?: boolean;
      clientSecret?: string;
      locationId?: string;
      connectedAccountId?: string;
    };
    if (!res.ok) return { status: "failed", message: json.error ?? "会計を読み込めませんでした" };
    if (json.alreadyPaid) return { status: "paid" };
    if (!json.clientSecret || !json.locationId) return { status: "failed", message: "会計を読み込めませんでした" };
    const out = await loaded.plugin.collect({
      origin: window.location.origin,
      clientSecret: json.clientSecret,
      locationId: json.locationId,
      onBehalfOf: json.connectedAccountId,
    });
    return { status: out.status, message: out.message };
  } catch (e) {
    return { status: "failed", message: e instanceof Error ? e.message : "iPhone のタッチ決済に失敗しました" };
  }
}

export async function cancelPosTap(): Promise<void> {
  try {
    const loaded = await loadPlugin();
    await loaded?.plugin.cancel();
  } catch {
    /* 止められなくても、会計の取り消しはサーバーでする */
  }
}

const HOWTO_SEEN_KEY = "mg-pos-tap-howto-seen";

/** かざし方の説明をもう見たか（この端末で） */
export function hasSeenPosTapHowTo(): boolean {
  try {
    return window.localStorage.getItem(HOWTO_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markPosTapHowToSeen(): void {
  try {
    window.localStorage.setItem(HOWTO_SEEN_KEY, "1");
  } catch {
    /* 保存できなくても、次にまた出るだけ */
  }
}

/**
 * Apple の「かざし方」の画面を出す（iOS 18 以上のアプリ）。
 * 出せたら true。古い iOS・部品の古いアプリでは false を返すので、そのときはウェブで用意した説明を出す。
 */
export async function showPosTapHowTo(): Promise<boolean> {
  try {
    const loaded = await loadPlugin();
    if (!loaded) return false;
    const res = await loaded.plugin.showHowToTap();
    return res.shown === true;
  } catch {
    return false;
  }
}
