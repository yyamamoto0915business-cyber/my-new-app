"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, QrCode } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

const CODE_LENGTH = 6;

/** 全角・小文字・空白やハイフンが混ざっても、半角の英大文字と数字だけにする */
function cleanCode(value: string): string {
  return value
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);
}

const COPY = {
  ja: {
    title: "参加コードで参加",
    desc: "主催者から聞いた6文字のコードを入れてください。",
    label: "参加コード",
    join: "参加する",
    searching: "探しています…",
    notFound: "このコードのゲームが見つかりません。文字をもう一度お確かめください。",
    network: "通信できませんでした。電波のよい所でもう一度お試しください。",
    whereTitle: "コードはどこに書いてある？",
    whereBody: "会場のポスターや受付の案内、主催者からのお知らせに書いてあります。",
    qrBody: "QRコードがあるときは、スマホのカメラで読むだけで参加できます。",
  },
  en: {
    title: "Join with a code",
    desc: "Enter the 6-character code from the organizer.",
    label: "Join code",
    join: "Join",
    searching: "Searching…",
    notFound: "No game matches this code. Please check the letters and try again.",
    network: "Couldn’t connect. Please try again where the signal is better.",
    whereTitle: "Where do I find the code?",
    whereBody: "It’s on posters at the venue, at the reception desk, or in the organizer’s announcements.",
    qrBody: "If there’s a QR code, just scan it with your phone’s camera to join.",
  },
} as const;

/** 参加コードを入れて、ゲームに参加する（QR を読めないとき）。 */
export default function PlayCodePage() {
  const router = useRouter();
  const { locale } = useLanguage();
  const t = COPY[locale === "en" ? "en" : "ja"];
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 同じコードで何度も自動で探しにいかない */
  const triedRef = useRef<string | null>(null);

  useEffect(() => {
    const input = inputRef.current;
    // 画面の準備が終わる前に打った文字は、入力欄に残っているので拾う（電波が弱いと準備に時間がかかる）。
    const typedEarly = input?.value ?? "";
    // 参加パスの「コードを入れて始める」から来たときは、コードを入れておく。
    const fromUrl = new URLSearchParams(window.location.search).get("code");
    if (typedEarly) onChange(typedEarly);
    else if (fromUrl) onChange(fromUrl);
    input?.focus();
    // 最初の1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function find(value: string) {
    if (busy || value.length < 4) return;
    triedRef.current = value;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/play/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      const json = (await res.json().catch(() => ({}))) as { joinPath?: string };
      if (!res.ok || !json.joinPath) {
        setError(t.notFound);
        setBusy(false);
        return;
      }
      router.push(json.joinPath);
    } catch {
      setError(t.network);
      setBusy(false);
    }
  }

  function onChange(raw: string) {
    const next = cleanCode(raw);
    // 入力欄は React に値を持たせない（持たせると、準備中に打った文字が消える）。直した文字はここで入れ直す。
    const input = inputRef.current;
    if (input && input.value !== next) input.value = next;
    setCode(next);
    setError(null);
    // 6文字そろったら、そのまま探しにいく
    if (next.length === CODE_LENGTH && triedRef.current !== next) void find(next);
  }

  const activeIndex = Math.min(code.length, CODE_LENGTH - 1);

  return (
    <main className="mx-auto w-full max-w-[26rem] px-5 pb-10 pt-6 text-center min-[1100px]:pt-12">
      <span
        className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf6ee] text-[#2d7a4f]"
        aria-hidden
      >
        <KeyRound className="h-6 w-6" />
      </span>
      <h1 className="mt-3 text-[1.35rem] font-bold tracking-[0.04em] text-[#1e2818]">{t.title}</h1>
      <p className="mt-1.5 text-[0.9rem] leading-relaxed text-[#566358]">{t.desc}</p>

      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          void find(code);
        }}
      >
        {/* 見えるのは6つのマス。実際の入力は上に重ねた透明な欄で受ける（貼り付け・予測変換もそのまま使える） */}
        <label className="relative block cursor-text" onClick={() => inputRef.current?.focus()}>
          <span className="sr-only">{t.label}</span>
          <div className="grid grid-cols-6 gap-2" aria-hidden>
            {Array.from({ length: CODE_LENGTH }).map((_, i) => {
              const char = code[i] ?? "";
              const active = focused && !busy && i === activeIndex && code.length < CODE_LENGTH;
              return (
                <div
                  key={i}
                  className={[
                    "flex aspect-[4/5] items-center justify-center rounded-[0.8rem] border-[1.5px] bg-white text-[1.6rem] font-extrabold text-[#1e2818] transition-colors",
                    error
                      ? "border-[#e7a3a3]"
                      : active
                        ? "border-[#2d7a4f] shadow-[0_0_0_3px_rgba(45,122,79,0.14)]"
                        : char
                          ? "border-[#9cc7ab]"
                          : "border-[#d5e2d8]",
                  ].join(" ")}
                >
                  {char}
                  {active && !char ? <span className="h-7 w-[2px] animate-pulse rounded bg-[#2d7a4f]" /> : null}
                </div>
              );
            })}
          </div>
          <input
            ref={inputRef}
            defaultValue=""
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={CODE_LENGTH * 2}
            aria-label={t.label}
            aria-invalid={error ? true : undefined}
            className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-[0.01] outline-none"
          />
        </label>

        {error ? (
          <p role="alert" className="mt-3 text-[0.85rem] font-semibold leading-relaxed text-[#b42318]">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || code.length < 4}
          className="mt-4 h-[3.25rem] w-full rounded-[0.95rem] bg-[#2d7a4f] text-[1rem] font-bold text-white shadow-[0_6px_16px_rgba(45,122,79,0.22)] transition active:scale-[0.99] disabled:bg-[#9fc2ad] disabled:shadow-none"
        >
          {busy ? t.searching : t.join}
        </button>
      </form>

      <section className="mt-7 rounded-[1rem] border border-[#e3eee6] bg-white/80 p-4 text-left">
        <h2 className="text-[0.85rem] font-bold text-[#1e2818]">{t.whereTitle}</h2>
        <p className="mt-1 text-[0.82rem] leading-relaxed text-[#566358]">{t.whereBody}</p>
        <p className="mt-2.5 flex items-start gap-2 text-[0.82rem] leading-relaxed text-[#566358]">
          <QrCode className="mt-[2px] h-4 w-4 shrink-0 text-[#2d7a4f]" aria-hidden />
          <span>{t.qrBody}</span>
        </p>
      </section>
    </main>
  );
}
