"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { loadConnectAndInitialize } from "@stripe/connect-js";
import { ConnectAccountOnboarding, ConnectComponentsProvider } from "@stripe/react-connect-js";
import { ExternalLink, ShieldCheck, X } from "lucide-react";
import { MascotLoading } from "@/components/common/MascotLoading";

/**
 * 売上受取設定を、MachiGlyph の画面の中で入力する（Stripe の埋め込みの部品）。
 * Stripe の画面へ移らずに済むので、戻り方に迷わない。うまく出ないときは、Stripe の画面で入力する道も残す。
 */
export function EmbeddedConnectOnboarding({
  onClose,
  onFallback,
}: {
  /** 入力を終えた・閉じた（読み直す） */
  onClose: () => void;
  /** Stripe の画面で入力する（今までのやり方） */
  onFallback: () => void;
}) {
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(publishableKey ? null : "準備ができていません");

  const instance = useMemo(() => {
    if (!publishableKey) return null;
    return loadConnectAndInitialize({
      publishableKey,
      locale: "ja-JP",
      fetchClientSecret: async () => {
        const res = await fetch("/api/connect/account-session", { method: "POST" });
        const j = (await res.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
        if (!res.ok || !j.clientSecret) {
          setError(j.error ?? "入力の画面を開けませんでした");
          throw new Error(j.error ?? "account session failed");
        }
        return j.clientSecret;
      },
      appearance: {
        overlays: "dialog",
        variables: {
          colorPrimary: "#173f2c",
          colorText: "#163828",
          colorSecondaryText: "#5f6d64",
          colorBorder: "#dfe5df",
          buttonPrimaryColorBackground: "#173f2c",
          buttonPrimaryColorText: "#ffffff",
          borderRadius: "12px",
          fontFamily: "'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
          fontSizeBase: "15px",
        },
      },
    });
  }, [publishableKey]);

  // 開いている間は後ろの画面をスクロールさせない
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // 読み込めなかったら、少し待って Stripe の画面（今までのやり方）へ自動で切りかえる
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(onFallback, 2500);
    return () => window.clearTimeout(t);
  }, [error, onFallback]);

  // 主催者画面の中身は重なりの順番が区切られている（上の帯の下にもぐる）ので、body の直下に出す
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col bg-[#f7f6f1]" role="dialog" aria-modal="true" aria-label="売上の受け取りの設定">
      <header className="flex shrink-0 items-center gap-2 border-b border-[#e6e1d2] bg-white px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top,0px))]">
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">売上の受け取り</p>
          <p className="text-[15px] font-bold text-[#163828]">受取設定の入力</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center gap-1 rounded-full border border-[#dbe5dd] bg-white px-3.5 text-[13px] font-bold text-[#173f2c]"
        >
          <X className="h-4 w-4" aria-hidden />
          閉じる
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[720px] px-4 py-4">
          <p className="mb-3 flex items-start gap-1.5 rounded-[12px] bg-white px-3 py-2.5 text-[12px] leading-relaxed text-[#5f6d64]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7a4f]" aria-hidden />
            入力した内容は Stripe（決済サービス）に直接送られます。途中で閉じても、次は続きから入力できます。
          </p>

          {error ? (
            <div className="rounded-[16px] border border-[#f0d6c4] bg-[#fff8f3] px-4 py-4 text-[13px] text-[#8a3f1c]">
              <p className="font-bold">{error}</p>
              <p className="mt-1">Stripe の画面に切りかえています…</p>
            </div>
          ) : (
            <div className="relative min-h-[320px] rounded-[18px] bg-white p-3 shadow-[0_6px_20px_rgba(22,56,40,0.06)] min-[600px]:p-5">
              {loading ? (
                <div className="absolute inset-0 flex items-center justify-center">
                  <MascotLoading label="入力の画面を準備しています…" variant="inline" />
                </div>
              ) : null}
              {instance ? (
                <ConnectComponentsProvider connectInstance={instance}>
                  <ConnectAccountOnboarding
                    onExit={onClose}
                    onLoaderStart={() => setLoading(false)}
                    onLoadError={() => {
                      setLoading(false);
                      setError("入力の画面を読み込めませんでした");
                    }}
                    collectionOptions={{ fields: "currently_due" }}
                  />
                </ConnectComponentsProvider>
              ) : null}
            </div>
          )}

          <button
            type="button"
            onClick={onFallback}
            className="mx-auto mt-4 flex items-center gap-1 text-[12.5px] font-bold text-[#5f6d64] underline underline-offset-2"
          >
            うまく進まないときは、Stripe の画面で入力する
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
