"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { isOrganizerDashboardPath } from "@/lib/top-mode-active";

export type NotificationCounts = {
  /** いまのモード（主催者の画面なら主催者向け、ほかは利用者向け）の未読 */
  unread: number;
  /** もう一方のモードの未読（切りかえボタンに点を付ける） */
  otherUnread: number;
  audience: "user" | "organizer";
};

// ベルと切りかえボタンが同じ数を使うので、同じモードの問い合わせは15秒まとめる
const cache = new Map<string, { at: number; promise: Promise<{ unread: number; otherUnread: number }> }>();
const TTL_MS = 15_000;

function loadCounts(audience: "user" | "organizer", force = false) {
  const hit = cache.get(audience);
  if (!force && hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = (async () => {
    const supabase = createClient();
    if (!supabase) return { unread: 0, otherUnread: 0 };
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) return { unread: 0, otherUnread: 0 };
    const res = await fetchWithTimeout(`/api/notifications?count=true&audience=${audience}`);
    if (!res.ok) return { unread: 0, otherUnread: 0 };
    const data = (await res.json()) as { unreadCount?: number; otherUnreadCount?: number };
    return { unread: data.unreadCount ?? 0, otherUnread: data.otherUnreadCount ?? 0 };
  })().catch(() => ({ unread: 0, otherUnread: 0 }));
  cache.set(audience, { at: Date.now(), promise });
  return promise;
}

/** いまのモードの通知の未読と、もう一方のモードの未読 */
export function useNotificationCounts(): NotificationCounts & { loading: boolean } {
  const pathname = usePathname() ?? "";
  const audience = isOrganizerDashboardPath(pathname) ? "organizer" : "user";
  const [state, setState] = useState<{ unread: number; otherUnread: number; loading: boolean }>({
    unread: 0,
    otherUnread: 0,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    const run = (force = false) =>
      void loadCounts(audience, force).then((c) => {
        if (!cancelled) setState({ ...c, loading: false });
      });
    run();
    const supabase = createClient();
    const sub = supabase?.auth.onAuthStateChange(() => run(true));
    return () => {
      cancelled = true;
      sub?.data.subscription.unsubscribe();
    };
  }, [audience, pathname]);

  return { ...state, audience };
}
