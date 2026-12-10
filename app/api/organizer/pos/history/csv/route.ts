import { NextRequest, NextResponse } from "next/server";
import { listPosSalesInRange } from "@/lib/db/pos";
import { formatJstDateTime, isMonthKey, jstMonthKey, jstMonthRange } from "@/lib/pos/jst";
import { authorizePosHistory } from "@/lib/pos/history-auth";
import type { PosSale } from "@/lib/pos/types";

const METHOD: Record<PosSale["paymentMethod"], string> = { cash: "現金", online: "スマホ払い", tap: "iPhone のタッチ決済" };
const STATUS: Record<PosSale["status"], string> = { paid: "支払い済み", refunded: "返金済み", pending: "支払い待ち", cancelled: "取り消し" };

function cell(v: string | number): string {
  // 文字の先頭が = + - @ だと Excel が式として動かすので、頭に ' をつける
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** GET ?month=2026-12 : その月の会計を、商品1行ずつの CSV で（Excel で文字化けしないよう BOM つき）。STANDARD から */
export async function GET(request: NextRequest) {
  const auth = await authorizePosHistory();
  if (!auth.ok) return auth.res;
  const { supabase, organizerId } = auth;

  const raw = request.nextUrl.searchParams.get("month");
  const month = isMonthKey(raw) ? raw : jstMonthKey();
  const eventId = request.nextUrl.searchParams.get("eventId") || null;

  try {
    const sales = (await listPosSalesInRange(supabase, organizerId, { ...jstMonthRange(month), eventId })).reverse();
    const eventIds = [...new Set(sales.map((s) => s.eventId).filter((v): v is string => Boolean(v)))];
    const titles = new Map<string, string>();
    if (eventIds.length > 0) {
      const { data } = await supabase.from("events").select("id, title").in("id", eventIds);
      for (const e of (data ?? []) as Array<{ id: string; title: string | null }>) titles.set(e.id, e.title ?? "");
    }

    const header = ["日時", "会計番号", "支払い方法", "状態", "イベント", "商品", "単価", "数量", "小計", "会計の合計", "ポイント割引", "MachiGlyph の手数料", "受け取る金額"];
    const lines = [header.map(cell).join(",")];
    for (const s of sales) {
      const items = s.items && s.items.length > 0 ? s.items : [null];
      items.forEach((it, i) => {
        const first = i === 0;
        lines.push(
          [
            formatJstDateTime(s.paidAt),
            s.id.slice(0, 8),
            METHOD[s.paymentMethod] ?? s.paymentMethod,
            STATUS[s.status] ?? s.status,
            s.eventId ? (titles.get(s.eventId) ?? "") : "",
            it?.productName ?? "",
            it?.unitPriceYen ?? "",
            it?.quantity ?? "",
            it?.lineTotalYen ?? "",
            first ? s.totalYen : "",
            first ? s.pointsDiscountYen : "",
            first ? s.platformFeeYen : "",
            first ? s.organizerNetYen : "",
          ]
            .map(cell)
            .join(",")
        );
      });
    }
    const body = "﻿" + lines.join("\r\n") + "\r\n";
    const filename = `machiglyph-sales-${month}.csv`;
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("pos history csv:", e);
    return NextResponse.json({ error: "CSV を作れませんでした" }, { status: 500 });
  }
}
