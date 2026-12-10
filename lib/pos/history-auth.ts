import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { getOrganizerIdByProfileId } from "@/lib/db/recruitments-mvp";
import { requireOrganizerFeature } from "@/lib/organizer/require-organizer-feature";

/** これまでの売上・CSV の API の入口（ログイン・主催者・STANDARD 以上） */
export async function authorizePosHistory(): Promise<
  { ok: true; supabase: SupabaseClient; organizerId: string } | { ok: false; res: NextResponse }
> {
  const user = await getApiUser();
  if (!user) return { ok: false, res: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };
  const supabase = await createClient();
  if (!supabase) return { ok: false, res: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) };
  const organizerId = await getOrganizerIdByProfileId(supabase, user.id);
  if (!organizerId) return { ok: false, res: NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 }) };
  const planBlocked = await requireOrganizerFeature(supabase, organizerId, "pos_history");
  if (planBlocked) return { ok: false, res: planBlocked };
  return { ok: true, supabase, organizerId };
}
