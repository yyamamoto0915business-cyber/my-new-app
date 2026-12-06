"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParamsNoSuspend } from "@/lib/use-search-params-no-suspend";
import { cn } from "@/lib/utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { ProfileEmptyCard } from "@/components/profile/profile-empty-card";
import { getLoginUrl } from "@/lib/auth-utils";
import {
  NotificationsView,
  type NotificationItem,
  type PendingFormItem,
  type PendingFollowItem,
} from "@/components/notifications/NotificationsView";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pendingForms, setPendingForms] = useState<PendingFormItem[]>([]);
  const [pendingFollows, setPendingFollows] = useState<PendingFollowItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingRead, setClearingRead] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const { user, loading: authLoading } = useSupabaseUser();
  // 利用者向け／主催者向け（主催者モードのベルから来たら主催者向け）
  const searchParams = useSearchParamsNoSuspend();
  const audience = searchParams.get("mode") === "organizer" ? "organizer" : "user";
  const [otherUnread, setOtherUnread] = useState(0);

  const loginHref = getLoginUrl("/notifications");

  const load = async () => {
    if (!user) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }
    try {
      const [res, countRes] = await Promise.all([
        fetchWithTimeout(`/api/notifications?audience=${audience}`),
        fetchWithTimeout(`/api/notifications?count=true&audience=${audience}`),
      ]);
      if (countRes.ok) {
        const c = (await countRes.json().catch(() => ({}))) as { otherUnreadCount?: number };
        setOtherUnread(c.otherUnreadCount ?? 0);
      }
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
        setPendingForms(data.pendingApplicationForms ?? []);
        setPendingFollows(data.pendingFollowRequests ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAuthRequired(false);
    setLoading(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, audience]);

  const handleMarkAsRead = async (id: string) => {
    const res = await fetch(`/api/notifications/${id}/read`, { method: "PATCH" });
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
  };

  const handleMarkAllAsRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch(`/api/notifications/read-all?audience=${audience}`, { method: "POST" });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
        );
        setUnreadCount(0);
      }
    } finally {
      setMarkingAll(false);
    }
  };

  /** 通知を消す。先に一覧から消して、失敗したら読み直す */
  const handleDelete = async (ids: string[]) => {
    const removing = new Set(ids);
    const unreadRemoved = notifications.filter((n) => removing.has(n.id) && !n.read_at).length;
    setNotifications((prev) => prev.filter((n) => !removing.has(n.id)));
    setUnreadCount((c) => Math.max(0, c - unreadRemoved));
    const res = await fetch("/api/notifications", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => null);
    if (!res?.ok) void load();
  };

  /** 既読の通知をまとめて消す（いまのモードの分だけ） */
  const handleClearRead = async () => {
    if (clearingRead) return;
    setClearingRead(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: true, audience }),
      }).catch(() => null);
      if (res?.ok) setNotifications((prev) => prev.filter((n) => !n.read_at));
      else void load();
    } finally {
      setClearingRead(false);
    }
  };

  const handleRespondFollow = async (
    followId: string,
    action: "accept" | "reject",
  ) => {
    const res = await fetch(`/api/follows/${followId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setPendingFollows((prev) => prev.filter((f) => f.followId !== followId));
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen-dvh items-center justify-center bg-[#f7f8f5]">
        <p className="text-sm text-[#6b7569]">読み込み中...</p>
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="min-h-screen-dvh bg-[#f7f8f5] px-4">
        <div className="mx-auto max-w-md pt-12">
          <ProfileEmptyCard
            title="ログインが必要です"
            description="お知らせを利用するにはログインしてください"
            ctaLabel="ログイン"
            ctaHref={loginHref}
          />
        </div>
      </div>
    );
  }

  return (
    <>
    {/* 利用者向け／主催者向けの切りかえ（もう一方に未読があれば点） */}
    <div className="mx-auto w-full max-w-2xl px-4 pt-3">
      <div className="flex rounded-full bg-[#efece2] p-1" role="tablist" aria-label="お知らせの種類">
        {(
          [
            ["user", "利用者として", "/notifications"],
            ["organizer", "主催者として", "/notifications?mode=organizer"],
          ] as const
        ).map(([key, label, href]) => {
          const on = audience === key;
          return (
            <Link
              key={key}
              href={href}
              replace
              role="tab"
              aria-selected={on}
              className={cn(
                "relative flex min-h-[38px] flex-1 items-center justify-center rounded-full text-[13px] font-bold transition",
                on ? "bg-[#173f2c] text-[#f6ebc8] shadow-sm" : "text-[#5f6d64]",
              )}
            >
              {label}
              {!on && otherUnread > 0 ? (
                <span className="ml-1.5 h-2 w-2 rounded-full bg-[#e5484d]" aria-label="未読があります" />
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
    <NotificationsView
      notifications={notifications}
      pendingForms={pendingForms}
      pendingFollows={pendingFollows}
      unreadCount={unreadCount}
      onMarkAsRead={handleMarkAsRead}
      onMarkAllAsRead={handleMarkAllAsRead}
      onRespondFollow={handleRespondFollow}
      markingAll={markingAll}
      onDelete={handleDelete}
      onClearRead={handleClearRead}
      clearingRead={clearingRead}
    />
    </>
  );
}
