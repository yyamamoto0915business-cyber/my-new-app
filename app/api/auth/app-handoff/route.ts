import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** メールの確認からこの時間までなら、アプリへ引きつげる */
const HANDOFF_WINDOW_MS = 60 * 60 * 1000;

/**
 * POST: ブラウザで確認メールのリンクを開いてログインした人を、iPhone アプリへ引きつぐ。
 * 確認メールは Gmail などの中のブラウザで開くので、ログインがアプリに伝わらない（2026-12-09）。
 * 本人だけに使い捨てのログイン用の鍵（magiclink の token_hash）を出し、アプリのリンク（jp.machiglyph.app://auth/handoff）で渡す。
 * アプリはそれを /auth/confirm で確かめて、アプリの中でログインする。
 */
export async function POST() {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });

  const confirmedAt = user.email_confirmed_at ? Date.parse(user.email_confirmed_at) : NaN;
  if (!Number.isFinite(confirmedAt) || Date.now() - confirmedAt > HANDOFF_WINDOW_MS) {
    return NextResponse.json({ error: "expired" }, { status: 410 });
  }

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("app-handoff generateLink:", error?.message);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json(
    { url: `jp.machiglyph.app://auth/handoff?token_hash=${encodeURIComponent(tokenHash)}` },
    { headers: { "Cache-Control": "no-store" } }
  );
}
