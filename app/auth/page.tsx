"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSearchParamsNoSuspend } from "@/lib/use-search-params-no-suspend";
import { createClient } from "@/lib/supabase/client";
import { signUpWithEmail } from "@/app/auth/actions";
import { SIGNUP_NEXT_KEY } from "@/lib/signup-next";
import { safeInAppPath } from "@/lib/native/app-shell";
import { AuthPcPageLayout } from "@/components/auth/pc/AuthPcPageLayout";
import { AuthPcHeroPanel } from "@/components/auth/pc/AuthPcHeroPanel";
import { AuthPcFormContent } from "@/components/auth/pc/AuthPcFormContent";
import { AuthMobileBackground } from "@/components/auth/mobile/AuthMobileBackground";
import { AuthMobileFormContent } from "@/components/auth/mobile/AuthMobileFormContent";
import { AuthMobileExitBar } from "@/components/auth/mobile/AuthMobileExitBar";
import { isTurnstileEnabledOnClient } from "@/components/auth/TurnstileWidget";
import { signInWithProvider } from "@/lib/native/oauth";

type Tab = "login" | "signup";

function AuthPageContent() {
  const router = useRouter();
  const searchParams = useSearchParamsNoSuspend();
  const nextParam = searchParams.get("next") ?? searchParams.get("returnTo") ?? searchParams.get("redirect") ?? searchParams.get("callbackUrl");
  // 戻り先はこのサイトの中だけ（外部サイトや javascript: へ飛ばされないように）
  const safeNext = safeInAppPath(nextParam);
  const returnTo = safeNext.startsWith("/auth") ? "/" : safeNext;
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState<Tab>(tabParam === "signup" ? "signup" : "login");

  useEffect(() => {
    if (tabParam === "signup") setTab("signup");
    else if (tabParam === "login" || !tabParam) setTab("login");
  }, [tabParam]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupLoading, setSignupLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [website, setWebsite] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const turnstileEnabled = isTurnstileEnabledOnClient();

  const isAbortLikeError = (err: unknown): boolean => {
    if (err instanceof DOMException && err.name === "AbortError") return true;
    if (err instanceof Error) {
      return (
        err.name === "AbortError" ||
        /aborted/i.test(err.message) ||
        /operation was aborted/i.test(err.message)
      );
    }
    if (typeof err === "object" && err !== null && "name" in err) {
      return String((err as { name?: unknown }).name) === "AbortError";
    }
    return false;
  };

  const switchTab = (t: Tab) => {
    setTab(t);
    setCaptchaToken(null);
    setCaptchaResetKey((k) => k + 1);
    const url = new URL(window.location.href);
    if (t === "signup") url.searchParams.set("tab", "signup");
    else url.searchParams.delete("tab");
    window.history.replaceState({}, "", url.pathname + url.search);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (turnstileEnabled && !captchaToken) {
      setError("下の認証チェックを完了してください。");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      if (!supabase) {
        setError("エラーが発生しました。しばらくしてからもう一度お試しください。");
        setLoading(false);
        return;
      }

      const signInOptions =
        turnstileEnabled && captchaToken ? { captchaToken } : undefined;

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
        options: signInOptions,
      });

      if (signInError) {
        setLoading(false);
        setCaptchaToken(null);
        setCaptchaResetKey((k) => k + 1);
        // Next.js の開発オーバーレイを出さない（画面上の error 文言で案内）
        console.warn("[signIn] Supabase error:", signInError.message, signInError.code);
        if (signInError.message.includes("Invalid login credentials")) {
          setError("メールアドレスまたはパスワードが正しくありません");
        } else if (signInError.message.includes("Email not confirmed")) {
          setError("メールアドレスの確認がまだ完了していません。確認メールをご確認ください");
        } else if (/captcha/i.test(signInError.message)) {
          setError(
            turnstileEnabled
              ? "認証の確認に失敗しました。もう一度お試しください。"
              : "ボット対策（Turnstile）の設定が必要です。NEXT_PUBLIC_TURNSTILE_SITE_KEY を .env.local に追加して、開発サーバーを再起動してください。"
          );
        } else {
          const devMessage =
            process.env.NODE_ENV === "development"
              ? `${signInError.message} (${signInError.code || "unknown"})`
              : "エラーが発生しました。しばらくしてからもう一度お試しください。";
          setError(devMessage);
        }
        return;
      }

      try {
        await supabase.auth.getSession();
      } catch (sessionErr) {
        if (!isAbortLikeError(sessionErr)) {
          console.warn("getSession failed after sign-in:", sessionErr);
        }
      }

      window.location.assign(returnTo);
    } catch (err) {
      setLoading(false);
      if (isAbortLikeError(err)) {
        setError("ログインの確認が時間内に終わりませんでした。もう一度お試しください。");
        return;
      }
      setError("通信が途中で中断されました。時間をおいて、もう一度お試しください。");
    }
  };

  const startSocialLogin = async (provider: "google" | "apple") => {
    setError(null);
    if (provider === "google") setGoogleLoading(true);
    else setAppleLoading(true);
    try {
      const result = await signInWithProvider(provider, returnTo);
      if (result.error) setError(result.error);
      if (result.signedIn) {
        window.location.assign(returnTo);
        return;
      }
    } catch {
      const label = provider === "apple" ? "Apple" : "Google";
      setError(`${label}ログインを開始できませんでした。しばらくしてからもう一度お試しください。`);
    }
    if (provider === "google") setGoogleLoading(false);
    else setAppleLoading(false);
  };

  const handleGoogleLogin = () => {
    void startSocialLogin("google");
  };

  const handleAppleLogin = () => {
    void startSocialLogin("apple");
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedToTerms) {
      setSignupError("利用規約とプライバシーポリシーへの同意が必要です。");
      return;
    }
    if (turnstileEnabled && !captchaToken) {
      setSignupError("下の認証チェックを完了してください。");
      return;
    }
    setSignupError(null);
    setSignupLoading(true);
    // 確認メールのリンクは元の画面を覚えていないので、登録の前にいた画面を端末に覚えておく（初回の画面が戻す）
    try {
      if (returnTo !== "/") window.localStorage.setItem(SIGNUP_NEXT_KEY, returnTo);
      else window.localStorage.removeItem(SIGNUP_NEXT_KEY);
    } catch {
      /* ignore */
    }

    const result = await signUpWithEmail({
      email: signupEmail.trim().toLowerCase(),
      password: signupPassword,
      displayName: displayName.trim() || undefined,
      agreedToTerms,
      website,
      captchaToken: captchaToken ?? undefined,
      next: returnTo,
    });

    setSignupLoading(false);

    if (!result.ok) {
      setCaptchaToken(null);
      setCaptchaResetKey((k) => k + 1);
      setSignupError(result.message ?? "エラーが発生しました。しばらくしてからもう一度お試しください。");
      return;
    }

    // メール確認が無効（自動確認）でセッションが発行済みなら、そのままオンボーディングへ。
    // full navigation で Cookie セッションをクライアント／middleware に確実に反映させる。
    if (result.emailConfirmationRequired === false) {
      window.location.assign(returnTo !== "/" ? `/onboarding?next=${encodeURIComponent(returnTo)}` : "/onboarding");
      return;
    }

    router.push(`/auth/check-email?email=${encodeURIComponent(signupEmail.trim().toLowerCase())}`);
  };

  const formProps = {
    tab,
    switchTab,
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    error,
    loading,
    handleLogin,
    signupEmail,
    setSignupEmail,
    signupPassword,
    setSignupPassword,
    displayName,
    setDisplayName,
    signupError,
    signupLoading,
    agreedToTerms,
    setAgreedToTerms,
    website,
    setWebsite,
    onCaptchaToken: setCaptchaToken,
    captchaResetKey,
    handleSignup,
    googleLoading,
    appleLoading,
    handleGoogleLogin,
    handleAppleLogin,
  };

  return (
    <>
      <AuthMobileBackground />
      {/* PC: 上部ナビ＋左サイドバー内に収める（fixed だと入場アニメの transform で下端が切れる） */}
      <div className="relative z-[10] hidden min-h-0 min-[900px]:ml-20 min-[900px]:mt-[var(--mg-pc-top-nav-h)] min-[900px]:flex min-[900px]:h-[calc(100dvh-var(--mg-pc-top-nav-h))] min-[900px]:w-[calc(100%-5rem)]">
        <AuthPcPageLayout>
          <AuthPcHeroPanel />
          <AuthPcFormContent {...formProps} />
        </AuthPcPageLayout>
      </div>

      {/* モバイル: 水彩背景 + 新デザインフォーム（新規登録時は縦スクロール）
          app/template.tsx の包みが高さを持たないため、ここで画面の高さを決めてスクロールさせる */}
      <div
        className="relative h-[100dvh] min-h-0 flex-1 overflow-y-auto overscroll-y-contain min-[900px]:hidden"
        style={{
          scrollPaddingBottom:
            "calc(80px + 2.75rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <AuthMobileExitBar />
        <AuthMobileFormContent {...formProps} />
      </div>
    </>
  );
}

export default function AuthPage() {
  return <AuthPageContent />;
}
