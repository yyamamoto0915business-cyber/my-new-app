import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOrganizerAccess, roleAtLeast } from "@/lib/organizer/team";
import Stripe from "stripe";
import { getStripeTerminalLocationId } from "@/lib/pos/tap-app";
import { getStripeSecretKey } from "@/lib/stripe";
import { ensureCardPayments, type CardPaymentsStatus } from "@/lib/pos/card-payments";
import { canUseOrganizerFeature } from "@/lib/billing";
import { getOrganizerPlanTierById } from "@/lib/organizer/require-organizer-feature";

/**
 * GET: iPhone のタッチ決済を前もって準備する・有効にするための情報（アプリを開いたとき・設定の画面で使う）。
 * - ready：売上の受け取り（Stripe）が済んでいて、店舗の設定もある
 * - cardPayments：受取アカウントの「カード払いを受ける」機能。なければここで申し込む（タッチ決済に必須）
 * - canAcceptTerms：Apple の規約に同意してよい人（オーナー・管理者）。Apple の決まり 3.8
 */
export async function GET() {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const supabase = createAdminClient() ?? (await createClient());
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const access = await getOrganizerAccess(supabase, user.id);
  if (!access) return NextResponse.json({ organizer: false });

  const [{ data: org }, { data: prof }] = await Promise.all([
    supabase
      .from("organizers")
      .select("organization_name, stripe_account_id, stripe_account_charges_enabled")
      .eq("id", access.organizerId)
      .maybeSingle(),
    supabase.from("organizer_profiles").select("display_name").eq("organizer_id", access.organizerId).maybeSingle(),
  ]);
  const row = org as {
    organization_name: string | null;
    stripe_account_id: string | null;
    stripe_account_charges_enabled: boolean | null;
  } | null;
  const locationId = getStripeTerminalLocationId() ?? null;
  const chargesReady = Boolean(row?.stripe_account_id && row?.stripe_account_charges_enabled);
  // レジ（タッチ決済もレジの中）は STANDARD プランから。使えないプランには案内も出さない（Apple の決まり 3.3 は「使える人」に知らせる）
  const posAllowed = canUseOrganizerFeature(await getOrganizerPlanTierById(supabase, access.organizerId), "pos");
  let cardPayments: CardPaymentsStatus = "unknown";
  const key = getStripeSecretKey();
  if (posAllowed && chargesReady && key && row?.stripe_account_id) {
    cardPayments = await ensureCardPayments(new Stripe(key), row.stripe_account_id);
  }
  // 確かめられなかったとき（unknown）は止めない。会計のときに Stripe が断れば、その文を出す
  const cardReady = cardPayments === "active" || cardPayments === "unknown";
  const merchantDisplayName =
    (prof as { display_name: string | null } | null)?.display_name?.trim() || row?.organization_name?.trim() || null;

  return NextResponse.json({
    organizer: true,
    posAllowed,
    ready: posAllowed && chargesReady && cardReady && Boolean(locationId),
    chargesReady,
    cardPayments,
    locationId: chargesReady ? locationId : null,
    connectedAccountId: chargesReady ? row?.stripe_account_id : null,
    merchantDisplayName,
    role: access.role,
    canAcceptTerms: roleAtLeast(access.role, "admin"),
  });
}
