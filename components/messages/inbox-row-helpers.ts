import type { InboxItem } from "@/lib/inbox-queries";
import { safeDisplayName } from "@/lib/safe-display-name";
import { resolveAvatarUrlByRole } from "@/lib/profile-avatar";

/** チャットの一覧の行で使う表示のための小さな関数（利用者・主催者の両方で使う） */

export function formatRel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60000) return "たった今";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分前`;
  if (diff < 86400000 && d.getDate() === now.getDate()) {
    return d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  }
  if (diff < 172800000) return "昨日";
  if (diff < 604800000) return "先週";
  return d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });
}

/** 相手の呼び名。メールアドレスは出さない（表示名がメールのままの人もいるので、そのときは「参加者さん」など） */
export function getName(item: InboxItem): string {
  const fallback =
    item.my_role === "organizer"
      ? item.conversation_kind === "general"
        ? "応募者さん"
        : "参加者さん"
      : "主催者";
  return safeDisplayName(item.other_display_name, fallback);
}

/** イベントにも募集にも結びつかない相談（お店・キッチンカー・団体への問い合わせ） */
export function isInquiryChat(item: InboxItem): boolean {
  return item.conversation_kind === "event_inquiry" && !item.event_title && !item.topic_title;
}

export function relationLabel(item: InboxItem): string {
  if (item.conversation_kind === "follow_dm") return "フォロー";
  if (item.conversation_kind === "general") return "手伝い";
  if (isInquiryChat(item)) return "問い合わせ";
  return "参加";
}

export function isFollowChat(item: InboxItem): boolean {
  return item.conversation_kind === "follow_dm";
}

export function avatarUrlFor(item: InboxItem): string | null {
  return resolveAvatarUrlByRole(
    {
      avatar_url: item.other_avatar_url,
      participant_avatar_url: item.other_participant_avatar_url,
      organizer_avatar_url: item.other_organizer_avatar_url,
    },
    item.my_role === "organizer" ? "participant" : "organizer"
  );
}

export function initials(name: string): string {
  const compact = name.trim().replace(/\s+/g, "");
  return (compact.slice(0, 1) || "?").toUpperCase();
}
