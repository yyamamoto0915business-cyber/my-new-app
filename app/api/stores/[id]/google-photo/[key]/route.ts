import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readStoreGooglePhotoSetting } from "@/lib/stores/google-photos";
import { getPhotoImageUrl, getPlacePhotos } from "@/lib/google/places";
import { getRequestIpFromHeaders } from "@/lib/signup-rate-limit";

/**
 * お店のページの Google マップの写真を1枚出す（Google の画像へ転送する）。
 * 画像は保存できないので、ブラウザが写真を読みこむときにだけ Google から取る（見えない写真は数えられない）。
 * 出すのは運営が選んだ写真だけ。使いすぎは Google Cloud の上限（1日の枚数）と下の簡易制限で止める。
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[0-9a-f]{20}$/;

// 同じ人（IP）が1時間に取れる枚数（プロセスごと）
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_IP = 60;
const byIp = new Map<string, { count: number; resetAt: number }>();

function allow(ip: string): boolean {
  const now = Date.now();
  if (byIp.size >= 1000) for (const [k, b] of byIp) if (now >= b.resetAt) byIp.delete(k);
  const b = byIp.get(ip);
  if (!b || now >= b.resetAt) {
    byIp.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (b.count >= MAX_PER_IP) return false;
  b.count += 1;
  return true;
}

type Params = { params: Promise<{ id: string; key: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const { id, key } = await params;
  const notFound = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!UUID.test(id) || !KEY.test(key)) return notFound();
  const ip = getRequestIpFromHeaders(req.headers) || "unknown";
  if (!allow(ip)) return new NextResponse(null, { status: 429, headers: { "Cache-Control": "no-store" } });

  const admin = createAdminClient();
  if (!admin) return notFound();
  const setting = await readStoreGooglePhotoSetting(admin, id).catch(() => null);
  if (!setting?.picks.includes(key)) return notFound();
  const place = await getPlacePhotos(setting.placeId);
  const photo = place?.photos.find((p) => p.key === key);
  if (!photo) return notFound();
  const w = Number(req.nextUrl.searchParams.get("w")) || 1600;
  const url = await getPhotoImageUrl(photo.name, Math.min(1600, Math.max(200, w)));
  if (!url) return notFound();
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
