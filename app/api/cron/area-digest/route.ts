import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getJstTodayYmd } from "@/lib/jst-date";
import { buildAreaDigestMessage, collectAreaDigest } from "@/lib/area-digest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Vercel Cron（毎日 17 時ごろ）：明日の出店予定・イベントを、同じ都道府県の人へベルでまとめて知らせる。
 * アプリ内のお知らせだけ（スマホへのプッシュ通知は出さない）。1人1日1件まで。
 * Authorization: Bearer ${CRON_SECRET}。?date=YYYY-MM-DD で日付を指定、?dry=1 で送らずに数だけ返す。
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Admin client unavailable" }, { status: 503 });

  const qDate = request.nextUrl.searchParams.get("date");
  const dry = request.nextUrl.searchParams.get("dry") === "1";
  const tomorrow = getJstTodayYmd(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const ymd = qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : tomorrow;

  const byPref = await collectAreaDigest(admin, ymd);
  const prefs = [...byPref.keys()];
  if (prefs.length === 0) return NextResponse.json({ ok: true, date: ymd, prefectures: 0, sent: 0 });

  const { data: users, error } = await admin
    .from("profiles")
    .select("id, home_prefecture")
    .in("home_prefecture", prefs)
    .eq("area_digest_enabled", true)
    .limit(5000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: already } = await admin.from("area_digest_sent").select("user_id").eq("digest_date", ymd);
  const done = new Set((already ?? []).map((r) => r.user_id as string));

  let sent = 0;
  const perPref: Record<string, { items: number; users: number }> = {};
  for (const u of users ?? []) {
    const pref = u.home_prefecture as string;
    const items = byPref.get(pref) ?? [];
    perPref[pref] ??= { items: items.length, users: 0 };
    if (!items.length || done.has(u.id as string)) continue;
    perPref[pref].users++;
    if (dry) continue;
    // 先に「送った」を記録（同時に2回動いても二重にならない）
    const { error: lockErr } = await admin.from("area_digest_sent").insert({ user_id: u.id, digest_date: ymd });
    if (lockErr) continue;
    const msg = buildAreaDigestMessage(pref, ymd, items);
    const { error: insErr } = await admin.from("notifications").insert({
      user_id: u.id,
      type: "other",
      audience: "user",
      title: msg.title,
      body: msg.body,
      link: msg.link,
    });
    if (insErr) {
      await admin.from("area_digest_sent").delete().eq("user_id", u.id).eq("digest_date", ymd);
      continue;
    }
    sent++;
  }

  return NextResponse.json({ ok: true, date: ymd, dry, prefectures: prefs.length, perPref, sent });
}
