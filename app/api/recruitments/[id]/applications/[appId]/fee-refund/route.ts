import { NextRequest, NextResponse } from "next/server";
import { requireOrganizerApi } from "@/lib/organizer/require-organizer-api";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchRecruitmentById } from "@/lib/db/recruitments-mvp";
import { getStripe } from "@/lib/stripe";
import { loadFeePaymentForApplication } from "@/lib/recruitment-fee";
import { markVendorFeeRefunded } from "@/lib/recruitment-fee-server";
import { createNotification } from "@/lib/db/notifications";

type Params = { params: Promise<{ id: string; appId: string }> };

/**
 * POST: 出店料を全額返金する（主催者・編集者以上）。
 * お金は主催者の口座から戻し、MachiGlyph の手数料も返す（出店者には全額が戻る）。
 */
export async function POST(_req: NextRequest, { params }: Params) {
  const { id: recruitmentId, appId } = await params;
  const auth = await requireOrganizerApi("editor");
  if (!auth.ok) return auth.response;
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "決済の準備ができていません" }, { status: 503 });

  const recruitment = await fetchRecruitmentById(auth.supabase, recruitmentId);
  if (!recruitment || recruitment.organizer_id !== auth.organizerId) {
    return NextResponse.json({ error: "募集が見つかりません" }, { status: 404 });
  }
  const payment = await loadFeePaymentForApplication(auth.supabase, appId);
  if (!payment || payment.status !== "paid" || !payment.paymentIntentId) {
    return NextResponse.json({ error: "返金できる支払いがありません" }, { status: 400 });
  }

  try {
    await stripe.refunds.create({
      payment_intent: payment.paymentIntentId,
      reverse_transfer: true,
      refund_application_fee: true,
      metadata: { type: "vendor_fee", recruitmentId, applicationId: appId },
    });
  } catch (e) {
    console.error("vendor fee refund:", e);
    const msg = e instanceof Error && /balance/i.test(e.message)
      ? "主催者の口座の残高が足りないため返金できませんでした"
      : "返金できませんでした";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const admin = createAdminClient();
  if (admin) {
    await markVendorFeeRefunded(admin, payment.paymentIntentId);
    try {
      await createNotification(admin, payment.userId, "system_message", "出店料を返金しました", {
        body: `「${recruitment.title}」の出店料 ¥${payment.amount.toLocaleString("ja-JP")} を返金しました。カード会社によって、戻るまで数日かかることがあります。`,
        link: `/volunteer/${recruitmentId}/fee`,
      });
    } catch (e) {
      console.error("vendor fee refund notify:", e);
    }
  }
  return NextResponse.json({ ok: true });
}
