/**
 * iPhone のタッチ決済で「使える／使えない」払い方の表示（レジ・かざし方の説明で同じものを使う）。
 * 主催者の受取アカウントで受けるので、JCB はまだ使えない（受取アカウントに jcb_payments が付けられないため・2026-12-08）。
 * JCB が使えるようになったら USABLE に足して、UNUSABLE から外す。
 */
const USABLE = ["Visa", "Mastercard", "American Express"];
const UNUSABLE = ["JCB", "Suica などの交通系", "iD", "QUICPay", "PayPay"];

export function TapAcceptedCards({ className = "" }: { className?: string }) {
  return (
    <div className={`w-full max-w-[420px] rounded-[12px] bg-white/70 px-3.5 py-2.5 text-left text-[12.5px] leading-relaxed ${className}`}>
      <p className="text-[#1f5a3a]">
        <span className="mr-1.5 inline-block rounded-full bg-[#e3f1e8] px-2 py-[1px] text-[11.5px] font-bold">使える</span>
        <span className="font-bold">{USABLE.join("・")}</span>
        <span className="text-[#5f6d64]">（タッチ決済のマーク付きのカード／Apple Pay などに入れたもの）</span>
      </p>
      <p className="mt-1 text-[#8a3f1c]">
        <span className="mr-1.5 inline-block rounded-full bg-[#fbe8dc] px-2 py-[1px] text-[11.5px] font-bold">使えない</span>
        {UNUSABLE.join("・")}
      </p>
    </div>
  );
}

/** 使えない種類のカード（JCB など）を読んだときの Stripe の文か */
export function isUnsupportedCardMessage(message?: string): boolean {
  const m = (message ?? "").toLowerCase();
  return m.includes("not supported") || m.includes("card_not_supported");
}

/** 読み取り・支払いの失敗を、お店の人がお客様に伝えやすい日本語にする（Stripe の英語の文から判定） */
export function tapFailureMessage(message?: string): string {
  const m = (message ?? "").toLowerCase();
  if (isUnsupportedCardMessage(message)) {
    return `このカードは使えません。JCB は「スマホ払い」に切りかえると使えます。${USABLE.join("・")} なら、このままかざせます。`;
  }
  if (m.includes("insufficient")) return "カードの残高・利用枠が足りないため、払えませんでした。ほかのカードか、ほかの払い方でお願いしてください。";
  if (m.includes("expired")) return "カードの有効期限が切れているため、払えませんでした。ほかのカードでお願いしてください。";
  if (m.includes("declined")) return "カード会社に断られました。ほかのカードか、ほかの払い方でお願いしてください。";
  if (m.includes("on_behalf_of") || m.includes("capability")) {
    return "受取設定がまだ iPhone のタッチ決済に対応していません。運営に連絡してください。いまはほかの払い方を使ってください。";
  }
  if (m.includes("timed out") || m.includes("timeout")) return "時間内に読み取れませんでした。もう一度かざしてもらってください。";
  return "うまく読み取れませんでした。もう一度かざしてもらうか、ほかの払い方を使ってください。";
}
