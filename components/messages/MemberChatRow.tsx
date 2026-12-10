"use client";

import Link from "next/link";
import type { InboxItem } from "@/lib/inbox-queries";
import { ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";
import { avatarUrlFor, formatRel, getName, initials, isFollowChat, relationLabel } from "./inbox-row-helpers";

/** 利用者のチャットの1行（2026-12-11〜 インスタの DM を参考に、枠なしの平らな行）。
 * 会話の種類（参加・手伝い・フォロー・問い合わせ）は、顔写真の外の細い輪の色と小さな文字で見分ける */
export function MemberChatRow({ item, activeId, basePath }: { item: InboxItem; activeId?: string; basePath: string }) {
  const name = getName(item);
  const active = item.conversation_id === activeId;
  const unread = item.unread_count > 0;
  const photo = avatarUrlFor(item);
  const kind = isFollowChat(item) ? "follow" : item.conversation_kind === "general" ? "help" : "join";
  const tone =
    kind === "follow"
      ? { ring: "from-[#7fb594] to-[#2d6b4a]", av: "bg-[#e8f1ec] text-[#2d6b4a]", label: "text-[#2d6b4a]" }
      : kind === "help"
        ? { ring: "from-[#f0a7c1] to-[#c0507a]", av: "bg-[#fbe9f0] text-[#c0507a]", label: "text-[#c0507a]" }
        : { ring: "from-[#f2c27d] to-[#c7742c]", av: "bg-[#fdf1e4] text-[#c7742c]", label: "text-[#b0641f]" };
  const topic = kind === "follow" ? null : (item.event_title ?? item.topic_title ?? null);
  const when = item.last_message_at ? formatRel(item.last_message_at) : "";
  const preview = item.last_message_content
    ? `${item.last_message_from_me ? "あなた：" : ""}${item.last_message_content}`
    : "まだメッセージはありません";
  return (
    <Link
      href={`${basePath}/${item.conversation_id}`}
      className={`flex items-center gap-3.5 px-4 py-2.5 no-underline transition-colors active:bg-[#f4f6f3] min-[900px]:hover:bg-[#f7f8f6] ${active ? "bg-[#f1f5f2]" : ""}`}
    >
      {/* 顔写真の外に、会話の種類の色の輪（白いすき間をはさむ） */}
      <span className={`shrink-0 rounded-full bg-gradient-to-tr p-[2px] ${unread ? tone.ring : "from-[#e4e8e4] to-[#e4e8e4]"}`}>
        <span className="block rounded-full bg-white p-[2px]">
          <span className={`flex h-[50px] w-[50px] items-center justify-center overflow-hidden rounded-full text-[18px] font-semibold ${tone.av}`} style={{ fontFamily: ORG_SERIF }}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              initials(name)
            )}
          </span>
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[14.5px] leading-tight text-[#18241d] ${unread ? "font-bold" : "font-medium"}`}>{name}</span>
        <span className={`mt-1 flex min-w-0 items-center text-[13px] leading-tight ${unread ? "font-semibold text-[#18241d]" : "text-[#8a948d]"}`}>
          <span className="min-w-0 truncate">{preview}</span>
          {when ? <span className="shrink-0 whitespace-pre text-[#a3aba5]"> · {when}</span> : null}
        </span>
        <span className="mt-1 flex min-w-0 items-center gap-1 text-[11px] leading-tight">
          <span className={`shrink-0 font-bold ${tone.label}`}>{relationLabel(item)}</span>
          {topic ? <span className="min-w-0 truncate text-[#8a948d]">・{topic}</span> : null}
        </span>
      </span>
      {unread ? (
        <span className="flex shrink-0 items-center gap-1.5">
          {item.unread_count > 1 ? (
            <span className="text-[11px] font-bold text-[#2f7d4e]">{item.unread_count > 99 ? "99+" : item.unread_count}</span>
          ) : null}
          <span className="h-2.5 w-2.5 rounded-full bg-[#2f7d4e]" aria-label="未読" />
        </span>
      ) : null}
    </Link>
  );
}
