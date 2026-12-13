"use client";

import { useEffect, useState } from "react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";

/**
 * 「掲載する」入口の出し分け。
 * organizer：主催者（本人かチームのメンバー）／ member：ログイン済みでまだ主催者でない／ guest：ログイン前／ undefined：確かめ中
 * ログインし直したときに古い答えを使わないよう、ユーザーごとに覚える。
 */
export type ListingEntryState = "organizer" | "member" | "guest";

const cache = new Map<string, Promise<boolean>>();

function loadRegistered(userId: string): Promise<boolean> {
  let p = cache.get(userId);
  if (!p) {
    p = fetch("/api/organizer/registration-status", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { registered?: boolean }) => Boolean(j.registered))
      .catch(() => {
        cache.delete(userId);
        return false;
      });
    cache.set(userId, p);
  }
  return p;
}

export function useListingEntry(): ListingEntryState | undefined {
  const { user, loading } = useSupabaseUser();
  const userId = user?.id ?? null;
  const [state, setState] = useState<{ for: string; registered: boolean } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void loadRegistered(userId).then((registered) => {
      if (alive) setState({ for: userId, registered });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  if (loading) return undefined;
  if (!userId) return "guest";
  if (!state || state.for !== userId) return undefined;
  return state.registered ? "organizer" : "member";
}

/** 掲載のはじめかたのページ */
export const LISTING_START_HREF = "/start-listing";
/** 主催者の登録（名前を1つ入れる → 新しく掲載へ） */
export const ORGANIZER_REGISTER_HREF = "/organizer/register";
