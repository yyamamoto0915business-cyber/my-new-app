import type { ReactNode } from "react";

export type ReceiptItem = { product_name: string; unit_price_yen: number; quantity: number; line_total_yen: number };
export type ReceiptViewProps = {
  shopName: string;
  eventTitle: string | null;
  when: string;
  status: { label: string; tone: "ok" | "ng" | "wait" };
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  pointsUsed: number | null;
  totalYen: number;
  method: string;
  paymentMethod: string;
  cashReceivedYen: number | null;
  cashChangeYen: number | null;
};

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const dateText = (iso: string) =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

/** レジの会計のデジタル領収書の見た目（app/receipt/[token] から使う） */
export function ReceiptView(p: ReceiptViewProps): ReactNode {
  const { shopName, eventTitle, when, status, items, subtotal, discount, method } = p;
  return (
    <main className="min-h-[100dvh] bg-[#f7f6f1] px-5 pb-[calc(32px+env(safe-area-inset-bottom,0px))] pt-[calc(28px+env(safe-area-inset-top,0px))] text-[#163828]">
      <div className="mx-auto w-full max-w-[440px]">
        <p className="text-center text-[12px] font-bold tracking-[0.2em] text-[#b0913f]">RECEIPT</p>
        <h1 className="mt-1 text-center text-[22px] font-bold">領収書</h1>

        <section className="mt-5 rounded-[20px] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(22,56,40,0.06)]">
          <p className="text-[17px] font-bold leading-snug">{shopName}</p>
          {eventTitle ? <p className="mt-0.5 text-[13px] text-[#5f6d64]">{eventTitle}</p> : null}
          <p className="mt-2 text-[12.5px] tabular-nums text-[#5f6d64]">{dateText(when)}</p>

          <p
            className={
              status.tone === "ok"
                ? "mt-4 inline-flex rounded-full bg-[#eaf1ec] px-3 py-1 text-[13px] font-bold text-[#2d7a4f]"
                : status.tone === "ng"
                  ? "mt-4 inline-flex rounded-full bg-[#fff1ec] px-3 py-1 text-[13px] font-bold text-[#a3341f]"
                  : "mt-4 inline-flex rounded-full bg-[#f6f1e2] px-3 py-1 text-[13px] font-bold text-[#7a5800]"
            }
          >
            {status.label}
          </p>

          <ul className="mt-4 divide-y divide-[#eee9db] border-y border-[#eee9db]">
            {items.map((item, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                <span className="min-w-0">
                  {item.product_name}
                  {item.quantity > 1 ? (
                    <span className="ml-1.5 text-[12px] text-[#5f6d64]">
                      {yen(item.unit_price_yen)} × {item.quantity}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums">{yen(item.line_total_yen)}</span>
              </li>
            ))}
          </ul>

          <dl className="mt-3 space-y-1.5 text-[13.5px]">
            {discount > 0 ? (
              <>
                <div className="flex justify-between text-[#5f6d64]">
                  <dt>小計</dt>
                  <dd className="tabular-nums">{yen(subtotal)}</dd>
                </div>
                <div className="flex justify-between text-[#5f6d64]">
                  <dt>ポイント割引{p.pointsUsed ? `（${p.pointsUsed}pt）` : ""}</dt>
                  <dd className="tabular-nums">−{yen(discount)}</dd>
                </div>
              </>
            ) : null}
            <div className="flex items-baseline justify-between pt-1">
              <dt className="text-[14px] font-bold">合計</dt>
              <dd className="text-[26px] font-bold tabular-nums">{yen(p.totalYen)}</dd>
            </div>
            <div className="flex justify-between text-[#5f6d64]">
              <dt>お支払い方法</dt>
              <dd>{method}</dd>
            </div>
            {p.paymentMethod === "cash" && p.cashReceivedYen != null ? (
              <>
                <div className="flex justify-between text-[#5f6d64]">
                  <dt>お預かり</dt>
                  <dd className="tabular-nums">{yen(p.cashReceivedYen)}</dd>
                </div>
                <div className="flex justify-between text-[#5f6d64]">
                  <dt>おつり</dt>
                  <dd className="tabular-nums">{yen(p.cashChangeYen ?? 0)}</dd>
                </div>
              </>
            ) : null}
          </dl>
        </section>

        <p className="mt-4 text-center text-[11.5px] leading-relaxed text-[#8a968c]">
          この画面は保存しておけます（スクリーンショットなど）。
          <br />
          お問い合わせは {shopName} へ。
        </p>
        <p className="mt-6 text-center text-[11px] tracking-[0.18em] text-[#b5ad95]">MACHIGLYPH</p>
      </div>
    </main>
  );
}
