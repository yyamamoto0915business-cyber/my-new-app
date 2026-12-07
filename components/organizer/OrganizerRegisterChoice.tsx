"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  CalendarDays,
  Flag,
  HandHeart,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Sprout,
  Store,
  Ticket,
  Trophy,
  UserCog,
} from "lucide-react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";


const BG_SRC = "/organizer/register-bg-hd.jpg";

/** 登録するとできること（今ある機能だけを書く） */
const FEATURES: { Icon: LucideIcon; title: string; desc: string }[] = [
  { Icon: CalendarDays, title: "イベントを掲載", desc: "1日だけの催しも、期間の企画も" },
  { Icon: HandHeart, title: "ボランティア募集", desc: "スタッフの応募の受付と連絡も" },
  { Icon: Ticket, title: "参加申し込み・参加パス", desc: "当日は QR で受付できる" },
  { Icon: Trophy, title: "スタンプラリー・クイズ", desc: "まち歩きのゲームを作れる" },
  { Icon: Store, title: "お店・キッチンカー", desc: "メニューや出店予定を載せる" },
  { Icon: MessageCircle, title: "参加者とメッセージ", desc: "質問や相談に直接答えられる" },
];

const SAFETY: { Icon: LucideIcon; label: string }[] = [
  { Icon: UserCog, label: "公開する連絡先は自分で選べる" },
  { Icon: Flag, label: "困った投稿・相手は通報・ブロック" },
  { Icon: ShieldCheck, label: "通報は運営が24時間以内に確認" },
];

/**
 * 未登録ユーザー向け：表示する名前を1つ入れて登録 →「新しく掲載」へ。
 * 個人・団体・お店で分けない（どれを選んでも中身は同じで、迷わせるだけだったため）。
 */
export function OrganizerRegisterChoice() {
  const { user } = useSupabaseUser();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 名前の初期値（利用者として使っている名前）
  useEffect(() => {
    if (touched || !user) return;
    const meta = user.user_metadata ?? {};
    const initial = ((meta.display_name as string | undefined) ?? (meta.name as string | undefined) ?? "").trim();
    if (initial) setName(initial.slice(0, 60));
  }, [user, touched]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const organizationName = name.trim();
    if (!organizationName) {
      setError("表示する名前を入れてください");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/organizer/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "登録に失敗しました");
      // 主催者の画面は登録状態をサーバーで見るので、ページごと開き直す
      window.location.assign("/organizer/new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登録に失敗しました");
      setLoading(false);
    }
  };

  const busy = loading;

  return (
    <div className="relative -mx-4 -my-2 overflow-hidden sm:-mx-6 min-[1100px]:-mx-6 min-[1100px]:-my-2.5">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[260px] min-[1100px]:h-[300px]" aria-hidden>
        <Image
          src={BG_SRC}
          alt=""
          fill
          priority
          quality={88}
          className="object-cover object-[center_32%]"
          sizes="(min-width: 1100px) 1200px, 100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-[#f6f7f3]/80 to-[#f6f7f3]" />
      </div>

      <div className="relative z-10 mx-auto max-w-[880px] px-4 pb-[calc(96px+env(safe-area-inset-bottom,0px))] pt-6 sm:px-6 min-[1100px]:pb-10 min-[1100px]:pt-8">
        <header className="text-center">
          <span
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#2e8a5a] shadow-[0_2px_12px_rgba(46,138,90,0.18)] ring-1 ring-[#d7e8dd]"
            aria-hidden
          >
            <Sprout className="h-5 w-5" strokeWidth={2.1} />
          </span>
          <h1 className="mt-3 text-[23px] font-bold tracking-tight text-[#1e3828] min-[1100px]:text-[28px]">
            主催者としてはじめる
          </h1>
          <p className="mx-auto mt-2 max-w-[460px] text-[13px] leading-[1.75] text-[#4a6858] min-[1100px]:text-[14px]">
            まちのイベントや募集、お店の情報を載せて、申し込みや当日の受付まで管理できます。
            <strong className="font-semibold text-[#2e6b4a]">登録は無料</strong>です。
          </p>
        </header>

        <form onSubmit={handleRegister} className="mx-auto mt-6 max-w-[520px] rounded-[18px] border border-[#e3e8e2] bg-white p-4 shadow-[0_6px_24px_rgba(30,56,40,0.06)] min-[1100px]:p-5">
          <label htmlFor="organizer-name" className="block text-[14px] font-bold text-[#1e3828]">
            表示する名前
          </label>
          <p className="mt-0.5 text-[12px] leading-[1.6] text-[#6a7a70]">
            団体名・活動名・お店の名前、どれでも大丈夫です。あとから変えられます。
          </p>
          <input
            id="organizer-name"
            type="text"
            value={name}
            onChange={(e) => {
              setTouched(true);
              setName(e.target.value);
              setError(null);
            }}
            maxLength={60}
            placeholder="例：まちマルシェ実行委員会"
            autoComplete="organization"
            enterKeyHint="go"
            className="mt-2.5 h-12 w-full rounded-xl border border-[#dfe6e0] bg-[#fafbf9] px-3.5 text-[16px] text-[#1e3828] outline-none placeholder:text-[#a3b0a7] focus:border-[#2e8a5a] focus:bg-white"
          />
          {error ? (
            <p className="mt-2 text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="mt-3.5 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#2e8a5a] px-5 text-[15px] font-bold text-white shadow-[0_4px_14px_rgba(46,138,90,0.28)] transition hover:bg-[#277a4f] active:translate-y-px disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                登録しています…
              </>
            ) : (
              <>
                無料ではじめる
                <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
          <p className="mt-2 text-center text-[11.5px] leading-[1.6] text-[#7a8a80]">
            このあと、すぐに掲載を作れます。アイコンや紹介文は、あとから主催者のプロフィールで。
          </p>
        </form>

        <section aria-labelledby="register-features-heading" className="mt-7">
          <h2 id="register-features-heading" className="mb-2.5 text-[13px] font-bold text-[#1e3828]">
            登録するとできること
          </h2>
          <ul className="grid grid-cols-2 gap-2 min-[1100px]:grid-cols-3 min-[1100px]:gap-3">
            {FEATURES.map(({ Icon, title, desc }) => (
              <li
                key={title}
                className="flex items-start gap-2.5 rounded-[14px] border border-[#e8ece6] bg-white/90 px-3 py-3"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f1f6f2] text-[#2e8a5a]" aria-hidden>
                  <Icon className="h-4 w-4" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold leading-snug text-[#1e3828]">{title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#6a7a70]">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 rounded-[12px] bg-[#f3f6f1] px-3.5 py-2.5 text-[12px] leading-[1.7] text-[#4a5a50]">
            まずは無料の FREE プランではじめられます（公開できる掲載は1件まで）。
            もっと載せたいときや、ゲームを作りたいときは、あとから主催者の「プラン」で変えられます。
          </p>
        </section>

        <section aria-labelledby="register-safety-heading" className="mt-7">
          <h2 id="register-safety-heading" className="sr-only">
            安心して使うために
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {SAFETY.map(({ Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-2.5 rounded-[12px] border border-[#e3ece5] bg-white/80 px-3 py-2.5 text-[12px] font-medium text-[#2f4a3b]"
              >
                <Icon className="h-4 w-4 shrink-0 text-[#2e8a5a]" strokeWidth={2} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
