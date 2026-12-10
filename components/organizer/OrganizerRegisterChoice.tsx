"use client";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  CalendarDays,
  Flag,
  HandHeart,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Store,
  Ticket,
  Trophy,
  UserCog,
} from "lucide-react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";


const MASCOT_SRC = "/organizer/games/hub-mascot.png";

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
    <div className="mg-wel mg-wel--embed -mx-4 -my-2 sm:-mx-6 min-[900px]:-mx-6 min-[900px]:-my-2.5">
      <div className="mg-wel__inner mg-wel__inner--wide">
        <div className="mg-wel__mascot-row" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={MASCOT_SRC} alt="" className="mg-wel__mascot" />
          <span className="mg-wel__bubble">
            いっしょに、
            <br />
            まちを盛り上げよう！
          </span>
        </div>
        <p className="mg-wel__eyebrow">FOR ORGANIZERS</p>
        <h1 className="mg-wel__title">主催者としてはじめる</h1>
        <p className="mg-wel__sub">
          まちのイベントや募集、お店の情報を載せて、申し込みから当日の受付までここでできます。
        </p>
        <p className="mg-wel__badge">
          <span>登録は無料</span>掲載1件までなら、ずっと0円
        </p>
        <div className="mg-wel__divider" aria-hidden>
          <span />
          <span />
          <span />
        </div>

        <form onSubmit={handleRegister} className="mg-wel__card mg-wel__narrow">
          <label htmlFor="organizer-name" className="mg-wel__label">
            表示する名前
          </label>
          <p className="mg-wel__field-hint">掲載のページに、主催者として出る名前です。団体名・活動名・お店の名前、どれでも大丈夫です（あとから変えられます）。</p>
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
            className="mg-wel__input"
          />
          {error ? (
            <p className="mg-wel__error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={busy} className="mg-wel__primary">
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
          <p className="mg-wel__note">このあと、すぐに掲載を作れます。アイコンや紹介文は、あとから主催者のプロフィールで。</p>
        </form>

        <section aria-labelledby="register-features-heading" className="mg-wel__narrow">
          <h2 id="register-features-heading" className="mg-wel__section">
            登録するとできること
          </h2>
          <ul className="mg-wel__features">
            {FEATURES.map(({ Icon, title, desc }) => (
              <li key={title} className="mg-wel__feature">
                <span className="mg-wel__feature-icon" aria-hidden>
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="mg-wel__feature-title">{title}</span>
                  <span className="mg-wel__feature-desc">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mg-wel__plan-note">
            FREE プランでは、公開できる掲載は1件まで。もっと載せたいときやゲームを作りたいときは、あとから主催者の「プラン」で変えられます。
          </p>
        </section>

        <section aria-labelledby="register-safety-heading" className="mg-wel__narrow">
          <h2 id="register-safety-heading" className="sr-only">
            安心して使うために
          </h2>
          <ul className="mg-wel__safety">
            {SAFETY.map(({ Icon, label }) => (
              <li key={label}>
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
