import type { SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "@/lib/stripe";
import { createNotification } from "@/lib/db/notifications";
import { writeConnectFlags } from "@/lib/organizer/connect-sync";

const PAYOUTS_LINK = "/organizer/settings/payouts";
export const CONNECT_UNFINISHED_TITLE = "受取設定の入力が途中です";

/** 始めてから1日たってから。3日あけて、全部で3回まで */
const FIRST_AFTER_MS = 24 * 3600 * 1000;
const GAP_MS = 3 * 24 * 3600 * 1000;
const MAX_TIMES = 3;

/**
 * 毎日の定期の処理：受取設定を始めたのに入力が終わっていない主催者（オーナー）に、続きからの入力をお知らせする。
 * Stripe に今の状態を聞き、もう終わっていたら記録だけ直す（お知らせは送らない）。
 */
export async function remindUnfinishedConnect(admin: SupabaseClient): Promise<{ checked: number; sent: number }> {
  const stripe = getStripe();
  if (!stripe) return { checked: 0, sent: 0 };

  const { data } = await admin
    .from("organizers")
    .select("id, profile_id, stripe_account_id")
    .not("stripe_account_id", "is", null)
    .not("profile_id", "is", null)
    .eq("stripe_account_charges_enabled", false)
    .eq("stripe_account_details_submitted", false)
    .limit(50);

  let sent = 0;
  const rows = (data ?? []) as { id: string; profile_id: string; stripe_account_id: string }[];
  for (const org of rows) {
    try {
      const account = await stripe.accounts.retrieve(org.stripe_account_id);
      if (account.details_submitted || account.charges_enabled) {
        await writeConnectFlags(admin, org.stripe_account_id, account);
        continue;
      }
      const startedMs = (account.created ?? 0) * 1000;
      if (!startedMs || Date.now() - startedMs < FIRST_AFTER_MS) continue;

      const { data: past } = await admin
        .from("notifications")
        .select("created_at")
        .eq("user_id", org.profile_id)
        .eq("title", CONNECT_UNFINISHED_TITLE)
        .gte("created_at", new Date(startedMs).toISOString())
        .order("created_at", { ascending: false });
      const list = (past ?? []) as { created_at: string }[];
      if (list.length >= MAX_TIMES) continue;
      if (list[0] && Date.now() - new Date(list[0].created_at).getTime() < GAP_MS) continue;

      const n = await createNotification(admin, org.profile_id, "system_message", CONNECT_UNFINISHED_TITLE, {
        body: "入力した内容は保存されています。売上受取設定の「続きから設定する」から、残りを入力すると、チケット・協賛・出店料・レジのカード払いの売上を受け取れるようになります。",
        link: PAYOUTS_LINK,
        audience: "organizer",
      });
      if (n) sent++;
    } catch (e) {
      console.error("connect remind:", org.id, e instanceof Error ? e.message : e);
    }
  }
  return { checked: rows.length, sent };
}
