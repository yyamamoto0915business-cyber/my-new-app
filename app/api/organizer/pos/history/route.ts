import { NextRequest, NextResponse } from "next/server";
import { getPosMonthlyTotals, listPosSalesInRange, summarizePosSales } from "@/lib/db/pos";
import { isMonthKey, jstMonthKey, jstMonthRange, shiftMonth } from "@/lib/pos/jst";
import { authorizePosHistory } from "@/lib/pos/history-auth";

/** GET ?month=2026-12&eventId= : その月の売上（合計・会計の一覧）と、ここ12か月の月ごとの合計。STANDARD から */
export async function GET(request: NextRequest) {
  const auth = await authorizePosHistory();
  if (!auth.ok) return auth.res;
  const { supabase, organizerId } = auth;

  const thisMonth = jstMonthKey();
  const raw = request.nextUrl.searchParams.get("month");
  const month = isMonthKey(raw) && raw <= thisMonth ? raw : thisMonth;
  const eventId = request.nextUrl.searchParams.get("eventId") || null;

  try {
    const [sales, months] = await Promise.all([
      listPosSalesInRange(supabase, organizerId, { ...jstMonthRange(month), eventId }),
      getPosMonthlyTotals(supabase, organizerId, { fromMonth: shiftMonth(thisMonth, -11), toMonth: thisMonth, eventId }),
    ]);
    const refundedYen = sales.filter((s) => s.status === "refunded").reduce((n, s) => n + s.totalYen, 0);
    return NextResponse.json(
      { month, thisMonth, summary: summarizePosSales(sales), refundedYen, sales, months },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    console.error("pos history GET:", e);
    return NextResponse.json({ error: "売上の取得に失敗しました" }, { status: 500 });
  }
}
