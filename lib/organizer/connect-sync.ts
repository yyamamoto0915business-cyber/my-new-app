import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createNotification } from "@/lib/db/notifications";

export type ConnectFlags = { chargesEnabled: boolean; detailsSubmitted: boolean };

/** Stripe のアカウントの状態を、主催者の行に書く（変わったときだけ）。通知（account.updated）と予備の確認の両方から使う。 */
export async function writeConnectFlags(
  db: SupabaseClient,
  stripeAccountId: string,
  account: Pick<Stripe.Account, "charges_enabled" | "details_submitted"> & {
    requirements?: Pick<Stripe.Account.Requirements, "currently_due" | "past_due"> | null;
  },
): Promise<void> {
  // 前の状態（受け取りが始まったかを知らせるため）
  const { data: before } = await db
    .from("organizers")
    .select("id, profile_id, stripe_account_charges_enabled")
    .eq("stripe_account_id", stripeAccountId)
    .maybeSingle();

  await db
    .from("organizers")
    .update({
      stripe_account_charges_enabled: account.charges_enabled ?? false,
      stripe_account_details_submitted: account.details_submitted ?? false,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_account_id", stripeAccountId);

  // 主催者（オーナー）に、審査の結果・追加の入力が必要なことをお知らせで伝える（届かなくても止めない）
  const org = before as { id?: string; profile_id?: string | null; stripe_account_charges_enabled?: boolean | null } | null;
  if (!org?.profile_id) return;
  try {
    const admin = createAdminClient() ?? db;
    if (account.charges_enabled && !org.stripe_account_charges_enabled) {
      await createNotification(admin, org.profile_id, "system_message", "売上の受け取りが始まりました", {
        body: "Stripe の審査が終わりました。チケット・協賛・出店料・レジのカード払いの売上を、登録した口座で受け取れます。",
        link: PAYOUTS_LINK,
        audience: "organizer",
      });
      return;
    }
    const due = [...(account.requirements?.past_due ?? []), ...(account.requirements?.currently_due ?? [])];
    if (account.details_submitted && due.length > 0) {
      // 同じお知らせは3日に1回まで（Stripe の知らせは何度も届くため）
      const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
      const { data: recent } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", org.profile_id)
        .eq("title", MORE_INFO_TITLE)
        .gte("created_at", since)
        .limit(1);
      if ((recent ?? []).length === 0) {
        await createNotification(admin, org.profile_id, "system_message", MORE_INFO_TITLE, {
          body: "Stripe から、本人確認の書類などの追加の入力を求められています。売上受取設定の「入力した内容を確認する」から続けてください。",
          link: PAYOUTS_LINK,
          audience: "organizer",
        });
      }
    }
  } catch (e) {
    console.error("connect notify:", e instanceof Error ? e.message : e);
  }
}

const PAYOUTS_LINK = "/organizer/settings/payouts";
const MORE_INFO_TITLE = "受取設定で、あと少し入力が必要です";

/**
 * 予備の確認：受け取り設定がまだ済んでいない記録のときだけ、Stripe に今の状態を聞いて書き直す。
 * 設定を終えて戻ってきたのに、通知が届いていない・遅れているときでも使えるようにするため。
 * 失敗しても今の記録のまま返す（画面や会計は止めない）。
 */
export async function refreshConnectFlagsIfPending(organizer: {
  stripe_account_id?: string | null;
  stripe_account_charges_enabled?: boolean | null;
  stripe_account_details_submitted?: boolean | null;
}): Promise<ConnectFlags> {
  const current: ConnectFlags = {
    chargesEnabled: organizer.stripe_account_charges_enabled === true,
    detailsSubmitted: organizer.stripe_account_details_submitted === true,
  };
  const accountId = organizer.stripe_account_id;
  if (!accountId || current.chargesEnabled) return current;
  const stripe = getStripe();
  const admin = createAdminClient();
  if (!stripe || !admin) return current;
  try {
    const account = await stripe.accounts.retrieve(accountId);
    const next: ConnectFlags = {
      chargesEnabled: account.charges_enabled === true,
      detailsSubmitted: account.details_submitted === true,
    };
    if (next.chargesEnabled !== current.chargesEnabled || next.detailsSubmitted !== current.detailsSubmitted) {
      await writeConnectFlags(admin, accountId, account);
    }
    return next;
  } catch (e) {
    console.error("connect refresh:", e instanceof Error ? e.message : e);
    return current;
  }
}
