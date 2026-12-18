"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthEmailError } from "@/lib/auth-email-errors";
import { AuthResultScreen, authResultButtonClass } from "@/components/auth/auth-result-screen";
import { getSignupEmailRedirectTo } from "@/lib/site-url";
import { isIosAppShell } from "@/lib/native/app-shell";
import { TurnstileWidget, isTurnstileEnabledOnClient } from "@/components/auth/TurnstileWidget";

function CheckEmailContent() {
  const searchParams = useSearchParams();
  const emailFromQuery = searchParams.get("email") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [justSentEmail, setJustSentEmail] = useState<string | null>(null);
  // ロボット確認（キーがあるときだけ）。しるしは1回しか使えないので、送るたびに出し直す
  const turnstileEnabled = isTurnstileEnabledOnClient();
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  // サーバーでは分からないので、画面が出てから見る（初めの表示がずれないように）
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    setInApp(isIosAppShell());
  }, []);
  const hasEmail = emailFromQuery.trim().length > 0 || !!justSentEmail;
  const emailToUse = hasEmail
    ? (emailFromQuery.trim() || justSentEmail || "").toLowerCase()
    : emailInput.trim().toLowerCase();

  const handleResend = async () => {
    const email = emailToUse;
    if (!email) {
      setError("メールアドレスを入力してください。");
      return;
    }
    if (turnstileEnabled && !captchaToken) {
      setError("下の認証チェックを完了してください。");
      return;
    }
    const token = captchaToken ?? undefined;
    setCaptchaToken(null);
    setCaptchaResetKey((k) => k + 1);
    setError(null);
    setResendLoading(true);
    const supabase = createClient();
    if (!supabase) {
      setError("通信に失敗しました。時間をおいてもう一度お試しください。");
      setResendLoading(false);
      return;
    }
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: getSignupEmailRedirectTo(),
        captchaToken: token,
      },
    });
    setResendLoading(false);
    if (resendError) {
      setError(mapAuthEmailError(resendError, "resend"));
      return;
    }
    if (!hasEmail) {
      setJustSentEmail(email);
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", `/auth/check-email?email=${encodeURIComponent(email)}`);
      }
    }
  };

  return (
    <AuthResultScreen
      icon="mail"
      title={hasEmail ? "確認メールを送信しました" : "確認メールを再送する"}
      description={
        hasEmail
          ? "入力したメールアドレスに確認メールを送りました。通常は1分以内に届きます。メール内のリンクを開いて登録を完了してください。"
          : "登録に使ったメールアドレスを入力してください。確認メールを再送します。"
      }
      note={
        hasEmail
          ? inApp
            ? "メールのリンクを開くと、ブラウザに「登録が完了しました」が出ます。そこで「まちのはアプリで続ける」を押すと、このアプリにログインした状態で戻れます。届かない場合は迷惑メールフォルダもご確認ください。"
            : "届かない場合は迷惑メールフォルダもご確認ください。数分待っても届かないときは下のボタンから再送できます。"
          : undefined
      }
      error={error ?? undefined}
    >
      {!hasEmail && (
        <input
          type="email"
          value={emailInput}
          onChange={(e) => setEmailInput(e.target.value)}
          placeholder="メールアドレスを入力"
          className="h-12 w-full min-h-[var(--mg-touch-min)] rounded-xl border border-[var(--mg-line)] bg-[var(--mg-paper)] px-4 text-base text-[var(--mg-ink)] placeholder:text-[var(--mg-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mg-accent)]/40"
        />
      )}
      <Link href="/auth" className={authResultButtonClass.primary}>
        ログイン画面に戻る
      </Link>
      <TurnstileWidget key={`resend-${captchaResetKey}`} onToken={setCaptchaToken} className="flex justify-center" />
      <button
        type="button"
        onClick={handleResend}
        disabled={resendLoading}
        className={authResultButtonClass.secondary}
      >
        {resendLoading ? "送信中..." : "メールを再送する"}
      </button>
    </AuthResultScreen>
  );
}

export default function CheckEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen-dvh items-center justify-center bg-[var(--mg-paper)]">
          <p className="text-sm text-[var(--mg-muted)]">読み込み中...</p>
        </div>
      }
    >
      <CheckEmailContent />
    </Suspense>
  );
}
