import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getApiUser } from "@/lib/api-auth";
import { fetchMyVolunteerApplications } from "@/lib/db/recruitments-mvp";
import { volunteerStatusLabel } from "@/lib/mypage-summary-types";
import { FEE_DUE_STATUSES } from "@/lib/recruitment-fee";

/** GET: 自分のボランティア応募履歴（出店者募集なら出店料の支払いの状態も） */
export async function GET() {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ applications: [] });
  }

  const apps = await fetchMyVolunteerApplications(supabase, user.id, 50);

  // 出店料：出店が決まった募集（アプリでカード払い）だけ、未払い・支払い済み・返金済みを付ける
  const recIds = [...new Set(apps.map((a) => a.recruitmentId))];
  const feeByRec = new Map<string, number>();
  const payByApp = new Map<string, "paid" | "refunded">();
  if (recIds.length > 0) {
    const [{ data: recs }, { data: pays }] = await Promise.all([
      supabase.from("recruitments").select("id, type, fee_amount, fee_online").in("id", recIds),
      supabase
        .from("recruitment_fee_payments")
        .select("application_id, status")
        .in("application_id", apps.map((a) => a.id)),
    ]);
    for (const r of (recs ?? []) as { id: string; type: string | null; fee_amount: number | null; fee_online: boolean | null }[]) {
      if (r.type === "vendor" && r.fee_online && (r.fee_amount ?? 0) > 0) feeByRec.set(r.id, r.fee_amount as number);
    }
    for (const p of (pays ?? []) as { application_id: string; status: "paid" | "refunded" }[]) {
      if (payByApp.get(p.application_id) !== "paid") payByApp.set(p.application_id, p.status);
    }
  }

  return NextResponse.json({
    applications: apps.map((a) => {
      const amount = feeByRec.get(a.recruitmentId);
      const pay = payByApp.get(a.id);
      const fee =
        amount != null && (pay || FEE_DUE_STATUSES.has(String(a.status)))
          ? { amount, status: pay ?? "due" }
          : null;
      return { ...a, statusLabel: volunteerStatusLabel(a.status), fee };
    }),
  });
}
