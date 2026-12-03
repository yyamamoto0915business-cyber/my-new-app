"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { SocialLoginButtons } from "@/components/auth/SocialLoginButtons";
import { AuthMobileFormShell } from "./AuthMobileFormShell";

type Tab = "login" | "signup";

type Props = {
  tab: Tab;
  switchTab: (tab: Tab) => void;
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
  error: string | null;
  loading: boolean;
  handleLogin: (e: React.FormEvent) => void;
  signupEmail: string;
  setSignupEmail: (v: string) => void;
  signupPassword: string;
  setSignupPassword: (v: string) => void;
  displayName: string;
  setDisplayName: (v: string) => void;
  signupError: string | null;
  signupLoading: boolean;
  agreedToTerms: boolean;
  setAgreedToTerms: (v: boolean) => void;
  website: string;
  setWebsite: (v: string) => void;
  onCaptchaToken: (token: string | null) => void;
  captchaResetKey: number;
  handleSignup: (e: React.FormEvent) => void;
  googleLoading: boolean;
  appleLoading: boolean;
  handleGoogleLogin: () => void;
  handleAppleLogin: () => void;
};

const labelClass = "mb-1.5 block text-[13px] font-semibold text-[#1d3a2b]";

/** 横いっぱいの入力欄（iPhone で拡大されないよう 16px） */
const inputClass =
  "h-12 w-full rounded-[14px] border border-[#e2d9c4] bg-[#fffdf8] px-4 text-[16px] text-[#1d3a2b] placeholder:text-[#b3a98f] focus-visible:border-[#c9a54e] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3e6bf]";

function SubmitButton({
  loading,
  label,
  loadingLabel,
  disabled,
}: {
  loading: boolean;
  label: string;
  loadingLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="flex h-[52px] w-full items-center justify-center rounded-[14px] border border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[15.5px] font-bold tracking-[0.06em] text-[#f6ebc8] shadow-[0_8px_20px_rgba(23,63,44,0.22)] transition active:scale-[0.99] disabled:opacity-55"
    >
      {loading ? loadingLabel : label}
    </button>
  );
}

const linkClass = "font-semibold text-[#2f6b4a] underline decoration-[#c9b98f] underline-offset-4";

export function AuthMobileFormContent({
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
  onCaptchaToken,
  captchaResetKey,
  handleSignup,
  googleLoading,
  appleLoading,
  handleGoogleLogin,
  handleAppleLogin,
}: Props) {
  const isLogin = tab === "login";

  // Apple・Google をいちばん上に（いちばん手軽なので）。下に「または メールアドレスで」
  const social = (
    <SocialLoginButtons
      size="mobile"
      divider="bottom"
      dividerLabel="または メールアドレスで"
      appleLoading={appleLoading}
      googleLoading={googleLoading}
      onApple={handleAppleLogin}
      onGoogle={handleGoogleLogin}
    />
  );

  return (
    <AuthMobileFormShell tab={tab} switchTab={switchTab}>
      {isLogin ? (
        <form onSubmit={handleLogin} className="space-y-3.5">
          {social}

          <div>
            <label htmlFor="auth-mobile-email" className={labelClass}>
              メールアドレス
            </label>
            <input
              id="auth-mobile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="auth-mobile-password" className={labelClass}>
              パスワード
            </label>
            <div className="relative">
              <input
                id="auth-mobile-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="パスワード"
                autoComplete="current-password"
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-[#9a8f74]"
                aria-label={showPassword ? "パスワードを隠す" : "パスワードを表示"}
              >
                {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
              </button>
            </div>
            <p className="mt-1.5 text-right text-[12.5px]">
              <Link href="/auth/reset-password" className={linkClass}>
                パスワードを忘れた方
              </Link>
            </p>
          </div>

          {error ? <p className="text-sm leading-relaxed text-red-600">{error}</p> : null}

          <TurnstileWidget key={`login-${captchaResetKey}`} onToken={onCaptchaToken} className="flex justify-center" />

          <SubmitButton loading={loading} label="ログインする" loadingLabel="ログインしています…" />

          <p className="pt-1 text-center text-[12px] text-[#7a7262]">
            ログインできないときは{" "}
            <Link href="/contact" className={linkClass}>
              お問い合わせ
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={handleSignup} className="space-y-3.5">
          {/* ボット用ハニーポット（視覚的に隠す） */}
          <div aria-hidden className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
            <label htmlFor="auth-mobile-signup-website">Website</label>
            <input
              id="auth-mobile-signup-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {social}

          <div>
            <label htmlFor="auth-mobile-signup-name" className={labelClass}>
              ニックネーム <span className="font-normal text-[#9a8f74]">（あとで変えられます）</span>
            </label>
            <input
              id="auth-mobile-signup-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="例：まちのはなこ"
              maxLength={40}
              autoComplete="nickname"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="auth-mobile-signup-email" className={labelClass}>
              メールアドレス
            </label>
            <input
              id="auth-mobile-signup-email"
              type="email"
              value={signupEmail}
              onChange={(e) => setSignupEmail(e.target.value)}
              required
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="auth-mobile-signup-password" className={labelClass}>
              パスワード <span className="font-normal text-[#9a8f74]">（8文字以上）</span>
            </label>
            <input
              id="auth-mobile-signup-password"
              type="password"
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              required
              minLength={8}
              placeholder="パスワードを決める"
              autoComplete="new-password"
              className={inputClass}
            />
            <p className="mt-1.5 text-[12px] text-[#7a7262]">登録すると、確認のメールが届きます。</p>
          </div>

          {signupError ? <p className="text-sm leading-relaxed text-red-600">{signupError}</p> : null}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-[14px] border border-[#ece3cf] bg-[#fffdf8] px-3 py-3">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#1f4a35]"
            />
            <span className="text-[13px] leading-snug text-[#3a3631]">
              <Link href="/terms" target="_blank" className={linkClass}>
                利用規約
              </Link>
              と
              <Link href="/privacy" target="_blank" className={linkClass}>
                プライバシーポリシー
              </Link>
              に同意する
            </span>
          </label>

          <TurnstileWidget key={`signup-${captchaResetKey}`} onToken={onCaptchaToken} className="flex justify-center" />

          <SubmitButton
            loading={signupLoading}
            label={agreedToTerms ? "無料で登録する" : "同意して登録する"}
            loadingLabel="登録しています…"
            disabled={!agreedToTerms}
          />
        </form>
      )}
    </AuthMobileFormShell>
  );
}
