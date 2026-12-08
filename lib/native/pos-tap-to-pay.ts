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
    tosAcceptancePermitted?: boolean;
  }): Promise<{ status: "paid" | "canceled" | "failed"; code?: TapErrorCode; message?: string; paymentIntentId?: string }>;
  prepare(options: {
    origin: string;
    locationId: string;
    onBehalfOf?: string;
    merchantDisplayName?: string;
    tosAcceptancePermitted?: boolean;
  }): Promise<{ connected: boolean; code?: TapErrorCode; message?: string }>;
  addListener(
    event: "tapProgress",
    fn: (data: { stage: TapProgressStage; progress?: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
  cancel(): Promise<{ canceled: boolean }>;
  /** iOS 18 以上：Apple の「かざし方」の画面を出す。出せなかったら shown: false */
  showHowToTap(): Promise<{ shown: boolean; reason?: string }>;
};

export type TapErrorCode = "tos_not_accepted" | "tos_canceled" | "tos_icloud" | "os_update" | "banned" | "busy" | "failed";
export type TapProgressStage = "preparing" | "updating" | "reading" | "processing" | "ready";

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
    if (res.reason === "os_update") setTapState({ phase: "os_update" });
    return res.supported === true;
  } catch {
    return false;
  }
}

export type PosTapResult = { status: "paid" | "canceled" | "failed"; code?: TapErrorCode; message?: string };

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
    ensureProgressListener(loaded.plugin);
    const config = await getTapConfig();
    const out = await loaded.plugin.collect({
      origin: window.location.origin,
      clientSecret: json.clientSecret,
      locationId: json.locationId,
      onBehalfOf: json.connectedAccountId,
      merchantDisplayName: config?.merchantDisplayName ?? undefined,
      // 会計の途中でも、管理者なら Apple の規約の画面を出してよい（Apple の決まり 3.7）
      tosAcceptancePermitted: config?.canAcceptTerms === true,
    });
    if (out.status === "paid") setTapState({ phase: "ready" });
    else if (out.code === "tos_not_accepted") setTapState({ phase: "needs_terms" });
    return { status: out.status, code: out.code, message: out.message };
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

// ===== 前もって準備する・有効にする（Apple の決まり 1.5・3.5〜3.9） =====

export type TapConfig = {
  organizer: boolean;
  ready?: boolean;
  chargesReady?: boolean;
  /** レジが使えるプランか（2026-12-09 から FREE でも使える） */
  posAllowed?: boolean;
  /** 受取アカウントの「カード払いを受ける」機能 */
  cardPayments?: "active" | "pending" | "inactive" | "unknown";
  locationId?: string | null;
  connectedAccountId?: string | null;
  merchantDisplayName?: string | null;
  role?: string;
  canAcceptTerms?: boolean;
};

let configCache: Promise<TapConfig | null> | null = null;

/** 準備に使う情報（主催者でなければ organizer: false） */
/**
 * 準備に使う情報。「準備できている（ready）」ときだけ少しの間覚えておき、それ以外は毎回読み直す。
 * （アプリを開いたのがログイン前だと「主催者ではない」を覚えたままになり、ログイン・受取設定・プランの変更のあとも
 *  「有効にする」が出なかった：2026-12-09）
 */
let configCachedAt = 0;
const CONFIG_TTL_MS = 2 * 60 * 1000;
export function getTapConfig(refresh = false): Promise<TapConfig | null> {
  if (!configCache || refresh || Date.now() - configCachedAt > CONFIG_TTL_MS) {
    configCachedAt = Date.now();
    const pending = fetch("/api/organizer/pos/terminal/config", { cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as TapConfig) : null))
      .catch(() => null);
    configCache = pending;
    void pending.then((c) => {
      if ((!c || !c.ready) && configCache === pending) configCache = null;
    });
    return pending;
  }
  return configCache;
}

/** この iPhone での iPhone のタッチ決済の状態（画面の表示用。規約に同意したかは保存せず、毎回 Apple に聞く） */
export type TapState =
  | { phase: "unknown" }
  | { phase: "unsupported" }
  | { phase: "not_ready" }
  | { phase: "preparing"; progress?: number }
  | { phase: "ready" }
  | { phase: "needs_terms" }
  | { phase: "os_update" }
  | { phase: "error"; message?: string };

let tapState: TapState = { phase: "unknown" };
const subscribers = new Set<() => void>();

function setTapState(next: TapState) {
  tapState = next;
  for (const fn of subscribers) fn();
}

export function getTapState(): TapState {
  return tapState;
}

export function subscribeTapState(fn: () => void): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** 会計中の段階（準備中・かざす・処理中）。PosPaySheet で使う */
let stage: TapProgressStage | null = null;
let stageProgress: number | null = null;
const stageSubscribers = new Set<() => void>();
export function getTapStage(): { stage: TapProgressStage | null; progress: number | null } {
  return stageSnapshot;
}
let stageSnapshot: { stage: TapProgressStage | null; progress: number | null } = { stage: null, progress: null };
export function subscribeTapStage(fn: () => void): () => void {
  stageSubscribers.add(fn);
  return () => {
    stageSubscribers.delete(fn);
  };
}
export function resetTapStage() {
  stage = null;
  stageProgress = null;
  stageSnapshot = { stage, progress: stageProgress };
  for (const fn of stageSubscribers) fn();
}

let listening = false;
function ensureProgressListener(plugin: PosTapToPayPlugin) {
  if (listening) return;
  listening = true;
  void plugin
    .addListener("tapProgress", (data) => {
      stage = data.stage;
      stageProgress = typeof data.progress === "number" ? data.progress : null;
      stageSnapshot = { stage, progress: stageProgress };
      for (const fn of stageSubscribers) fn();
      if (data.stage === "updating") setTapState({ phase: "preparing", progress: stageProgress ?? undefined });
      else if (data.stage === "ready") setTapState({ phase: "ready" });
    })
    .catch(() => {
      listening = false;
    });
}

/**
 * 準備する（つなぐ）。allowTerms が true のときだけ Apple の規約の画面を出してよい（設定の「有効にする」・管理者だけ）。
 * アプリを開いたとき・前に戻ってきたときは allowTerms: false で、黙って準備だけする。
 */
export async function prepareTap(options: { allowTerms: boolean }): Promise<TapState> {
  try {
    const loaded = await loadPlugin();
    if (!loaded) {
      setTapState({ phase: "unsupported" });
      return tapState;
    }
    ensureProgressListener(loaded.plugin);
    const supported = await isPosTapSupported();
    if (!supported) {
      if (tapState.phase !== "os_update") setTapState({ phase: "unsupported" });
      return tapState;
    }
    const config = await getTapConfig();
    if (!config?.organizer || !config.ready || !config.locationId) {
      setTapState({ phase: "not_ready" });
      return tapState;
    }
    if (tapState.phase !== "ready") setTapState({ phase: "preparing" });
    const res = await loaded.plugin.prepare({
      origin: window.location.origin,
      locationId: config.locationId,
      onBehalfOf: config.connectedAccountId ?? undefined,
      merchantDisplayName: config.merchantDisplayName ?? undefined,
      tosAcceptancePermitted: options.allowTerms && config.canAcceptTerms === true,
    });
    if (res.connected) setTapState({ phase: "ready" });
    else if (res.code === "tos_not_accepted" || res.code === "tos_canceled") setTapState({ phase: "needs_terms" });
    else if (res.code === "os_update") setTapState({ phase: "os_update" });
    else if (res.code === "busy") {
      /* 会計などの途中。状態はそのまま */
    } else setTapState({ phase: "error", message: res.message });
    return tapState;
  } catch (e) {
    setTapState({ phase: "error", message: e instanceof Error ? e.message : undefined });
    return tapState;
  }
}
