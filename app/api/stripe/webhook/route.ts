import { answersFromStripeMetadata } from "@/lib/event-questions";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, getStripeSecretKey } from "@/lib/stripe";
import { markPosSalePaidByPaymentIntent, markPosSalePaidBySession, markPosSaleRefundedByPaymentIntent } from "@/lib/db/pos";
import { POS_TAP_PAYMENT_TYPE, POS_WALLET_PAYMENT_TYPE } from "@/lib/pos/tap-app";
import { cancelPosSaleFromStripe, restorePointsForRefundedStripeSale } from "@/lib/pos/pending-sales";
import { writeConnectFlags } from "@/lib/organizer/connect-sync";
import { organizerPlanColumnForPrice } from "@/lib/organizer-plan-prices";
import { markVendorFeeRefunded, recordVendorFeePaid } from "@/lib/recruitment-fee-server";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
/** Connect 用の通知先（主催者アカウントの変化 account.updated など）の署名の鍵。同じ URL に届くので、どちらかで確かめる */
const connectWebhookSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;

async function isAppleManagedOrganizer(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  organizerId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("organizers")
    .select("subscription_provider")
    .eq("id", organizerId)
    .maybeSingle();
  return data?.subscription_provider === "apple";
}

async function currentStripeSubscriptionId(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  organizerId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("organizers")
    .select("stripe_subscription_id")
    .eq("id", organizerId)
    .maybeSingle();
  if (error) throw error;
  return (data?.stripe_subscription_id as string | null | undefined) ?? null;
}

/** プランを使える状態（支払いの遅れ past_due のあいだも使える） */
function isLiveSubscriptionStatus(status: Stripe.Subscription.Status): boolean {
  return status === "active" || status === "trialing" || status === "past_due";
}

async function updateOrganizerSubscription(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  organizerId: string,
  subscription: Stripe.Subscription,
  { deleted = false }: { deleted?: boolean } = {}
) {
  const userId = subscription.metadata?.user_id as string | undefined;
  const now = new Date().toISOString();

  // App 内課金（Apple）で契約中の主催者は、Stripe 側の古い契約のイベントで上書きしない
  if (await isAppleManagedOrganizer(supabase, organizerId)) {
    console.warn("[stripe-webhook] skip subscription update for Apple-managed organizer", organizerId);
    return;
  }

  // 解約→再契約のあとに、古い契約の通知（解約・更新）が遅れて届くことがある。古い契約の通知で、今の契約を書きかえない。
  // ID が違っても有効な契約なら、新しく契約したということなので通す
  const currentId = await currentStripeSubscriptionId(supabase, organizerId);
  const stale = deleted
    ? currentId !== subscription.id
    : currentId !== null && currentId !== subscription.id && !isLiveSubscriptionStatus(subscription.status);
  if (stale) {
    console.warn("[stripe-webhook] ignore event for stale subscription", subscription.id, organizerId);
    return;
  }

  if (deleted) {
    await supabase
      .from("organizers")
      .update({
        subscription_status: null,
        stripe_subscription_id: null,
        current_period_end: null,
        plan: "free",
        updated_at: now,
      })
      .eq("id", organizerId);
    // user_id の有無に頼らず、organizer_id だけで更新する
    await supabase
      .from("organizer_subscriptions")
      .update({
        status: "canceled",
        updated_at: now,
      })
      .eq("organizer_id", organizerId);
    return;
  }

  const status = subscription.status;
  const items = subscription.items;
  const firstItem = Array.isArray(items?.data) ? items.data[0] : null;
  const periodEndTs = firstItem?.current_period_end ?? (subscription as { current_period_end?: number }).current_period_end;
  const periodEnd = periodEndTs ? new Date(periodEndTs * 1000).toISOString() : null;
  const priceId = firstItem?.price?.id ?? null;

  await supabase
    .from("organizers")
    .update({
      subscription_status: status,
      subscription_provider: "stripe",
      stripe_subscription_id: subscription.id,
      stripe_customer_id: subscription.customer as string,
      current_period_end: periodEnd,
      plan:
        isLiveSubscriptionStatus(status)
          ? organizerPlanColumnForPrice(priceId)
          : "free",
      updated_at: now,
    })
    .eq("id", organizerId);

  if (userId) {
    const subStatus = status === "active" ? "active" : status === "past_due" ? "past_due" : status === "canceled" || status === "unpaid" ? "canceled" : "incomplete";
    await supabase.from("organizer_subscriptions").upsert(
      {
        user_id: userId,
        organizer_id: organizerId,
        stripe_customer_id: subscription.customer as string,
        stripe_subscription_id: subscription.id,
        stripe_price_id: priceId,
        status: subStatus,
        current_period_end: periodEnd,
        updated_at: now,
      },
      { onConflict: "organizer_id" }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!getStripeSecretKey() || !webhookSecret) {
    return NextResponse.json({ error: "Stripe未設定" }, { status: 503 });
  }

  const body = await request.text();
  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const stripe = getStripe()!;
  let event: Stripe.Event | null = null;
  let lastError: unknown = null;
  for (const secret of [webhookSecret, connectWebhookSecret]) {
    if (!secret) continue;
    try {
      event = stripe.webhooks.constructEvent(body, sig, secret);
      break;
    } catch (err) {
      lastError = err;
    }
  }
  if (!event) {
    console.error("Webhook signature verification failed:", lastError);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "DB unavailable" }, { status: 503 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription" && session.subscription) {
          const sub = await stripe.subscriptions.retrieve(session.subscription as string);
          const organizerId = (sub.metadata?.organizer_id ?? session.metadata?.organizer_id) as string;
          if (organizerId) {
            await updateOrganizerSubscription(supabase, organizerId, sub);
          }
        }
        if (session.mode === "payment" && session.payment_intent) {
          const meta = session.metadata ?? {};
          const type = meta.type as string;
          const amountJpy = session.amount_total ?? 0;
          const piId = typeof session.payment_intent === "string" ? session.payment_intent : null;

          if (type === "support") {
            const eventId = meta.eventId as string;
            const userId = meta.userId as string;
            if (eventId && userId) {
              const { data: existing, error: supportLookupError } = await supabase
                .from("support_payments")
                .select("id")
                .eq("stripe_checkout_session_id", session.id)
                .maybeSingle();
              if (supportLookupError) throw supportLookupError;
              if (!existing) {
                // 保存に失敗したら 500 を返して、Stripe に送り直してもらう
                const { error: supportError } = await supabase.from("support_payments").insert({
                  user_id: userId,
                  event_id: eventId,
                  stripe_checkout_session_id: session.id,
                  stripe_payment_intent_id: piId,
                  amount: amountJpy,
                  status: "paid",
                });
                if (supportError) throw supportError;
              }
            }
          } else if (type === "event") {
            const eventId = meta.eventId as string;
            const userId = meta.userId as string;
            if (eventId && userId) {
              const { data: existingOrder, error: lookupError } = await supabase
                .from("event_orders").select("id")
                .eq("stripe_checkout_session_id", session.id).maybeSingle();
              if (lookupError) throw lookupError;
              if (!existingOrder) {
                const { error: orderError } = await supabase.from("event_orders").insert({
                  user_id: userId, event_id: eventId,
                  stripe_checkout_session_id: session.id,
                  stripe_payment_intent_id: piId, amount: amountJpy, status: "paid",
                });
                if (orderError) throw orderError;
              }
              // 注文保存後に失敗した場合も、Webhook再送で参加登録を復旧する。
              const { data: participant, error: lookupParticipantError } = await supabase
                .from("event_participants").select("status")
                .eq("event_id", eventId).eq("user_id", userId).maybeSingle();
              if (lookupParticipantError) throw lookupParticipantError;
              if (!participant || participant.status === "applied") {
                const answers = answersFromStripeMetadata(meta as Record<string, string>);
                const { error: participantError } = await supabase.from("event_participants").upsert(
                  { event_id: eventId, user_id: userId, status: "confirmed", ...(answers ? { answers } : {}) },
                  { onConflict: "event_id,user_id" }
                );
                if (participantError) throw participantError;
              }
            }
          } else if (type === "pos") {
            await markPosSalePaidBySession(supabase, session.id, piId, amountJpy);
          } else if (type === "vendor_fee") {
            // 出店者募集の出店料
            await recordVendorFeePaid(supabase, {
              sessionId: session.id,
              paymentIntentId: piId,
              amount: amountJpy,
              meta: meta as Record<string, string>,
              stripe,
            });
          } else {
            const pi = await stripe.paymentIntents.retrieve(session.payment_intent as string);
            const eventId = pi.metadata?.eventId as string;
            const organizerId = pi.metadata?.organizerId as string;
            const platformFeeJpy = parseInt(pi.metadata?.platformFeeJpy ?? "0", 10);
            if (eventId && organizerId) {
              const organizerNetJpy = amountJpy - platformFeeJpy;
              const { data: existing, error: sponsorLookupError } = await supabase
                .from("sponsorships")
                .select("id")
                .eq("stripe_checkout_session_id", session.id)
                .maybeSingle();
              if (sponsorLookupError) throw sponsorLookupError;
              if (existing) {
                const { error: sponsorUpdateError } = await supabase
                  .from("sponsorships")
                  .update({
                    status: "paid",
                    amount_jpy: amountJpy,
                    platform_fee_jpy: platformFeeJpy,
                    organizer_net_jpy: organizerNetJpy,
                    receipt_url: session.url ?? null,
                    stripe_payment_intent_id: piId,
                  })
                  .eq("id", existing.id);
                if (sponsorUpdateError) throw sponsorUpdateError;
              } else {
                const { error: sponsorInsertError } = await supabase.from("sponsorships").insert({
                  event_id: eventId,
                  organizer_id: organizerId,
                  amount_jpy: amountJpy,
                  platform_fee_jpy: platformFeeJpy,
                  organizer_net_jpy: organizerNetJpy,
                  currency: "jpy",
                  sponsor_name: session.customer_details?.name ?? null,
                  sponsor_email: session.customer_details?.email ?? null,
                  stripe_checkout_session_id: session.id,
                  stripe_payment_intent_id: piId,
                  status: "paid",
                  receipt_url: session.url ?? null,
                });
                if (sponsorInsertError) throw sponsorInsertError;
              }
            }
          }
        }
        break;
      }

      case "payment_intent.succeeded": {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (pi.metadata?.type === POS_TAP_PAYMENT_TYPE || pi.metadata?.type === POS_WALLET_PAYMENT_TYPE) {
          await markPosSalePaidByPaymentIntent(
            supabase,
            pi.id,
            pi.amount_received || pi.amount || 0
          );
        }
        break;
      }

      // レジのスマホ払い：決済ページが切れた → 会計を取り消して、預かっていたポイントを戻す
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.type === "pos") {
          await cancelPosSaleFromStripe(supabase, { sessionId: session.id });
        }
        break;
      }

      // レジのカードタッチ：取り消された → 同じく取り消してポイントを戻す
      case "payment_intent.canceled": {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (pi.metadata?.type === POS_TAP_PAYMENT_TYPE || pi.metadata?.type === POS_WALLET_PAYMENT_TYPE) {
          await cancelPosSaleFromStripe(supabase, { paymentIntentId: pi.id });
        }
        break;
      }

      // iPhone のタッチ決済：承認されなかった → 主催者に知らせる（アプリを閉じて結果を見ていなくても分かるように。Apple の決まり 5.12）
      case "payment_intent.payment_failed": {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (pi.metadata?.type === POS_TAP_PAYMENT_TYPE) {
          const { data: sale } = await supabase
            .from("pos_sales")
            .select("organizer_id, total_yen")
            .eq("stripe_payment_intent_id", pi.id)
            .maybeSingle();
          const row = sale as { organizer_id: string; total_yen: number } | null;
          if (row) {
            const { notifyOrganizerTeam } = await import("@/lib/organizer/notify-team");
            const reason = pi.last_payment_error?.message ? `（${pi.last_payment_error.message}）` : "";
            await notifyOrganizerTeam(row.organizer_id, {
              title: `iPhone のタッチ決済が承認されませんでした（¥${row.total_yen.toLocaleString("ja-JP")}）`,
              body: `お客様のカードが承認されませんでした${reason}。お会計がまだなら、ほかの払い方をお願いしてください。`,
              link: "/organizer/pos",
            });
          }
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated": {
        // 通知の中身は送られた時点のもの。古い通知に「有効」と書かれていることもあるので、今の状態を Stripe に聞き直す
        const sub = await stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id);
        const organizerId = sub.metadata?.organizer_id as string;
        if (organizerId) {
          await updateOrganizerSubscription(supabase, organizerId, sub);
        }
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const organizerId = sub.metadata?.organizer_id as string;
        if (organizerId) {
          await updateOrganizerSubscription(supabase, organizerId, sub, { deleted: true });
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice & {
          subscription?: string;
          subscription_details?: { subscription?: string };
        };
        // 契約 ID の場所は Stripe の API の版で違う。いまの版は parent の中、古い版は直下
        const parentSub = invoice.parent?.subscription_details?.subscription;
        const subId =
          (typeof parentSub === "string" ? parentSub : parentSub?.id) ??
          (typeof invoice.subscription === "string"
            ? invoice.subscription
            : invoice.subscription_details?.subscription);
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId);
          const organizerId = sub.metadata?.organizer_id as string;
          // 古い契約の支払い失敗で、今の契約を「支払い遅れ」にしない
          if (
            organizerId &&
            !(await isAppleManagedOrganizer(supabase, organizerId)) &&
            (await currentStripeSubscriptionId(supabase, organizerId)) === subId
          ) {
            await supabase
              .from("organizers")
              .update({
                subscription_status: "past_due",
                updated_at: new Date().toISOString(),
              })
              .eq("id", organizerId);
          }
        }
        break;
      }

      case "account.updated": {
        // 主催者の Stripe アカウントの変化（Connect 用の通知先から届く）
        const account = event.data.object as Stripe.Account;
        await writeConnectFlags(supabase, account.id, account);
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const piId = charge.payment_intent as string;
        const now = new Date().toISOString();
        // 一部だけの返金でも届くので、全額返したとき（charge.refunded が true）だけ「返金済み」にする
        if (piId && charge.refunded) {
          await supabase
            .from("sponsorships")
            .update({ status: "refunded", updated_at: now })
            .eq("stripe_payment_intent_id", piId);
          await supabase
            .from("support_payments")
            .update({ status: "refunded", updated_at: now })
            .eq("stripe_payment_intent_id", piId);
          await supabase
            .from("event_orders")
            .update({ status: "refunded", updated_at: now })
            .eq("stripe_payment_intent_id", piId);
          await markPosSaleRefundedByPaymentIntent(supabase, piId);
          await markVendorFeeRefunded(supabase, piId);
          // レジの会計でポイントを使っていたら戻す（二重には戻らない）
          await restorePointsForRefundedStripeSale(supabase, piId);
        }
        break;
      }

      default:
        break;
    }
  } catch (e) {
    console.error("Webhook handler error:", event.type, e);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
