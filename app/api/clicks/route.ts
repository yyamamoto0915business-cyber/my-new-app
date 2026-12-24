import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINKS = new Set(["booking", "line"]);
/** 見るだけのロボット（検索エンジンなど）は数えない */
const BOT_RE = /bot|crawler|spider|crawling|preview|facebookexternalhit|slurp|headless/i;

/**
 * POST { storeId, link }：お店のページの「予約・申し込み」「LINE」ボタンが押されたことを数える。
 * 数えるのはデータベースの関数 record_store_link_click（00160、サーバーだけが呼べる）。失敗しても画面には何も出さない。
 * sendBeacon から呼ぶので、本文は text/plain の JSON でも受ける。
 */
export async function POST(request: NextRequest) {
  const raw = await request.text().catch(() => "");
  type Body = { storeId?: unknown; link?: unknown };
  let body: Body | null;
  try {
    body = JSON.parse(raw) as Body | null;
  } catch {
    body = null;
  }
  const storeId = typeof body?.storeId === "string" ? body.storeId : "";
  const link = typeof body?.link === "string" ? body.link : "";
  if (!UUID_RE.test(storeId) || !LINKS.has(link)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (BOT_RE.test(request.headers.get("user-agent") ?? "")) {
    return NextResponse.json({ ok: true, counted: false });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false }, { status: 503 });
  const { error } = await admin.rpc("record_store_link_click", { p_store_id: storeId, p_link: link });
  if (error) {
    console.error("record store link click:", error);
    return NextResponse.json({ ok: false });
  }
  return NextResponse.json({ ok: true, counted: true });
}
