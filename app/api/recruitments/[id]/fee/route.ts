import { NextRequest, NextResponse } from "next/server";
import { checkoutReturnUrl } from "@/lib/checkout-return";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getApiUser } from "@/lib/api-auth";
import { fetchMyApplication, fetchRecruitmentById } from "@/lib/db/recruitments-mvp";
import { getAppUrl, getStripe } from "@/lib/stripe";
import {
  FEE_DUE_STATUSES,
  VENDOR_FEE_MIN_YEN,
  calcVendorFee,
  loadFeePaymentForApplication,
  refundPolicyText,
} from "@/lib/recruitment-fee";

type Params = { params: Promise<{ id: string }> };

type Reason = "login" | "not_applied" | "not_accepted" | "not_online" | "organizer_not_ready" | "paid" | "too_small" | null;

/** 出店料を払える状態か（主催者の受取設定まで見る） */
async function resolveState(recruitmentId: string, userId: string) {
  const supabase = await createClient();
  if (!supabase) return { error: "DB未設定" as const };
  const recruitment = await fetchRecruitmentById(supabase, recruitmentId);
  if (!recruitment || recruitment.type !== "vendor") return { error: "募集が見つかりません" as const };
  const application = await fetchMyApplication(supabase, recruitmentId, userId);
  const payment = application ? await loadFeePaymentForApplication(supabase, application.id) : null;
  const amount = recruitment.fee_amount ?? 0;

  // 主催者の受取設定（Connect）は本人以外は読めないので、管理用の接続で見る
  const admin = createAdminClient();
  const { data: org } = admin
    ? await admin
        .from("organizers")
        .select("stripe_account_id, stripe_account_charges_enabled")
        .eq("id", recruitment.organizer_id)
        .maybeSingle()
    : { data: null };
  const organizerReady = Boolean(
    (org as { stripe_account_id?: string | null; stripe_account_charges_enabled?: boolean } | null)?.stripe_account_id &&
      (org as { stripe_account_charges_enabled?: boolean } | null)?.stripe_account_charges_enabled
  );

  let reason: Reason = null;
  if (!application) reason = "not_applied";
  else if (payment?.status === "paid") reason = "paid";
  else if (!FEE_DUE_STATUSES.has(String(application.status))) reason = "not_accepted";
  else if (!recruitment.fee_online) reason = "not_online";
  else if (amount < VENDOR_FEE_MIN_YEN) reason = "too_small";
  else if (!organizerReady) reason = "organizer_not_ready";

  return {
    supabase,
    recruitment,
    application,
    payment,
    amount,
    organizerAccountId: (org as { stripe_account_id?: string | null } | null)?.stripe_account_id ?? null,
    reason,
  };
}

/** GET: 出店料の支払いの画面に出す内容 */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getApiUser();
  if (!user) return NextResponse.json({ reason: "login" }, { status: 401 });
  const st = await resolveState(id, user.id);
  if ("error" in st) return NextResponse.json({ error: st.error }, { status: 404 });
  const r = st.recruitment;
  return NextResponse.json({
    recruitment: {
      id: r.id,
      title: r.title,
      startAt: r.start_at,
      endAt: r.end_at,
      place: r.meeting_place,
      imageUrl: r.image_url,
      organizerName: r.organizers?.organization_name ?? null,
      feeAmount: r.fee_amount ?? null,
      feeNote: r.fee_note ?? null,
      feeOnline: Boolean(r.fee_online),
      refundText: refundPolicyText(r.refund_policy ?? null, r.refund_note ?? null),
    },
    application: st.application ? { id: st.application.id, status: st.application.status } : null,
    payment: st.payment
      ? { status: st.payment.status, amount: st.payment.amount, paidAt: st.payment.paidAt, refundedAt: st.payment.refundedAt }
      : null,
    canPay: st.reason === null,
    reason: st.reason,
  });
}

/** POST: カード払いの画面（Stripe Checkout）を作る */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "決済の準備ができていません" }, { status: 503 });

  const st = await resolveState(id, user.id);
  if ("error" in st) return NextResponse.json({ error: st.error }, { status: 404 });
  if (st.reason !== null || !st.application || !st.organizerAccountId) {
    const msg: Record<string, string> = {
      not_applied: "この募集に申し込んでいません",
      paid: "出店料はお支払い済みです",
      not_accepted: "出店が決まってから、お支払いいただけます",
      not_online: "この募集の出店料は、アプリでは受け付けていません",
      too_small: "この金額はカードで払えません",
      organizer_not_ready: "主催者の受取設定がまだです。主催者にご確認ください",
    };
    return NextResponse.json({ error: msg[st.reason ?? ""] ?? "お支払いできません" }, { status: 400 });
  }

  const { platformFee } = calcVendorFee(st.amount);
  const appUrl = getAppUrl();
  const r = st.recruitment;
  const meta = {
    type: "vendor_fee",
    recruitmentId: r.id,
    applicationId: st.application.id,
    organizerId: r.organizer_id,
    userId: user.id,
    platformFeeJpy: String(platformFee),
  };
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "jpy",
            product_data: {
              name: `出店料：${r.title}`.slice(0, 120),
              ...(r.organizers?.organization_name ? { description: `主催：${r.organizers.organization_name}` } : {}),
            },
            unit_amount: st.amount,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: platformFee,
        transfer_data: { destination: st.organizerAccountId },
        metadata: meta,
      },
      metadata: meta,
      customer_email: user.email ?? undefined,
      success_url: checkoutReturnUrl(req, appUrl, `/volunteer/${r.id}/fee?paid=1`),
      cancel_url: checkoutReturnUrl(req, appUrl, `/volunteer/${r.id}/fee`),
    });
    if (!session.url) return NextResponse.json({ error: "お支払いの画面を作れませんでした" }, { status: 500 });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("vendor fee checkout:", e);
    return NextResponse.json({ error: "お支払いの画面を作れませんでした" }, { status: 500 });
  }
}
