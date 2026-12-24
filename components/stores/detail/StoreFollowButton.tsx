"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { cn } from "@/lib/utils";

/**
 * お店・キッチンカーのページのフォロー（名前の横の小さなボタン）。
 * フォローするのはお店を出している運営のアカウント（主催者ページのフォローと同じ /api/follows）。
 */
export function StoreFollowButton({ targetUserId, className }: { targetUserId: string; className?: string }) {
  const router = useRouter();
  const { user } = useSupabaseUser();
  const viewerId = user?.id ?? null;
  const [followed, setFollowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const isSelf = viewerId === targetUserId;

  useEffect(() => {
    if (!viewerId || isSelf) return;
    let cancelled = false;
    fetch(`/api/follows?userId=${encodeURIComponent(targetUserId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { status?: string } | null) => {
        if (!cancelled && json) setFollowed(json.status === "accepted" || json.status === "pending");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewerId, targetUserId, isSelf]);

  async function toggle() {
    if (busy) return;
    if (!viewerId) {
      router.push(`/auth?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    const next = !followed;
    setFollowed(next);
    try {
      const res = next
        ? await fetch("/api/follows", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: targetUserId }),
          })
        : await fetch(`/api/follows?userId=${encodeURIComponent(targetUserId)}`, { method: "DELETE" });
      if (!res.ok) setFollowed(!next);
    } catch {
      setFollowed(!next);
    } finally {
      setBusy(false);
    }
  }

  if (isSelf) return null;

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={followed}
      className={cn(
        // フォロー／フォロー中で幅を変えない（幅が変わると横の名前が押されて2行になる）
        "inline-flex h-8 w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[12px] font-bold whitespace-nowrap transition active:scale-[0.96] disabled:opacity-70 tablet:w-[7rem] tablet:text-[12.5px]",
        followed
          ? "border border-[#d5e0d8] bg-white text-[#173f2c]"
          : "bg-[#173f2c] text-[#f6ebc8] shadow-[0_2px_8px_rgba(14,42,29,0.18)]",
        className,
      )}
    >
      {followed ? <Check className="hidden size-3.5 tablet:block" aria-hidden /> : null}
      {followed ? "フォロー中" : "フォロー"}
    </button>
  );
}
