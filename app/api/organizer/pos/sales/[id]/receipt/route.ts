import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrganizerIdByProfileId } from "@/lib/db/recruitments-mvp";
import { getPosSaleById } from "@/lib/db/pos";

type Params = { params: Promise<{ id: string }> };

/** POST: この会計のデジタル領収書のリンクを返す（なければ作る）。お客様に QR で渡す */
export async function POST(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  const organizerId = await getOrganizerIdByProfileId(supabase, user.id);
  if (!organizerId) return NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 });

  const sale = await getPosSaleById(supabase, organizerId, id);
  if (!sale) return NextResponse.json({ error: "会計が見つかりません" }, { status: 404 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const { data: row, error: readError } = await admin
    .from("pos_sales")
    .select("receipt_token")
    .eq("id", id)
    .eq("organizer_id", organizerId)
    .maybeSingle();
  if (readError || !row) return NextResponse.json({ error: "領収書を作れませんでした" }, { status: 500 });

  let token = (row as { receipt_token: string | null }).receipt_token;
  if (!token) {
    token = randomBytes(18).toString("base64url");
    const { error } = await admin
      .from("pos_sales")
      .update({ receipt_token: token })
      .eq("id", id)
      .eq("organizer_id", organizerId)
      .is("receipt_token", null);
    if (error) return NextResponse.json({ error: "領収書を作れませんでした" }, { status: 500 });
    // ほかの端末が同時に作っていたら、そちらを使う
    const { data: again } = await admin.from("pos_sales").select("receipt_token").eq("id", id).maybeSingle();
    token = (again as { receipt_token: string | null } | null)?.receipt_token ?? token;
  }
  return NextResponse.json({ path: `/receipt/${token}` });
}
