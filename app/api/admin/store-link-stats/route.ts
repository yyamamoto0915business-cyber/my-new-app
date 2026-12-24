import { NextRequest, NextResponse } from "next/server";
import { requireDeveloperAdminWithSupabase } from "@/lib/auth/admin";
import { createRouteSupabaseClient } from "@/lib/supabase/route";
import { createAdminClient } from "@/lib/supabase/admin";

type StoreRow = { id: string; name: string; address: string | null; booking_url: string | null; line_url: string | null; status: string };

/** 「北海道札幌市…」→「北海道」 */
function prefOf(address: string | null): string {
  const m = address?.trim().match(/^(東京都|北海道|(?:京都|大阪)府|[^\s都道府県]{2,3}県)/);
  return m?.[1] ?? "";
}

/** 日本時間の今日から days 日前（その日を含む）の日付。0 ならしぼらない */
function sinceDay(days: number): string | null {
  if (!days) return null;
  const jst = new Date(Date.now() + 9 * 3600_000);
  jst.setUTCDate(jst.getUTCDate() - (days - 1));
  return jst.toISOString().slice(0, 10);
}

/**
 * GET ?days=7|30|0：予約・LINE のリンクがある公開中のお店ごとに、見られた数と押された数（開発者の管理者だけ）。
 * どのお店のページから申し込みに進んだかを見るため（アフィリエイトの代わりに掲載など）。
 */
export async function GET(req: NextRequest) {
  const supabase = createRouteSupabaseClient(req, NextResponse.next());
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  const auth = await requireDeveloperAdminWithSupabase(supabase);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.status === 401 ? "ログインが必要です" : "開発者権限が必要です" }, { status: auth.status });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const days = Number(req.nextUrl.searchParams.get("days") ?? "30");
  const since = sinceDay([0, 7, 30, 90].includes(days) ? days : 30);

  const { data: stores, error } = await admin
    .from("stores")
    .select("id, name, address, booking_url, line_url, status")
    .eq("status", "public")
    .limit(5000);
  if (error) return NextResponse.json({ error: "お店を読めませんでした" }, { status: 500 });
  const list = ((stores ?? []) as StoreRow[]).filter((s) => s.booking_url?.trim() || s.line_url?.trim());
  const ids = list.map((s) => s.id);

  const views = new Map<string, number>();
  const clicks = new Map<string, { booking: number; line: number }>();
  for (let i = 0; i < ids.length; i += 300) {
    const chunk = ids.slice(i, i + 300);
    let vq = admin.from("listing_view_daily").select("target_id, views").eq("kind", "store").in("target_id", chunk);
    let cq = admin.from("store_link_click_daily").select("store_id, link, clicks").in("store_id", chunk);
    if (since) {
      vq = vq.gte("day", since);
      cq = cq.gte("day", since);
    }
    const [{ data: v }, { data: c }] = await Promise.all([vq, cq]);
    for (const r of (v ?? []) as { target_id: string; views: number }[]) views.set(r.target_id, (views.get(r.target_id) ?? 0) + r.views);
    for (const r of (c ?? []) as { store_id: string; link: "booking" | "line"; clicks: number }[]) {
      const cur = clicks.get(r.store_id) ?? { booking: 0, line: 0 };
      cur[r.link] += r.clicks;
      clicks.set(r.store_id, cur);
    }
  }

  const { data: first } = await admin.from("store_link_click_daily").select("day").order("day", { ascending: true }).limit(1);

  const items = list
    .map((s) => {
      const c = clicks.get(s.id) ?? { booking: 0, line: 0 };
      return {
        id: s.id,
        name: s.name,
        pref: prefOf(s.address),
        isAffiliate: /a8\.net|rakuten\.co\.jp|valuecommerce|afi-b|accesstrade|moshimo/i.test(s.booking_url ?? ""),
        views: views.get(s.id) ?? 0,
        bookingClicks: c.booking,
        lineClicks: c.line,
      };
    })
    .sort((a, b) => b.bookingClicks + b.lineClicks - (a.bookingClicks + a.lineClicks) || b.views - a.views || a.name.localeCompare(b.name, "ja"));

  return NextResponse.json({ items, since, countingSince: (first?.[0] as { day?: string } | undefined)?.day ?? null });
}
