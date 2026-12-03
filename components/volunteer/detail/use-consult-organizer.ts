"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * 募集のページの「主催者に相談する」。
 * その主催者との会話を作って（あれば同じものを使って）、会話の画面を開く。
 * ログインしていなければログインへ（終わったらこのページへ戻る）。
 * 前はメッセージの一覧を開くだけで、相手を探す必要があった。
 */
export function useConsultOrganizer(opts: {
  organizerId: string | null | undefined;
  eventId?: string | null;
  returnTo: string;
}) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { organizerId, eventId, returnTo } = opts;

  const consult = useCallback(async () => {
    if (!organizerId || opening) return;
    setOpening(true);
    setError(null);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          eventId
            ? { eventId, kind: "event_inquiry", organizerId }
            : { kind: "general", organizerId },
        ),
      });
      if (res.status === 401) {
        router.push(`/auth?next=${encodeURIComponent(returnTo)}`);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { conversationId?: string };
      if (!res.ok || !data.conversationId) {
        setError("相談の画面を開けませんでした。時間をおいてもう一度お試しください。");
        return;
      }
      router.push(`/messages/${data.conversationId}`);
    } catch {
      setError("通信に失敗しました");
    } finally {
      setOpening(false);
    }
  }, [organizerId, eventId, returnTo, opening, router]);

  return { consult, opening, error, available: Boolean(organizerId) };
}
