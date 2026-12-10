"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatYen, type PosSale, type PosSalesSummary } from "@/lib/pos/types";
import { MascotLoading } from "@/components/common/MascotLoading";

type MonthTotal = { month: string; totalYen: number; saleCount: number };

type HistoryResponse = {
  month: string;
  thisMonth: string;
  summary: PosSalesSummary;
  refundedYen: number;
  sales: PosSale[];
  months: MonthTotal[];
};

function monthLabel(month: string, withYear = true): string {
  const [y, m] = month.split("-");
  return withYear ? `${y}年${Number(m)}月` : `${Number(m)}月`;
}

function shift(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function methodLabel(method: PosSale["paymentMethod"]): string {
  return method === "cash" ? "現金" : method === "tap" ? "iPhone のタッチ決済" : "スマホ払い";
}

/** 日本時間の「12/9(火) 14:05」 */
function formatJst(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** アプリの中ではダウンロードが効かないので、共有シート（「ファイルに保存」・メール）で渡す */
async function deliverCsv(blob: Blob, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: "text/csv" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (isTouch && typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      // 共有できなければダウンロードに回す
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}

export function OrganizerPosHistoryPage() {
  const [month, setMonth] = useState<string | null>(null);
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvNote, setCsvNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = month ? `?month=${month}` : "";
    fetch(`/api/organizer/pos/history${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "売上を読みこめませんでした");
        return json as HistoryResponse;
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "売上を読みこめませんでした");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const current = data?.month ?? month;
  const thisMonth = data?.thisMonth ?? null;
  const months = useMemo(() => data?.months ?? [], [data]);
  const maxTotal = useMemo(() => Math.max(1, ...months.map((m) => m.totalYen)), [months]);
  const oldest = months[0]?.month ?? null;

  const handleCsv = useCallback(async () => {
    if (!current) return;
    setCsvBusy(true);
    setCsvNote(null);
    try {
      const res = await fetch(`/api/organizer/pos/history/csv?month=${current}`, { cache: "no-store" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || "CSV を作れませんでした");
      }
      const blob = await res.blob();
      const result = await deliverCsv(blob, `machiglyph-sales-${current}.csv`);
      if (result === "downloaded") setCsvNote("CSV をダウンロードしました");
    } catch (e) {
      setCsvNote(e instanceof Error ? e.message : "CSV を作れませんでした");
    } finally {
      setCsvBusy(false);
    }
  }, [current]);

  const summary = data?.summary;
  const sales = data?.sales ?? [];

  return (
    <div className="org-pos-history">
      <div className="org-pos-history__top">
        <Link href="/organizer/pos" className="org-pos-history__back">
          <ChevronLeft className="size-4" aria-hidden />
          レジ
        </Link>
        <h1 className="org-pos-history__title">これまでの売上</h1>
      </div>

      {months.length > 0 ? (
        <section className="org-pos-history__card" aria-label="月ごとの売上">
          <div className="org-pos-history__chart">
            {months.map((m) => {
              const h = Math.round((m.totalYen / maxTotal) * 100);
              const active = m.month === current;
              return (
                <button
                  key={m.month}
                  type="button"
                  className={cn("org-pos-history__bar", active && "is-active")}
                  onClick={() => setMonth(m.month)}
                  aria-label={`${monthLabel(m.month)} ${formatYen(m.totalYen)}`}
                  aria-pressed={active}
                >
                  <span className="org-pos-history__bar-track">
                    <span
                      className="org-pos-history__bar-fill"
                      style={{ height: `${m.totalYen > 0 ? Math.max(4, h) : 0}%` }}
                    />
                  </span>
                  <span className="org-pos-history__bar-label">{monthLabel(m.month, false)}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="org-pos-history__card">
        <div className="org-pos-history__month-row">
          <button
            type="button"
            className="org-pos-history__nav"
            aria-label="前の月"
            disabled={!current || (oldest != null && current <= oldest) || loading}
            onClick={() => current && setMonth(shift(current, -1))}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <h2 className="org-pos-history__month">{current ? monthLabel(current) : "　"}</h2>
          <button
            type="button"
            className="org-pos-history__nav"
            aria-label="次の月"
            disabled={!current || !thisMonth || current >= thisMonth || loading}
            onClick={() => current && setMonth(shift(current, 1))}
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>

        {error ? (
          <p className="org-pos-history__error">{error}</p>
        ) : loading && !data ? (
          <MascotLoading label="売上を読みこんでいます…" />
        ) : summary ? (
          <div className={cn("org-pos-history__body", loading && "is-loading")}>
            <div className="org-pos-history__total">
              <span className="org-pos-history__total-yen">{formatYen(summary.totalYen)}</span>
              <span className="org-pos-history__total-count">{summary.saleCount}件</span>
            </div>
            <dl className="org-pos__breakdown org-pos-history__breakdown">
              <div>
                <dt>現金</dt>
                <dd>{formatYen(summary.cashYen)}</dd>
              </div>
              <div>
                <dt>カード・スマホ</dt>
                <dd>{formatYen(summary.onlineYen)}</dd>
              </div>
              <div>
                <dt>MachiGlyph の手数料</dt>
                <dd>{formatYen(summary.platformFeeYen)}</dd>
              </div>
              <div>
                <dt>返金（合計に含まず）</dt>
                <dd>{formatYen(data?.refundedYen ?? 0)}</dd>
              </div>
            </dl>
            {summary.pointsDiscountYen > 0 ? (
              <p className="org-pos__fee">
                ポイント割引: −{formatYen(summary.pointsDiscountYen)}（商品ごとの金額は割引前）
              </p>
            ) : null}

            <div className="org-pos-history__csv">
              <button
                type="button"
                className="org-pos-history__csv-btn"
                onClick={() => void handleCsv()}
                disabled={csvBusy || loading}
              >
                <Download className="size-4" aria-hidden />
                {csvBusy ? "CSV を作っています…" : `${current ? monthLabel(current, false) : ""}の CSV`}
              </button>
              <p className="org-pos__muted">
                1行に商品1つ。Excel・Numbers・会計ソフトでそのまま開けます。
                {csvNote ? <span className="org-pos-history__csv-note">{csvNote}</span> : null}
              </p>
            </div>

            <h3 className="org-pos__detail-heading">商品ごと</h3>
            {summary.byProduct.length > 0 ? (
              <ul className="org-pos__by-product">
                {summary.byProduct.map((row) => (
                  <li key={`${row.productId ?? row.productName}`}>
                    <span>{row.productName}</span>
                    <span>
                      {row.quantity}点 / {formatYen(row.totalYen)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="org-pos__muted">この月の売上はありません</p>
            )}

            {sales.length > 0 ? (
              <>
                <h3 className="org-pos__detail-heading">会計（{sales.length}件）</h3>
                <ul className="org-pos__history">
                  {sales.map((sale) => {
                    const isRefunded = sale.status === "refunded";
                    const itemsText = (sale.items ?? [])
                      .map((it) => `${it.productName}×${it.quantity}`)
                      .join("・");
                    return (
                      <li key={sale.id} className={cn(isRefunded && "is-refunded")}>
                        <div className="org-pos__history-body">
                          <div className="org-pos__history-main">
                            <span className="org-pos__history-method">
                              {methodLabel(sale.paymentMethod)}
                              {isRefunded ? <span className="org-pos__history-badge">返金済み</span> : null}
                            </span>
                            <span className="org-pos__history-amount">{formatYen(sale.totalYen)}</span>
                          </div>
                          <div className="org-pos__history-sub">
                            <span className="org-pos__history-items">
                              {itemsText}
                              {sale.pointsUsed > 0
                                ? `${itemsText ? " · " : ""}${sale.pointsUsed}pt${sale.pointsDiscountYen > 0 ? `（−${formatYen(sale.pointsDiscountYen)}）` : ""}`
                                : ""}
                            </span>
                            <span className="org-pos__muted">{formatJst(sale.paidAt)}</span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
