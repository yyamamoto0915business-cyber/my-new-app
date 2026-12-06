"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { Check, ChevronDown, ClipboardList, CreditCard, ExternalLink, Globe, HelpCircle, IdCard, Landmark, MessageCircle, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { OrganizerWorkspacePageHeader } from "@/components/organizer/OrganizerWorkspacePageHeader";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { OrganizerPayoutsHero } from "@/components/organizer/payouts/OrganizerPayoutsHero";
import { isIosAppShell } from "@/lib/native/app-shell";
import { canUseNativeConnectOnboarding, openNativeConnectOnboarding } from "@/lib/native/stripe-connect-onboarding";
import { EmbeddedConnectOnboarding } from "@/components/organizer/payouts/EmbeddedConnectOnboarding";
import { useOrganizerBilling } from "@/hooks/use-organizer-billing";

function showStripeConnectResetCta(error: string | null): boolean {
  if (!error) return false;
  if (/Livemode requests must always be redirected via HTTPS/i.test(error)) return false;
  return (
    /Stripe 連携エラー/i.test(error) ||
    /保存されている Stripe 連携先/i.test(error) ||
    /連携先が、いまの秘密鍵/i.test(error) ||
    /not connected to your platform/i.test(error)
  );
}

function showStripeAppUrlHttpsHint(error: string | null): boolean {
  if (!error) return false;
  return /Livemode requests must always be redirected via HTTPS/i.test(error);
}

const SETUP_STEPS = [
  {
    key: "account",
    label: "アカウント連携",
    sub: "Stripeアカウントを作成、または既存のものをつなぐ",
    icon: "/organizer/payouts/step-account.png",
  },
  {
    key: "bank",
    label: "口座情報の登録",
    sub: "売上の振り込み先を登録する",
    icon: "/organizer/payouts/step-bank.png",
  },
  {
    key: "verify",
    label: "本人確認",
    sub: "審査が終わると受け取りが始まる",
    icon: "/organizer/payouts/step-verify.png",
  },
] as const;

const CONSULT_HREF = `/contact?category=payment&subject=${encodeURIComponent("売上受取設定について相談したい")}`;

/** この設定で受け取れるもの（カード払いのものすべて） */
const RECEIVABLES = ["参加チケット", "協賛金", "出店料", "レジのカード払い"] as const;

/** はじめる前に用意するもの（Stripe の入力で止まりやすいところ） */
const PREPARE = [
  { t: "本人確認の書類", s: "運転免許証・マイナンバーカード・パスポートのどれか", Icon: IdCard },
  { t: "振込先の口座", s: "売上を受け取る銀行口座（個人・法人どちらでも）", Icon: Landmark },
  { t: "活動がわかるページのURL", s: "公式サイトのほか、Instagram・X などの公開SNSで大丈夫です（なければ空けておけます）", Icon: Globe },
] as const;

const FAQ = [
  { q: "いつ振り込まれますか？", a: "カード払いの売上は、だいたい週1回、登録した口座へ自動で振り込まれます。当日すぐには入りません。" },
  { q: "審査はどれくらいかかりますか？", a: "数日かかることがあります。終わると、この画面が「受け取り中」になります。" },
  { q: "サイトもSNSもないときは？", a: "Stripe の「事業の説明」に、何を・どこで・どう売るかを書いてください。店舗ページを使うときは、先に公開してからURLを貼ってください。" },
  { q: "主催者プランとの違いは？", a: "主催者プラン（公開枠）とは別の設定です。チケット・協賛・出店料・レジのカード払いは、すべてこの1つの設定で受け取れます。現金はその場の受け取りです。" },
  { q: "手数料や振込の費用は？", a: "MachiGlyph の手数料は、それぞれの売上から引かれます。振込の費用は Stripe の利用規約に準じます。" },
] as const;


function PayoutIcon({
  src,
  size = 40,
  className = "",
}: {
  src: string;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 rounded-full object-contain ${className}`}
      style={{ width: size, height: size, maxWidth: size, maxHeight: size }}
      unoptimized
    />
  );
}

function getProgressState(organizer: {
  stripe_account_charges_enabled?: boolean;
  stripe_account_details_submitted?: boolean;
  stripe_account_started?: boolean;
}) {
  const charges = Boolean(organizer.stripe_account_charges_enabled);
  const details = Boolean(organizer.stripe_account_details_submitted);
  // Stripe の入力を途中まで進めた（アカウントがある）なら、アカウント連携は済み。続きは口座・本人確認
  const started = Boolean(organizer.stripe_account_started);
  return {
    account: charges || details || started,
    bank: details || charges,
    verify: charges,
  };
}

function StripeConnectErrorAlert({
  message,
  onReset,
  resetLoading,
  alertRef,
}: {
  message: string;
  onReset: () => void;
  resetLoading: boolean;
  alertRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={alertRef}
      className="org-payouts-alert org-payouts-alert--error scroll-mt-24"
      role="alert"
    >
      <p>{message}</p>
      {showStripeAppUrlHttpsHint(message) ? (
        <p className="mt-1.5 text-[11px] leading-snug opacity-90">
          Vercel の環境変数 <code className="rounded bg-white/90 px-1 py-0.5 text-[10px]">APP_URL</code> が{" "}
          <code className="text-[10px]">http://</code> で始まっていると本番で失敗します。{" "}
          <code className="text-[10px]">https://www.machiglyph.jp</code> のように <strong>https</strong>{" "}
          で保存し、再デプロイしてください。
        </p>
      ) : null}
      {showStripeConnectResetCta(message) ? (
        <button
          type="button"
          onClick={onReset}
          disabled={resetLoading}
          className="org-payouts-alert__btn mt-2 touch-manipulation"
        >
          {resetLoading ? "処理中..." : "連携をやり直す（古いStripeアカウント紐付けを消去）"}
        </button>
      ) : null}
    </div>
  );
}

export function OrganizerPayoutsPageBody() {
  const {
    data,
    loading,
    error,
    actionError,
    connectLoading,
    resetConnectLoading,
    handleConnect,
    handleResetStripeConnect,
    handleResetAndStartStripeConnect,
    setActionError,
    refetch,
  } = useOrganizerBilling();

  // MachiGlyph の画面の中で入力する（Stripe の画面へ移らない）。うまくいかなければ今までの Stripe の画面へ
  const [embedOpen, setEmbedOpen] = useState(false);
  const [embedStarting, setEmbedStarting] = useState(false);
  async function startEmbedded() {
    const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
    // iPhone アプリの中では、ウェブの部品は Stripe のログイン（別の窓）が開けず止まる。
    // Stripe の iPhone 用の部品が入ったアプリならそれで入力し、入る前のアプリは Stripe の画面で入力する
    const native = isIosAppShell();
    if (!publishableKey || (native && !(await canUseNativeConnectOnboarding()))) {
      void handleConnect();
      return;
    }
    setEmbedStarting(true);
    setActionError(null);
    const post = async (url: string) => {
      const res = await fetch(url, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return { ok: res.ok, ...j };
    };
    try {
      let created = await post("/api/connect/create-account");
      if (!created.ok) {
        setActionError(created.error ?? "受取設定を始められませんでした。時間をおいてもう一度お試しください。");
        return;
      }
      // 開く前に入力の画面が作れるか確かめる。試験用など古い連携が残っていたら、作り直してから開く
      const check = await post("/api/connect/account-session");
      if (!check.ok && check.code === "stripe_connect_mismatch") {
        const reset = await post("/api/connect/reset");
        if (!reset.ok) {
          setActionError(reset.error ?? "連携の作り直しに失敗しました");
          return;
        }
        created = await post("/api/connect/create-account");
        if (!created.ok) {
          setActionError(created.error ?? "受取設定を始められませんでした");
          return;
        }
      } else if (!check.ok) {
        setActionError(check.error ?? "入力の画面を開けませんでした");
        return;
      }
      if (native) {
        setEmbedStarting(false);
        const result = await openNativeConnectOnboarding(publishableKey);
        if (result === "failed") void handleConnect();
        else void refetch();
        return;
      }
      setEmbedOpen(true);
    } finally {
      setEmbedStarting(false);
    }
  }
  const actionAlertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!actionError) return;
    actionAlertRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [actionError]);

  function confirmAndResetStripeConnect() {
    const ok = window.confirm(
      "受取連携を解除します。参加費・協賛・レジのカード決済も同じ連携です。振込先を変えるだけなら、「振込日・口座を確認する」から口座を更新してください。よろしいですか？"
    );
    if (!ok) return;
    void handleResetStripeConnect();
  }

  function confirmAndResetAndStartStripeConnect() {
    const ok = window.confirm(
      "保存されている Stripe 連携を解除し、いまの環境で設定をやり直します。参加費・協賛・レジのカード決済も同じ連携です。よろしいですか？"
    );
    if (!ok) return;
    void handleResetAndStartStripeConnect();
  }

  const loadError =
    error && data && data.stripeConnectConfigured !== false ? error : null;

  if (loading) {
    return (
      <OrganizerPageShell
        className="org-payouts-page"
        contentClassName="mx-auto w-full max-w-3xl space-y-3"
      >
        <div className="h-12 animate-pulse rounded-xl bg-[#e4ede0] min-[900px]:h-16" />
        <div className="h-52 animate-pulse rounded-2xl bg-[#d8e8dc]" />
      </OrganizerPageShell>
    );
  }

  const isConnected = Boolean(data?.organizer.stripe_account_charges_enabled);
  const stripeConfigured = Boolean(data?.stripeConnectConfigured);
  const progress = data
    ? getProgressState(data.organizer)
    : { account: false, bank: false, verify: false };
  /** 入力は終わったが、まだ受け取りが有効になっていない（審査中） */
  const reviewing = !isConnected && Boolean(data?.organizer.stripe_account_details_submitted);

  return (
    <OrganizerPageShell
      className="org-payouts-page"
      contentClassName="mx-auto w-full max-w-3xl space-y-2.5 min-[900px]:space-y-3 min-[1100px]:max-w-6xl"
    >
      <OrganizerWorkspacePageHeader
        className="min-[900px]:hidden"
        compact
        title="売上受取設定"
        subtitle="カード売上を、登録した口座で受け取る設定です。"
      />
      <div className="hidden min-[900px]:block">
        <OrganizerPayoutsHero />
      </div>

      <div className="w-full space-y-2.5 min-[900px]:space-y-3">
        {loadError ? (
          <StripeConnectErrorAlert
            message={loadError}
            onReset={confirmAndResetAndStartStripeConnect}
            resetLoading={resetConnectLoading}
          />
        ) : null}

        {data && !stripeConfigured && (
          <div className="org-payouts-alert org-payouts-alert--warn">
            <p className="font-semibold">売上受取の決済連携が、サイト側でまだ有効になっていません</p>
            <p className="mt-1 text-[11px] leading-snug">
              本番の環境変数に{" "}
              <code className="rounded bg-white/80 px-1 py-0.5 text-[10px]">STRIPE_SECRET_KEY</code>{" "}
              を設定し、再デプロイしてください。
            </p>
          </div>
        )}

        {data && (
          <>
            {/* PC：左に設定の本体、右に用意するもの・相談・よくある質問 */}
            <div className="min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_21rem] min-[1100px]:items-start min-[1100px]:gap-4">
            <section
              className="overflow-hidden rounded-[22px] border border-[#e6e1d2] bg-white shadow-[0_6px_20px_rgba(22,56,40,0.07)]"
              aria-labelledby="payouts-main-heading"
            >
              {/* 上：何の設定か・いまの状態 */}
              <div className="flex items-start gap-3 px-4 pb-3 pt-4">
                <PayoutIcon src="/organizer/payouts/stripe-logo.png" size={40} className="!rounded-[12px]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">売上の受け取り</p>
                  <h2
                    id="payouts-main-heading"
                    className="mt-0.5 text-[18px] font-semibold leading-snug text-[#163828] [word-break:keep-all]"
                    style={{ fontFamily: "var(--font-serif-display), 'Shippori Mincho', serif" }}
                  >
                    カード払いの売上を、
                    <wbr />
                    口座で受け取る
                  </h2>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    isConnected
                      ? "bg-[#e6f4ea] text-[#1f6a42]"
                      : reviewing
                        ? "bg-[#e9eef6] text-[#33507a]"
                        : "border border-[#e7d39a] bg-[#fff8e6] text-[#7a5800]"
                  }`}
                >
                  {isConnected ? "受け取り中" : reviewing ? "審査中" : "未設定"}
                </span>
              </div>

              {/* 受け取れるもの */}
              <div className="flex flex-wrap gap-1.5 px-4 pb-3.5">
                {RECEIVABLES.map((r) => (
                  <span
                    key={r}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e6ece6] bg-[#f6faf7] px-2.5 py-1 text-[12px] font-semibold text-[#2f5a44]"
                  >
                    <Check className="h-3.5 w-3.5 text-[#2d7a4f]" aria-hidden />
                    {r}
                  </span>
                ))}
              </div>

              {isConnected ? (
                <div className="border-t border-[#f0ece2] px-4 pb-4 pt-3.5">
                  <div className="flex items-start gap-2.5 rounded-[14px] bg-[#e6f4ea] px-3.5 py-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2d7a4f] text-white" aria-hidden>
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#1f6a42]">受け取りが有効です</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#3d6b4d]">
                        カード払いの売上は、登録した口座へだいたい週1回、自動で振り込まれます。
                      </p>
                    </div>
                  </div>
                  {actionError ? (
                    <div className="mt-3">
                      <StripeConnectErrorAlert
                        message={actionError}
                        onReset={confirmAndResetAndStartStripeConnect}
                        resetLoading={resetConnectLoading}
                        alertRef={actionAlertRef}
                      />
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleConnect}
                    disabled={connectLoading || !stripeConfigured}
                    className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-[#dbe5dd] bg-white text-[14px] font-bold text-[#173f2c] disabled:opacity-50"
                  >
                    <Landmark className="h-4 w-4" aria-hidden />
                    {connectLoading ? "開いています…" : "振込日・口座を確認する"}
                    <ExternalLink className="h-3.5 w-3.5 text-[#8a968c]" aria-hidden />
                  </button>
                </div>
              ) : (
                <>
                  {/* 用意するもの（先に知っておくと途中で止まらない）。入力を始めたあとは出さない */}
                  {progress.account ? null : (
                  <div className="border-t border-[#f0ece2] bg-[#fffdf7] px-4 py-3.5 min-[1100px]:hidden">
                    <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#7a5f1c]">
                      <ClipboardList className="h-4 w-4" aria-hidden />
                      はじめる前に用意するもの
                      <span className="font-semibold text-[#a8956a]">（入力はおよそ10分）</span>
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {PREPARE.map((it) => (
                        <li key={it.t} className="flex items-start gap-2">
                          <it.Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#b0913f]" aria-hidden />
                          <span className="min-w-0 text-[13px] leading-snug text-[#3c4a41]">
                            <b className="font-bold text-[#163828]">{it.t}</b>
                            <span className="block text-[11.5px] text-[#7b877f]">{it.s}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  )}

                  {progress.account && !reviewing ? (
                    <p className="border-t border-[#f0ece2] bg-[#f6faf7] px-4 py-3 text-[13px] leading-relaxed text-[#2f5a44]">
                      途中まで入力されています。「続きから設定する」で、前の続きから再開できます。
                    </p>
                  ) : null}
                  {reviewing ? (
                    <p className="border-t border-[#f0ece2] bg-[#f4f7fb] px-4 py-3 text-[13px] leading-relaxed text-[#33507a]">
                      入力ありがとうございます。いま Stripe の審査を待っています。数日かかることがあり、終わるとこの画面が「受け取り中」になります。
                    </p>
                  ) : null}

                  {/* 手順：いまどこかを見せる */}
                  <ol className="border-t border-[#f0ece2] px-4 py-3.5 min-[1100px]:grid min-[1100px]:grid-cols-3 min-[1100px]:gap-3 min-[1100px]:px-5 min-[1100px]:py-5">
                    {SETUP_STEPS.map((step, i) => {
                      const done = progress[step.key];
                      const now = !done && SETUP_STEPS.slice(0, i).every((st) => progress[st.key]);
                      return (
                        <li
                          key={step.key}
                          className={`relative flex gap-3 pb-3 last:pb-0 min-[1100px]:flex-col min-[1100px]:gap-2 min-[1100px]:rounded-[16px] min-[1100px]:border min-[1100px]:p-4 ${
                            now
                              ? "min-[1100px]:border-[#2d7a4f] min-[1100px]:bg-[#f6faf7]"
                              : done
                                ? "min-[1100px]:border-[#d5e6da] min-[1100px]:bg-white"
                                : "min-[1100px]:border-[#ebeee8] min-[1100px]:bg-[#fbfbf9]"
                          }`}
                        >
                          {i < SETUP_STEPS.length - 1 ? (
                            <span
                              aria-hidden
                              className={`absolute left-[13px] top-7 h-[calc(100%-24px)] w-[2px] min-[1100px]:hidden ${done ? "bg-[#2d7a4f]" : "bg-[#e6ebe6]"}`}
                            />
                          ) : null}
                          <span
                            className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                              done
                                ? "bg-[#2d7a4f] text-white"
                                : now
                                  ? "border-2 border-[#2d7a4f] bg-white text-[#2d7a4f] shadow-[0_0_0_4px_rgba(45,122,79,0.12)]"
                                  : "border-2 border-[#e2e8e2] bg-white text-[#9aab9e]"
                            }`}
                          >
                            {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : i + 1}
                          </span>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <p className={`flex items-center gap-1.5 text-[14px] font-bold ${done || now ? "text-[#163828]" : "text-[#8a968c]"}`}>
                              {step.label}
                              {now ? (
                                <span className="rounded-full bg-[#173f2c] px-1.5 py-px text-[10px] font-bold text-[#f6ebc8]">いまここ</span>
                              ) : null}
                            </p>
                            <p className="text-[12px] leading-snug text-[#7b877f]">{step.sub}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  <div className="border-t border-[#f0ece2] px-4 pb-4 pt-3.5">
                    {actionError ? (
                      <div className="mb-3">
                        <StripeConnectErrorAlert
                          message={actionError}
                          onReset={confirmAndResetAndStartStripeConnect}
                          resetLoading={resetConnectLoading}
                          alertRef={actionAlertRef}
                        />
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void startEmbedded()}
                      disabled={connectLoading || embedStarting || !stripeConfigured}
                      className="flex h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[15px] font-bold text-[#f6ebc8] shadow-[0_6px_16px_rgba(14,42,29,0.22)] disabled:opacity-50"
                    >
                      <CreditCard className="h-4 w-4" aria-hidden />
                      {connectLoading || embedStarting ? "開いています…" : reviewing ? "入力した内容を確認する" : progress.account ? "続きから設定する" : "設定を始める"}
                    </button>
                    <p className="mt-2 flex items-start justify-center gap-1 text-center text-[11.5px] leading-relaxed text-[#7b877f]">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>
                        この画面の中で入力できます。内容は Stripe（世界中で使われている決済サービス）に直接送られます。事業の説明などは、MachiGlyph が先に入れておきます。途中でやめても、続きから再開できます。
                      </span>
                    </p>
                    {/* 困ったら運営へ（種類と件名を入れたお問い合わせを開く）。PC は右の欄 */}
                    <Link
                      href={CONSULT_HREF}
                      className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] border border-[#e6dcc0] bg-[#fffcf3] text-[13px] font-bold text-[#7a5f1c] min-[1100px]:hidden"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden />
                      設定で困ったら、運営に相談する
                    </Link>
                  </div>
                </>
              )}
            </section>

            {/* PC の右の欄 */}
            <aside className="hidden min-[1100px]:sticky min-[1100px]:top-24 min-[1100px]:grid min-[1100px]:gap-3" aria-label="設定の手引き">
              {!isConnected && !progress.account ? (
                <div className="rounded-[18px] border border-[#ecdcae] bg-[#fffdf7] px-4 py-4">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#7a5f1c]">
                    <ClipboardList className="h-4 w-4" aria-hidden />
                    はじめる前に用意するもの
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#a8956a]">入力はおよそ10分</p>
                  <ul className="mt-2.5 space-y-2">
                    {PREPARE.map((it) => (
                      <li key={it.t} className="flex items-start gap-2">
                        <it.Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#b0913f]" aria-hidden />
                        <span className="min-w-0 text-[13px] leading-snug text-[#3c4a41]">
                          <b className="font-bold text-[#163828]">{it.t}</b>
                          <span className="block text-[11.5px] text-[#7b877f]">{it.s}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {!isConnected ? (
                <Link
                  href={CONSULT_HREF}
                  className="flex items-center gap-3 rounded-[18px] border border-[#e6dcc0] bg-white px-4 py-3.5 hover:border-[#d9bc6e]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fbf3e1] text-[#a3812f]" aria-hidden>
                    <MessageCircle className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[13.5px] text-[#163828]">設定で困ったら、運営に相談</b>
                    <span className="block text-[11.5px] text-[#7b877f]">内容を書いて送ると、メールでお返事します</span>
                  </span>
                </Link>
              ) : null}
              <div className="rounded-[18px] border border-[#e6e1d2] bg-white">
                <p className="flex items-center gap-1.5 border-b border-[#f0ece2] px-4 py-3 text-[13px] font-bold text-[#163828]">
                  <HelpCircle className="h-4 w-4 text-[#b0913f]" aria-hidden />
                  よくある質問
                </p>
                <dl className="space-y-3 px-4 py-3.5">
                  {FAQ.map((f) => (
                    <div key={f.q}>
                      <dt className="text-[12.5px] font-bold text-[#163828]">{f.q}</dt>
                      <dd className="mt-0.5 text-[12px] leading-relaxed text-[#5f6d64]">{f.a}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0ece2] px-4 py-3">
                  <Link href="/organizer/settings/plan" className="text-[12px] font-bold text-[#2d7a4f] underline underline-offset-2">
                    主催者プラン・公開枠
                  </Link>
                  {isConnected || progress.account ? (
                    <button
                      type="button"
                      onClick={confirmAndResetStripeConnect}
                      disabled={resetConnectLoading}
                      className="text-[11.5px] font-semibold text-[#a14646] underline underline-offset-2 disabled:opacity-50"
                    >
                      {resetConnectLoading ? "処理中…" : "連携を解除する"}
                    </button>
                  ) : null}
                </div>
              </div>
            </aside>
            </div>

            {/* よくある質問（たたむ）。PC は右の欄に出す */}
            <section className="overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white min-[1100px]:hidden" aria-label="よくある質問">
              <details className="group [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4">
                  <HelpCircle className="h-4 w-4 text-[#b0913f]" aria-hidden />
                  <span className="flex-1 text-[13.5px] font-bold text-[#163828]">よくある質問</span>
                  <ChevronDown className="h-4 w-4 text-[#8a968c] transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <dl className="space-y-3 border-t border-[#f0ece2] px-4 py-3.5">
                  {FAQ.map((f) => (
                    <div key={f.q}>
                      <dt className="text-[13px] font-bold text-[#163828]">{f.q}</dt>
                      <dd className="mt-0.5 text-[12.5px] leading-relaxed text-[#5f6d64]">{f.a}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0ece2] px-4 py-3">
                  <Link href="/organizer/settings/plan" className="text-[12.5px] font-bold text-[#2d7a4f] underline underline-offset-2">
                    主催者プラン・公開枠はこちら
                  </Link>
                  {isConnected || progress.account ? (
                    <button
                      type="button"
                      onClick={confirmAndResetStripeConnect}
                      disabled={resetConnectLoading}
                      className="text-[12px] font-semibold text-[#a14646] underline underline-offset-2 disabled:opacity-50"
                    >
                      {resetConnectLoading ? "処理中…" : "連携を解除する"}
                    </button>
                  ) : null}
                </div>
              </details>
            </section>
          </>
        )}

        {embedOpen ? (
          <EmbeddedConnectOnboarding
            onClose={() => {
              setEmbedOpen(false);
              void refetch();
            }}
            onFallback={() => {
              setEmbedOpen(false);
              void handleConnect();
            }}
          />
        ) : null}

        {!data && !loading && error && (
          <p className="text-[12px] text-red-600 sm:text-sm">{error}</p>
        )}
      </div>
    </OrganizerPageShell>
  );
}
