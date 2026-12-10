"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";

const MAX = 1000;

type Props = {
  /** お店・キッチンカーを持っている主催者（チャットの相手） */
  organizerId: string;
  /** お店・キッチンカーの名前（最初のメッセージの頭に付ける） */
  storeName: string;
  isKitchen: boolean;
  className?: string;
  /** ボタンの文字（省略すると「問い合わせ」） */
  label?: string;
  /** true なら、チャットのマークだけを出す（文字は読み上げ用） */
  iconOnly?: boolean;
};

/**
 * お店・キッチンカーのページの「問い合わせ」。押すと短い入力欄が開き、送るとその持ち主とのチャットが始まる。
 * 相手は持ち主の主催者。送った内容は、主催者のチャット（/organizer/messages）に届く。
 */
export function StoreInquiryButton({ organizerId, storeName, isKitchen, className, label = "問い合わせ", iconOnly = false }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quick = isKitchen
    ? ["今日の出店場所を知りたいです", "メニュー・値段について聞きたいです", "出店・イベントへの依頼を相談したいです"]
    : ["営業時間・定休日について聞きたいです", "予約・席について聞きたいです", "取り扱い・メニューについて聞きたいです"];

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizerId,
          kind: "event_inquiry",
          initialMessage: `【${storeName}】\n${body}`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { conversationId?: string; message?: string; error?: string };
      if (res.status === 401) {
        router.push(`/auth?next=${encodeURIComponent(pathname ?? "/")}`);
        return;
      }
      if (!res.ok || !data.conversationId) {
        const raw = `${data.message ?? ""} ${data.error ?? ""}`;
        setError(raw.includes("cannot_message_self") ? "ご自分のお店には送れません" : "送れませんでした。時間をおいて、もう一度お試しください");
        return;
      }
      setOpen(false);
      setText("");
      router.push(`/messages/${data.conversationId}`);
    } catch {
      setError("送れませんでした。通信を確かめて、もう一度お試しください");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className ?? "sd-action"}
        onClick={() => setOpen(true)}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
      >
        <MessageCircle className={iconOnly ? "size-[18px]" : "size-4"} strokeWidth={iconOnly ? 2 : 2.2} aria-hidden />
        {iconOnly ? null : label}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45 min-[640px]:items-center" role="dialog" aria-modal="true" aria-label={`${storeName}に問い合わせる`}>
              <button type="button" aria-label="閉じる" className="absolute inset-0 cursor-default" onClick={() => setOpen(false)} />
              <div className="relative w-full max-w-[480px] rounded-t-[22px] bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-4 shadow-[0_-8px_30px_rgba(0,0,0,.18)] min-[640px]:rounded-[22px]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-bold text-[#173f2c]">{storeName}に問い合わせる</p>
                    <p className="mt-0.5 text-[12px] leading-snug text-[#6b776f]">送ると、お店の人とのチャットが始まります。返事はチャットに届きます。</p>
                  </div>
                  <button type="button" onClick={() => setOpen(false)} aria-label="閉じる" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f2f1ed] text-[#5c5a56]">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {quick.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setText((t) => (t.trim() ? t : q))}
                      className="rounded-full border border-[#d9e6dd] bg-[#f3f9f5] px-3 py-1.5 text-[12px] font-semibold text-[#2f6b4a] active:bg-[#e6f1ea]"
                    >
                      {q.replace("について聞きたいです", "").replace("を相談したいです", "の相談").replace("を知りたいです", "")}
                    </button>
                  ))}
                </div>

                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, MAX))}
                  rows={5}
                  autoFocus
                  placeholder="聞きたいことを書いてください"
                  className="mt-3 block w-full resize-none rounded-[14px] border border-[#e1ddd2] bg-[#faf9f5] px-3.5 py-3 text-[16px] leading-[1.6] text-[#18181a] outline-none placeholder:text-[#b5b2ac] focus:border-[#2f8f57] focus:bg-white"
                />
                <div className="mt-1 text-right text-[11px] text-[#9aa29c]">
                  {text.length} / {MAX}
                </div>
                {error ? (
                  <p className="mt-1 text-[12px] text-red-600" role="alert">
                    {error}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={!text.trim() || sending}
                  className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#173f2c] text-[15px] font-bold text-[#f6ebc8] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden />
                  {sending ? "送っています…" : "送る"}
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
