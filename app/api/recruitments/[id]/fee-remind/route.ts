import { NextRequest, NextResponse } from "next/server";
import { requireOrganizerApi } from "@/lib/organizer/require-organizer-api";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchApplicationsByRecruitment, fetchRecruitmentById } from "@/lib/db/recruitments-mvp";
import { FEE_DUE_STATUSES, loadFeePaymentsByApplication } from "@/lib/recruitment-fee";
import { createNotification } from "@/lib/db/notifications";

type Params = { params: Promise<{ id: string }> };

/** POST: 出店が決まったのに出店料がまだのお店に、支払いのお願いを送る（主催者・編集者以上） */
export async function POST(req: NextRequest, { params }: Params) {
  const body = (await req.json().catch(() => ({}))) as { applicationId?: unknown };
  const onlyId = typeof body.applicationId === "string" ? body.applicationId : null;
  const { id: recruitmentId } = await params;
  const auth = await requireOrganizerApi("editor");
  if (!auth.ok) return auth.response;

  const recruitment = await fetchRecruitmentById(auth.supabase, recruitmentId);
  if (!recruitment || recruitment.organizer_id !== auth.organizerId) {
    return NextResponse.json({ error: "募集が見つかりません" }, { status: 404 });
  }
  if (recruitment.type !== "vendor" || !recruitment.fee_online || !recruitment.fee_amount) {
    return NextResponse.json({ error: "この募集は出店料をアプリで受け取っていません" }, { status: 400 });
  }

  const [apps, payments] = await Promise.all([
    fetchApplicationsByRecruitment(auth.supabase, recruitmentId),
    loadFeePaymentsByApplication(auth.supabase, recruitmentId),
  ]);
  const unpaid = apps.filter(
    (a) =>
      FEE_DUE_STATUSES.has(String(a.status)) &&
      a.user_id &&
      !payments.get(a.id) &&
      (!onlyId || a.id === onlyId)
  );
  const admin = createAdminClient() ?? auth.supabase;
  let sent = 0;
  for (const a of unpaid) {
    const n = await createNotification(admin, a.user_id as string, "system_message", "出店料のお支払いをお願いします", {
      body: `「${recruitment.title}」の出店料 ¥${(recruitment.fee_amount ?? 0).toLocaleString("ja-JP")} がまだお支払いされていません。カードでお支払いください。`,
      link: `/volunteer/${recruitmentId}/fee`,
    }).catch(() => null);
    if (n) sent += 1;
  }
  return NextResponse.json({ sent, total: unpaid.length });
}
