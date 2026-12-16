import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPrefecture } from "@/lib/area-digest";

/** 地域のお知らせ用：ホームの都道府県と、受け取るかどうか */
export async function GET() {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ prefecture: null, enabled: true });
  const { data } = await admin
    .from("profiles")
    .select("home_prefecture, area_digest_enabled")
    .eq("id", user.id)
    .maybeSingle();
  return NextResponse.json({
    prefecture: (data?.home_prefecture as string | null) ?? null,
    enabled: data?.area_digest_enabled !== false,
  });
}

export async function PATCH(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  let body: { prefecture?: unknown; enabled?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON が不正です" }, { status: 400 });
  }
  const updates: Record<string, unknown> = {};
  if (body.prefecture !== undefined) {
    if (body.prefecture !== null && !isPrefecture(body.prefecture)) {
      return NextResponse.json({ error: "都道府県が正しくありません" }, { status: 400 });
    }
    updates.home_prefecture = body.prefecture;
  }
  if (typeof body.enabled === "boolean") updates.area_digest_enabled = body.enabled;
  if (!Object.keys(updates).length) return NextResponse.json({ error: "変更がありません" }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "保存できませんでした" }, { status: 503 });
  const { error } = await admin.from("profiles").update(updates).eq("id", user.id);
  if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
