"use client";

import { useEffect, useState } from "react";

type Preview = { total: number; alreadySent: number; emails: string[] };
type Result = { sent: number; skipped: number; failed: number };

/** iPhone のタッチ決済の公開のお知らせ（Apple の決まり 6.3）。送る前に人数とメールの宛先を確かめられる */
export function TapToPayLaunchPanel({ message }: { message: { title: string; body: string; link: string } }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [armed, setArmed] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load() {
    setError(null);
    const res = await fetch("/api/admin/announcements/tap-to-pay", { cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (!res.ok) setError(json?.error ?? "読めませんでした");
    else setPreview(json as Preview);
  }

  useEffect(() => {
    void load();
  }, []);

  async function send() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/announcements/tap-to-pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "SEND" }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) setError(json?.error ?? "送れませんでした");
      else setResult(json as Result);
      setArmed(false);
      await load();
    } finally {
      setSending(false);
    }
  }

  async function copyEmails() {
    if (!preview) return;
    await navigator.clipboard.writeText(preview.emails.join(", "));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const remaining = preview ? preview.total - preview.alreadySent : 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <h2 className="text-base font-bold">iPhoneのタッチ決済の公開</h2>
      <p className="text-sm text-slate-600">
        App Store で 1.0.5 を公開してから送ってください（Apple の決まりで、公開と同じときに知らせます）。
      </p>

      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-bold">{message.title}</p>
        <p className="mt-1 text-slate-700">{message.body}</p>
        <p className="mt-1 text-xs text-slate-500">押すと開く画面：{message.link}</p>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {preview ? (
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-slate-500">宛先</dt><dd className="text-lg font-bold">{preview.total}人</dd></div>
          <div><dt className="text-slate-500">もう届いた</dt><dd className="text-lg font-bold">{preview.alreadySent}人</dd></div>
          <div><dt className="text-slate-500">これから送る</dt><dd className="text-lg font-bold">{remaining}人</dd></div>
        </dl>
      ) : (
        <p className="text-sm text-slate-500">読みこんでいます…</p>
      )}

      {result ? (
        <p className="text-sm text-emerald-700">
          送りました：{result.sent}人（もう届いていた {result.skipped}人・失敗 {result.failed}人）
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!armed ? (
          <button
            type="button"
            disabled={!preview || remaining === 0 || sending}
            onClick={() => setArmed(true)}
            className="h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-40"
          >
            ベルとプッシュで送る
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={sending}
              onClick={() => void send()}
              className="h-10 rounded-lg bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-40"
            >
              {sending ? "送っています…" : `本当に${remaining}人へ送る`}
            </button>
            <button type="button" onClick={() => setArmed(false)} className="h-10 rounded-lg border px-4 text-sm">
              やめる
            </button>
          </>
        )}
        <button
          type="button"
          disabled={!preview?.emails.length}
          onClick={() => void copyEmails()}
          className="h-10 rounded-lg border border-slate-300 px-4 text-sm disabled:opacity-40"
        >
          {copied ? "コピーしました" : `メールの宛先をコピー（${preview?.emails.length ?? 0}件・BCC 用）`}
        </button>
      </div>
    </section>
  );
}
