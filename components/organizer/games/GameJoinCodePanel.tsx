"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";

/**
 * 参加コード：QR を読めない人が、まちの情報のゲームの一覧にある「参加コードで入る」から入れて参加する。主催者は掲示や口頭で伝える。
 * 公開中は開いたときから6文字を大きく出す（コードはゲームごとに1つで、なければ作る。押すたびに変わることはない）。
 */
export function GameJoinCodePanel({ gameId, published }: { gameId: string; published: boolean }) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/join-code`, { method: "POST" });
      const json = (await res.json()) as { code?: string; error?: string };
      if (!res.ok || !json.code) {
        setError(json.error ?? "参加コードを出せませんでした");
        return;
      }
      setCode(json.code);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setBusy(false);
    }
  }, [gameId]);

  useEffect(() => {
    if (published) void load();
  }, [published, load]);

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* コピーできない端末では、そのまま読んで伝えてもらう */
    }
  };

  return (
    <div className="rounded-[16px] border border-[#e6dcc0] bg-[linear-gradient(180deg,#fffdf6,#fff8e8)] px-4 py-3">
      <p className="text-[11px] font-bold tracking-[0.08em] text-[#a3812f]">参加コード</p>
      <div className="mt-1 flex items-center gap-3">
        <b
          className="min-w-0 flex-1 whitespace-nowrap text-[26px] font-bold leading-none tracking-[0.2em] text-[#173f2c] tabular-nums"
          style={{ fontFamily: "var(--font-serif-display), 'Shippori Mincho', serif" }}
        >
          {code ?? (busy ? <Loader2 className="h-6 w-6 animate-spin text-[#a3812f]" aria-label="用意しています" /> : "——")}
        </b>
        {code ? (
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[12px] border border-[#e1d6b4] bg-white px-3 text-[13px] font-bold text-[#173f2c]"
          >
            {copied ? <Check className="h-4 w-4 text-[#2f9a5a]" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
            {copied ? "コピーしました" : "コピー"}
          </button>
        ) : !busy && published ? (
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-10 shrink-0 items-center rounded-[12px] border border-[#e1d6b4] bg-white px-3 text-[13px] font-bold text-[#173f2c]"
          >
            もう一度
          </button>
        ) : null}
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#7a7262]">
        QRを読めない人には、まちの情報のゲームの一覧にある「参加コードで入る」から、この6文字を入れてもらいます。
        {published ? "" : "（公開すると使えます）"}
      </p>
      {error ? <p className="mt-1 text-[12px] font-bold text-[#b04c22]">{error}</p> : null}
    </div>
  );
}
