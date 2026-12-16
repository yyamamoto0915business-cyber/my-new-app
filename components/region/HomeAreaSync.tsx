"use client";

import { useEffect } from "react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { useRegionPreference } from "@/hooks/use-region-preference";

const SYNCED_KEY = "mg_home_area_synced";

/**
 * ホームで選んだ地域（この端末に保存）を、ログイン中はサーバーにも写す。
 * 前日の夕方の「地域のお知らせ」を、同じ都道府県の人へ届けるため。変わったときだけ送る。
 */
export function HomeAreaSync() {
  const { user } = useSupabaseUser();
  const { preference, hydrated } = useRegionPreference();
  const prefecture = preference.setAsHome ? preference.prefecture : "";

  useEffect(() => {
    if (!hydrated || !user || !prefecture) return;
    const mark = `${user.id}:${prefecture}`;
    try {
      if (localStorage.getItem(SYNCED_KEY) === mark) return;
    } catch {
      return;
    }
    void fetch("/api/me/home-area", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefecture }),
    })
      .then((res) => {
        if (res.ok) localStorage.setItem(SYNCED_KEY, mark);
      })
      .catch(() => {});
  }, [hydrated, user, prefecture]);

  return null;
}
