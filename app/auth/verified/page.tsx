"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthResultScreen, authResultButtonClass } from "@/components/auth/auth-result-screen";
import { isIosBrowser } from "@/lib/native/app-shell";

export default function VerifiedPage() {
  // iPhone のブラウザ（Gmail の中など）で開いたときは、アプリへ引きつぐリンクを先に用意しておく
  // （押してから読みこむと、アプリを開く操作として扱われないことがある）
  const [appUrl, setAppUrl] = useState<string | null>(null);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (!isIosBrowser()) return;
    setIsIos(true);
    let alive = true;
    void fetch("/api/auth/app-handoff", { method: "POST", cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as { url?: string }) : null))
      .then((j) => {
        if (alive && j?.url) setAppUrl(j.url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (isIos && appUrl) {
    return (
      <AuthResultScreen
        icon="check"
        title="登録が完了しました"
        description="メールアドレスの確認ができました。MachiGlyph アプリで登録したときは、下のボタンでアプリに戻ると、そのままログインした状態で続けられます。"
      >
        <a href={appUrl} className={authResultButtonClass.primary}>
          MachiGlyph アプリで続ける
        </a>
        <Link href="/" className={authResultButtonClass.secondary}>
          このままブラウザで使う
        </Link>
      </AuthResultScreen>
    );
  }

  return (
    <AuthResultScreen
      icon="check"
      title="登録が完了しました"
      description="メールアドレスの確認が完了しました。つづいて使い方を選び、プロフィールを整えましょう。"
    >
      <Link href="/" className={authResultButtonClass.primary}>
        はじめる
      </Link>
      <Link href="/events" className={authResultButtonClass.secondary}>
        まずはイベントを見る
      </Link>
    </AuthResultScreen>
  );
}
