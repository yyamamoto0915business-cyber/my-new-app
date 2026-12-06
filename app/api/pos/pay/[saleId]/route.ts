import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { POS_WALLET_PAYMENT_TYPE } from "@/lib/pos/tap-app";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ saleId: string }> };

/**
 * GET: お客様の支払い画面（/pay/<会計>?s=<鍵>）に出す中身。ログインはいらない。
 * QR に入っている支払いの鍵（client_secret）が、この会計の支払いと合うときだけ答える。
 */
export async function GET(request: NextRequest, { params }: Params) {
  const { saleId } = await params;
  const secret = request.nextUrl.searchParams.get("s") ?? "";
  const piId = secret.split("_secret_")[0];
  if (!saleId || !secret || !piId.startsWith("pi_")) {
    return NextResponse.json({ error: "この支払いの画面は開けません" }, { status: 400 });
  }
  const admin = createAdminClient();
  const stripe = getStripe();
  if (!admin || !stripe) return NextResponse.json({ error: "いまは支払えません" }, { status: 503 });

  const { data: sale } = await admin
    .from("pos_sales")
    .select("id, organizer_id, event_id, status, total_yen, stripe_payment_intent_id, paid_at, created_at")
    .eq("id", saleId)
    .maybeSingle();
  if (!sale || sale.stripe_payment_intent_id !== piId) {
    return NextResponse.json({ error: "この支払いの画面は開けません" }, { status: 404 });
  }

  try {
    const pi = await stripe.paymentIntents.retrieve(piId);
    if (pi.client_secret !== secret || pi.metadata?.type !== POS_WALLET_PAYMENT_TYPE) {
      return NextResponse.json({ error: "この支払いの画面は開けません" }, { status: 404 });
    }
    const [{ data: items }, { data: org }, { data: ev }] = await Promise.all([
      admin.from("pos_sale_items").select("product_name, quantity, unit_price_yen").eq("sale_id", saleId),
      admin.from("organizers").select("organization_name").eq("id", sale.organizer_id).maybeSingle(),
      sale.event_id
        ? admin.from("events").select("title").eq("id", sale.event_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const status =
      sale.status === "paid" || pi.status === "succeeded"
        ? "paid"
        : sale.status === "cancelled" || pi.status === "canceled"
          ? "cancelled"
          : "pending";
    return NextResponse.json(
      {
        status,
        amount: pi.amount,
        shop: (org as { organization_name?: string } | null)?.organization_name ?? "MachiGlyph",
        event: (ev as { title?: string } | null)?.title ?? null,
        items: ((items ?? []) as { product_name: string; quantity: number; unit_price_yen: number }[]).map((i) => ({
          name: i.product_name,
          quantity: i.quantity,
          unitYen: i.unit_price_yen,
        })),
        paidAt: sale.paid_at,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    console.error("pos pay GET:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "支払いの情報を読めませんでした" }, { status: 502 });
  }
}
