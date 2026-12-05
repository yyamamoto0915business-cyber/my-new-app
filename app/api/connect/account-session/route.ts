import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { getApiUser } from "@/lib/api-auth";
import { getOwnOrganizerId } from "@/lib/organizer/team";
import { getOrganizerByProfileId } from "@/lib/db/organizers";
import { getStripeSecretKey } from "@/lib/stripe";
import { connectBusinessProfile } from "@/lib/connect-prefill";

const stripeKey = getStripeSecretKey();

/**
 * POST: 受取設定を MachiGlyph の画面の中で入力するための、短い時間だけ使える鍵（Account Session）を返す。
 * 先に /api/connect/create-account でアカウントを作っておく。受取設定はオーナーだけ。
 */
export async function POST() {
  if (!stripeKey) {
    return NextResponse.json({ error: "Stripeが設定されていません" }, { status: 503 });
  }
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });

  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const organizerId = await getOwnOrganizerId(supabase, user.id);
  if (!organizerId) return NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 });

  const organizer = await getOrganizerByProfileId(supabase, user.id);
  if (!organizer?.stripe_account_id) {
    return NextResponse.json({ error: "先に受取用のアカウントを作ってください" }, { status: 400 });
  }

  const stripe = new Stripe(stripeKey);
  try {
    // まだ入力が終わっていなければ、事業の説明などを先に入れておく（入らなくても続ける）
    if (!organizer.stripe_account_details_submitted) {
      try {
        await stripe.accounts.update(organizer.stripe_account_id, {
          business_profile: connectBusinessProfile({
            name: organizer.organization_name,
            email: organizer.contact_email ?? user.email ?? null,
          }),
        });
      } catch (e) {
        console.warn("account-session prefill skipped:", e instanceof Error ? e.message : e);
      }
    }
    const session = await stripe.accountSessions.create({
      account: organizer.stripe_account_id,
      components: {
        account_onboarding: { enabled: true, features: { external_account_collection: true } },
        notification_banner: { enabled: true, features: { external_account_collection: true } },
      },
    });
    return NextResponse.json({ clientSecret: session.client_secret });
  } catch (err: unknown) {
    const msg = err instanceof Stripe.errors.StripeError ? err.message : String(err);
    const noSuch =
      /no such account/i.test(msg) ||
      /not connected to your platform/i.test(msg) ||
      /does not exist/i.test(msg) ||
      /was created in test mode/i.test(msg) ||
      /test mode.*live mode/i.test(msg);
    return NextResponse.json(
      {
        error: noSuch
          ? "保存されている Stripe 連携先が、いまの秘密鍵（本番/テスト）と一致しません。連携をやり直してから、もう一度設定を始めてください。"
          : `Stripe 連携エラー: ${msg}`,
        code: noSuch ? "stripe_connect_mismatch" : undefined,
      },
      { status: 400 }
    );
  }
}
