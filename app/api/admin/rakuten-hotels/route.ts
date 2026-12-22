import { NextRequest, NextResponse } from "next/server";
import { requireDeveloperAdminWithSupabase } from "@/lib/auth/admin";
import { createRouteSupabaseClient } from "@/lib/supabase/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { grantOrganizerPlan } from "@/lib/admin/mutations";
import { searchRakutenHotels, type RakutenHotel } from "@/lib/rakuten/travel";
import { importRakutenHotel, listImportedRakutenHotelNos, type RakutenImportResult } from "@/lib/organizer/rakuten-import";

/** 一度に作れる宿の数（作りすぎ防止） */
const MAX_IMPORT = 10;

async function guard(req: NextRequest) {
  const supabase = createRouteSupabaseClient(req, NextResponse.next());
  if (!supabase) return { error: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) } as const;
  const auth = await requireDeveloperAdminWithSupabase(supabase);
  if (!auth.ok) {
    return { error: NextResponse.json({ error: auth.status === 401 ? "ログインが必要です" : "開発者権限が必要です" }, { status: auth.status }) } as const;
  }
  const admin = createAdminClient();
  if (!admin) return { error: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) } as const;
  return { supabase, admin, profileId: auth.profile.id } as const;
}

/** GET ?q=島原&page=1：楽天トラベルの宿を探す（作り済みの宿には印） */
export async function GET(req: NextRequest) {
  const g = await guard(req);
  if ("error" in g) return g.error;
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const page = Number(req.nextUrl.searchParams.get("page") ?? "1") || 1;
  const [result, imported] = await Promise.all([searchRakutenHotels(q, page), listImportedRakutenHotelNos(g.admin)]);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ...result, imported: result.hotels.filter((h) => imported.has(h.hotelNo)).map((h) => h.hotelNo) });
}

/** POST { hotels }：選んだ宿をお店ページ（下書き）にする */
export async function POST(req: NextRequest) {
  const g = await guard(req);
  if ("error" in g) return g.error;
  const body = (await req.json().catch(() => null)) as { hotels?: unknown } | null;
  const hotels = (Array.isArray(body?.hotels) ? body.hotels : []) as RakutenHotel[];
  if (hotels.length === 0) return NextResponse.json({ error: "宿を選んでください" }, { status: 400 });
  if (hotels.length > MAX_IMPORT) return NextResponse.json({ error: `一度に作れるのは ${MAX_IMPORT} 件までです` }, { status: 400 });

  const imported = await listImportedRakutenHotelNos(g.admin);
  const results: RakutenImportResult[] = [];
  for (const h of hotels) {
    const hotelNo = String(h?.hotelNo ?? "");
    if (imported.has(hotelNo)) {
      results.push({ hotelNo, name: String(h?.name ?? ""), ok: false, error: "もう作ってあります" });
      continue;
    }
    const r = await importRakutenHotel(g.admin, h, g.profileId);
    if (r.organizerId) {
      imported.add(hotelNo);
      // いつもの代わりに掲載と同じく、作り込むあいだは TEAM（受け取りで外れる）
      await grantOrganizerPlan(g.supabase, {
        organizerId: r.organizerId,
        grantType: "90_days",
        plan: "team",
        reason: "運営が代わりに作るため（楽天トラベルから・受け取りで外す）",
        adminUserId: g.profileId,
      }).catch(() => null);
    }
    results.push(r);
  }
  return NextResponse.json({ results });
}
