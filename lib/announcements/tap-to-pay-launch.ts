import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushToUser } from "@/lib/push/send";

/**
 * iPhone のタッチ決済の公開のお知らせ（Apple の決まり 6.3：公開時に対象の人へプッシュ通知）。
 * 主催者（持ち主と、チームの管理者・編集者）へ、主催者向けのベル＋プッシュで1回だけ送る。
 * 文面は Apple の Marketing Toolkit（JP、Copydeck の「プッシュ通知のコピー／価値提案」）の文をそのまま使う。変えないこと。
 */
export const TAP_TO_PAY_LAUNCH = {
  title: "iPhone のタッチ決済で、支払いに直接対応できます。",
  body: "物理的なデビットカードやクレジットカードから、Apple Pay や様々なデジタルウォレットまで。iPhone であらゆる非接触決済に対応できます。規約が適用されます。",
  link: "/organizer/settings/tap-to-pay",
} as const;

export type LaunchRecipient = { profileId: string; email: string | null; organizerName: string | null; role: "owner" | "admin" | "editor" };

/** 宛先：主催者の持ち主と管理者・編集者。運営が代わりに作ってまだ渡していない主催者は除く */
export async function listTapToPayLaunchRecipients(): Promise<LaunchRecipient[]> {
  const admin = createAdminClient();
  if (!admin) throw new Error("Supabase の管理用の鍵がありません");

  const [{ data: orgs, error: orgErr }, { data: members, error: memErr }, { data: claims, error: claimErr }] = await Promise.all([
    admin.from("organizers").select("id, profile_id, organization_name"),
    admin.from("organizer_members").select("organizer_id, profile_id, role").in("role", ["admin", "editor"]),
    admin.from("organizer_claims").select("organizer_id, claimed_at"),
  ]);
  if (orgErr || memErr || claimErr) throw new Error("宛先を読めませんでした");

  const unclaimed = new Set(
    ((claims ?? []) as { organizer_id: string; claimed_at: string | null }[]).filter((c) => !c.claimed_at).map((c) => c.organizer_id),
  );
  const byProfile = new Map<string, LaunchRecipient>();
  const orgName = new Map<string, string | null>();
  for (const o of (orgs ?? []) as { id: string; profile_id: string | null; organization_name: string | null }[]) {
    orgName.set(o.id, o.organization_name);
    if (unclaimed.has(o.id) || !o.profile_id) continue;
    byProfile.set(o.profile_id, { profileId: o.profile_id, email: null, organizerName: o.organization_name, role: "owner" });
  }
  for (const m of (members ?? []) as { organizer_id: string; profile_id: string | null; role: "admin" | "editor" }[]) {
    if (unclaimed.has(m.organizer_id) || !m.profile_id || byProfile.has(m.profile_id)) continue;
    byProfile.set(m.profile_id, { profileId: m.profile_id, email: null, organizerName: orgName.get(m.organizer_id) ?? null, role: m.role });
  }

  const ids = [...byProfile.keys()];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("profiles").select("id, email").in("id", ids.slice(i, i + 200));
    for (const p of (data ?? []) as { id: string; email: string | null }[]) {
      const r = byProfile.get(p.id);
      if (r) r.email = p.email;
    }
  }
  return [...byProfile.values()];
}

/** もう同じお知らせを受け取った人（2回送らないため） */
async function alreadyNotified(ids: string[]): Promise<Set<string>> {
  const admin = createAdminClient();
  const done = new Set<string>();
  if (!admin) return done;
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin
      .from("notifications")
      .select("user_id")
      .in("user_id", ids.slice(i, i + 200))
      .eq("title", TAP_TO_PAY_LAUNCH.title)
      .eq("link", TAP_TO_PAY_LAUNCH.link);
    for (const n of (data ?? []) as { user_id: string }[]) done.add(n.user_id);
  }
  return done;
}

export async function previewTapToPayLaunch() {
  const recipients = await listTapToPayLaunchRecipients();
  const done = await alreadyNotified(recipients.map((r) => r.profileId));
  return {
    total: recipients.length,
    alreadySent: recipients.filter((r) => done.has(r.profileId)).length,
    emails: [...new Set(recipients.map((r) => r.email?.trim()).filter((e): e is string => Boolean(e)))],
  };
}

/** まだ受け取っていない人だけに送る。何度押しても2回は届かない */
export async function sendTapToPayLaunch(): Promise<{ sent: number; skipped: number; failed: number }> {
  const admin = createAdminClient();
  if (!admin) throw new Error("Supabase の管理用の鍵がありません");
  const recipients = await listTapToPayLaunchRecipients();
  const done = await alreadyNotified(recipients.map((r) => r.profileId));
  let sent = 0;
  let failed = 0;
  for (const r of recipients) {
    if (done.has(r.profileId)) continue;
    // createNotification はプッシュを待たずに返すので、まとめて送るときはお知らせを作ってからプッシュを待つ
    const { data, error } = await admin.rpc("create_notification_with_audience", {
      p_user_id: r.profileId,
      p_type: "system_message",
      p_title: TAP_TO_PAY_LAUNCH.title,
      p_body: TAP_TO_PAY_LAUNCH.body,
      p_link: TAP_TO_PAY_LAUNCH.link,
      p_audience: "organizer",
    });
    if (error || !data) {
      failed += 1;
      continue;
    }
    sent += 1;
    try {
      await sendPushToUser(r.profileId, { title: TAP_TO_PAY_LAUNCH.title, body: TAP_TO_PAY_LAUNCH.body, link: TAP_TO_PAY_LAUNCH.link });
    } catch (e) {
      console.error("[tap-to-pay-launch] push", e);
    }
  }
  return { sent, skipped: done.size, failed };
}
