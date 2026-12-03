"use client";

import { useNotificationCounts } from "@/hooks/use-notification-counts";

/** モードの切りかえボタンに付ける点：もう一方のモードに未読の通知があるとき */
export function ModeSwitchUnreadDot() {
  const { otherUnread, audience } = useNotificationCounts();
  if (otherUnread <= 0) return null;
  return (
    <span
      className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#e5484d]"
      aria-label={`${audience === "organizer" ? "利用者" : "主催者"}のお知らせに未読があります`}
      role="status"
    />
  );
}
