"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { Check, ExternalLink, Nfc, ReceiptText, Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TapAcceptedCards } from "@/components/organizer/tap-to-pay/TapAcceptedCards";

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

export type PosPayDone = {
  /** 領収書を作るための会計 ID */
  saleId?: string;
  method: "cash" | "online" | "tap";
  payYen: number;
  changeYen: number | null;
  pointsUsed: number;
};

/**
 * レジのお支払いを、画面いっぱいに1つだけ見せる。
 * - 待っている：大きな金額と、お客様に向けて読み取ってもらう大きな QR（スマホ払い）
 * - 終わった：大きなチェックと金額・おつり（少しすると自動で閉じる）
 */
export function PosPaySheet(
  props:
    | {
        mode: "online" | "tap";
        payYen: number;
        checkoutUrl?: string;
        /** カードタッチ：うまくいかなかったときの説明と、もう一度かざす */
        tapProblem?: string | null;
        tapRunning?: boolean;
        /** 会計中の段階（準備中・かざす・処理中）と準備の進み具合 */
        tapStage?: { stage: string | null; progress: number | null } | null;
        onRetry?: () => void;
        /** 使えないカード（JCB など）のとき：同じ会計をスマホ払いに切りかえる */
        onSwitchToWallet?: (() => void) | null;
        switching?: boolean;
        /** 領収書を作るための会計 ID（読み取れなかったときも領収書を渡せるように） */
        saleId?: string;
        cancelling: boolean;
        cancelLabel: string;
        onCancel: () => void;
        children?: React.ReactNode;
      }
    | { mode: "done"; done: PosPayDone; onClose: () => void }
) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  /** 領収書の QR を出している間は、自動で閉じない */
  const [receiptOpen, setReceiptOpen] = useState(false);

  // 開いている間は後ろの画面をスクロールさせない
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const onClose = props.mode === "done" ? props.onClose : null;
  // おつりを渡す間は長めに出しておく
  const closeAfter = props.mode === "done" && (props.done.changeYen ?? 0) > 0 ? 6000 : 2600;
  useEffect(() => {
    if (!onClose || receiptOpen) return;
    const t = window.setTimeout(onClose, closeAfter);
    return () => window.clearTimeout(t);
  }, [onClose, closeAfter, receiptOpen]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-[#f7f6f1]"
      role="dialog"
      aria-modal="true"
      aria-label={props.mode === "done" ? "お支払い完了" : "お支払いを待っています"}
    >
      {props.mode === "done" ? (
        <>
        <button
          type="button"
          onClick={props.onClose}
          className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
        >
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#2d7a4f] text-white shadow-[0_10px_30px_rgba(45,122,79,0.3)]">
            <Check className="h-11 w-11" strokeWidth={3} aria-hidden />
          </span>
          <p className="mt-2 text-[15px] font-bold text-[#2d7a4f]">
            {props.done.method === "cash" ? "会計が終わりました" : "お支払いが終わりました"}
          </p>
          <p className="text-[44px] font-bold leading-none tabular-nums text-[#163828]">{yen(props.done.payYen)}</p>
          {props.done.method === "cash" && props.done.changeYen !== null && props.done.changeYen > 0 ? (
            <p className="mt-2 rounded-[16px] bg-white px-6 py-3 text-[15px] font-bold text-[#7a5800] shadow-[0_4px_14px_rgba(22,56,40,0.06)]">
              おつり <span className="ml-1 text-[28px] tabular-nums text-[#163828]">{yen(props.done.changeYen)}</span>
            </p>
          ) : null}
          {props.done.pointsUsed > 0 ? (
            <p className="text-[13px] text-[#5f6d64]">{props.done.pointsUsed}pt 使いました</p>
          ) : null}
          <p className="mt-6 text-[12px] text-[#8a968c]">タップすると、すぐレジに戻ります</p>
        </button>
        {props.done.saleId ? (
          <div className="shrink-0 px-5 pb-[calc(18px+env(safe-area-inset-bottom,0px))]">
            <ReceiptButton saleId={props.done.saleId} onOpenChange={setReceiptOpen} />
          </div>
        ) : null}
        </>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 pb-4 pt-[calc(28px+env(safe-area-inset-top,0px))] text-center">
            <p className="text-[13px] font-bold tracking-[0.1em] text-[#b0913f]">お会計</p>
            <p className="mt-1 text-[48px] font-bold leading-none tabular-nums text-[#163828]">{yen(props.payYen)}</p>

            {props.mode === "online" && props.checkoutUrl ? (
              <>
                <div className="mt-6 rounded-[24px] bg-white p-5 shadow-[0_10px_30px_rgba(22,56,40,0.08)]">
                  <QRCodeSVG value={props.checkoutUrl} size={236} level="M" />
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-[16px] font-bold text-[#163828]">
                  <Smartphone className="h-5 w-5 text-[#2d7a4f]" aria-hidden />
                  お客様のスマホで読み取ってもらう
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#5f6d64]">
                  Apple Pay・Google Pay・カードで払えます。払い終わると、この画面は自動で切りかわります
                </p>
              </>
            ) : (
              <>
                <span className="mt-8 flex h-28 w-28 items-center justify-center rounded-full bg-white shadow-[0_10px_30px_rgba(22,56,40,0.08)]">
                  <Nfc className="h-14 w-14 text-[#173f2c]" aria-hidden />
                </span>
                {props.tapStage?.stage === "preparing" || props.tapStage?.stage === "updating" ? (
                  <>
                    <p className="mt-4 text-[16px] font-bold text-[#163828]">iPhone のタッチ決済を準備しています…</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#5f6d64]">もうすぐ使えます。このままお待ちください</p>
                    {props.tapStage.progress != null ? (
                      <div className="mt-3 h-2 w-full max-w-[260px] overflow-hidden rounded-full bg-[#e3ece5]">
                        <div className="h-full rounded-full bg-[#2d7a4f]" style={{ width: `${Math.max(4, Math.round(props.tapStage.progress * 100))}%` }} />
                      </div>
                    ) : null}
                  </>
                ) : props.tapStage?.stage === "processing" ? (
                  <>
                    <p className="mt-4 text-[16px] font-bold text-[#163828]">お支払いを処理しています…</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#5f6d64]">結果が出るまで、そのままお待ちください</p>
                  </>
                ) : (
                  <>
                    <p className="mt-4 text-[16px] font-bold text-[#163828]">この iPhone に、カードかスマホをかざしてもらう</p>
                    <TapAcceptedCards className="mt-3" />
                  </>
                )}
                {props.tapProblem ? (
                  <div className="mt-4 w-full max-w-[420px] rounded-[14px] border border-[#f0d6c4] bg-[#fff8f3] px-4 py-3 text-left">
                    <p className="text-[13px] leading-relaxed text-[#8a3f1c]">{props.tapProblem}</p>
                    {props.onSwitchToWallet ? (
                      <button
                        type="button"
                        onClick={props.onSwitchToWallet}
                        disabled={props.tapRunning || props.switching || props.cancelling}
                        className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-[#1f7a4a] text-[14.5px] font-bold text-white disabled:opacity-50"
                      >
                        <Smartphone className="h-4 w-4" aria-hidden />
                        {props.switching ? "切りかえています…" : "スマホ払いに切りかえる（JCB も使える）"}
                      </button>
                    ) : null}
                    {props.onRetry ? (
                      <button
                        type="button"
                        onClick={props.onRetry}
                        disabled={props.tapRunning || props.switching}
                        className={
                          props.onSwitchToWallet
                            ? "mt-2 h-11 w-full rounded-[12px] border border-[#cfdcd3] bg-white text-[14px] font-bold text-[#173f2c] disabled:opacity-50"
                            : "mt-2.5 h-11 w-full rounded-[12px] bg-[#173f2c] text-[14px] font-bold text-white disabled:opacity-50"
                        }
                      >
                        もう一度かざしてもらう
                      </button>
                    ) : null}
                    {props.saleId ? (
                      <div className="mt-2">
                        <ReceiptButton saleId={props.saleId} onOpenChange={setReceiptOpen} />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#eaf1ec] px-3.5 py-1.5 text-[12.5px] font-bold text-[#2d7a4f]">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2d7a4f] opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#2d7a4f]" />
              </span>
              お支払いを待っています
            </p>

            {props.children ? <div className="mt-4 w-full max-w-[420px] text-left">{props.children}</div> : null}
          </div>

          <div className="shrink-0 border-t border-[#e6e1d2] bg-white px-5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] pt-3">
            <div className="mx-auto flex max-w-[420px] flex-col gap-2">
              <button
                type="button"
                onClick={props.onCancel}
                disabled={props.cancelling}
                className={cn(
                  "h-12 w-full rounded-[14px] border border-[#f0c9c0] bg-white text-[15px] font-bold text-[#a3341f]",
                  props.cancelling && "opacity-60"
                )}
              >
                {props.cancelling ? "やめています…" : props.cancelLabel}
              </button>
              {props.mode === "online" && props.checkoutUrl ? (
                <a
                  href={props.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 py-1 text-[12.5px] font-bold text-[#5f6d64] underline underline-offset-2"
                >
                  このスマホで決済ページを開く
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>,
    document.body
  );
}

/** お客様に領収書を渡す：押すと、お客様のスマホで読み取る QR を出す（承認でも、読み取れなかったときでも） */
function ReceiptButton({ saleId, onOpenChange }: { saleId: string; onOpenChange: (open: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setLoading(true);
    setError(null);
    onOpenChange(true);
    try {
      const res = await fetch(`/api/organizer/pos/sales/${encodeURIComponent(saleId)}/receipt`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
      if (!res.ok || !json.path) throw new Error(json.error || "領収書を作れませんでした");
      setUrl(`${window.location.origin}${json.path}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "領収書を作れませんでした");
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }

  function close() {
    setUrl(null);
    onOpenChange(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        disabled={loading}
        className="mx-auto flex h-12 w-full max-w-[420px] items-center justify-center gap-2 rounded-[14px] border border-[#cfe0d4] bg-white text-[15px] font-bold text-[#1f5c3c] disabled:opacity-60"
      >
        <ReceiptText className="h-5 w-5" aria-hidden />
        {loading ? "領収書を用意しています…" : "領収書を渡す"}
      </button>
      {error ? <p className="mt-1.5 text-center text-[12.5px] text-[#a3341f]">{error}</p> : null}
      {url ? (
        <div className="fixed inset-0 z-[210] flex flex-col items-center justify-center bg-[#f7f6f1] px-6 text-center" role="dialog" aria-modal="true" aria-label="領収書の QR">
          <button
            type="button"
            onClick={close}
            aria-label="閉じる"
            className="absolute right-4 top-[calc(14px+env(safe-area-inset-top,0px))] flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#163828] shadow-[0_4px_14px_rgba(22,56,40,0.08)]"
          >
            <X className="h-5 w-5" />
          </button>
          <p className="text-[13px] font-bold tracking-[0.1em] text-[#b0913f]">領収書</p>
          <div className="mt-4 rounded-[24px] bg-white p-5 shadow-[0_10px_30px_rgba(22,56,40,0.08)]">
            <QRCodeSVG value={url} size={236} level="M" />
          </div>
          <p className="mt-4 text-[16px] font-bold text-[#163828]">お客様のスマホで読み取ってもらう</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[#5f6d64]">領収書がスマホで開きます。ほかの人には見えないリンクです</p>
          <button
            type="button"
            onClick={close}
            className="mt-8 h-12 w-full max-w-[320px] rounded-[14px] bg-[#173f2c] text-[15px] font-bold text-white"
          >
            渡しました
          </button>
        </div>
      ) : null}
    </>
  );
}
