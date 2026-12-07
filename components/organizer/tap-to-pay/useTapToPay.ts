"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { TapConfig, TapState } from "@/lib/native/pos-tap-to-pay";

const UNKNOWN: TapState = { phase: "unknown" };
let mod: typeof import("@/lib/native/pos-tap-to-pay") | null = null;

/** この iPhone での iPhone のタッチ決済の状態と、準備に使う情報（役割など） */
export function useTapToPay(): { state: TapState; config: TapConfig | null; inApp: boolean | null } {
  const [loaded, setLoaded] = useState(Boolean(mod));
  const [config, setConfig] = useState<TapConfig | null>(null);
  const [inApp, setInApp] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      const native = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PosTapToPay");
      if (!alive) return;
      setInApp(native);
      mod = await import("@/lib/native/pos-tap-to-pay");
      if (!alive) return;
      setLoaded(true);
      const c = await mod.getTapConfig();
      if (alive) setConfig(c);
      // まだ何も分かっていなければ、黙って準備してみる（規約の画面は出さない）
      if (native && mod.getTapState().phase === "unknown") void mod.prepareTap({ allowTerms: false });
    })();
    return () => {
      alive = false;
    };
  }, []);

  const state = useSyncExternalStore(
    (fn) => (mod ? mod.subscribeTapState(fn) : () => {}),
    () => (mod ? mod.getTapState() : UNKNOWN),
    () => UNKNOWN
  );
  void loaded;
  return { state, config, inApp };
}
