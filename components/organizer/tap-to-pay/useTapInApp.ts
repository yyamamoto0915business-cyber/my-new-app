"use client";

import { useEffect, useState } from "react";

/** iPhone のタッチ決済の部品が入ったアプリの中か（入っていなければ、画面に何も出さない） */
export function useTapInApp(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    let alive = true;
    void import("@capacitor/core").then(({ Capacitor }) => {
      if (alive) setInApp(Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PosTapToPay"));
    });
    return () => {
      alive = false;
    };
  }, []);
  return inApp;
}
