import { createAdminClient } from "@/lib/supabase/admin";
import { createNotification } from "@/lib/db/notifications";

/**
 * 主催者（持ち主と、チームの管理者・編集者）に「主催者向け」の通知を送る。
 * 主催者モードのベルに出る。届かなくても元の操作（申し込みなど）は止めない。
 */
export async function notifyOrganizerTeam(
  organizerId: string,
  input: { title: string; body?: string; link?: string; excludeUserId?: string },
): Promise<number> {
  const admin = createAdminClient();
  if (!admin) return 0;
  try {
    const [{ data: org }, { data: members }] = await Promise.all([
      admin.from("organizers").select("profile_id").eq("id", organizerId).maybeSingle(),
      admin.from("organizer_members").select("profile_id, role").eq("organizer_id", organizerId).in("role", ["admin", "editor"]),
    ]);
    const ids = new Set<string>();
    const owner = (org as { profile_id?: string | null } | null)?.profile_id;
    if (owner) ids.add(owner);
    for (const m of (members ?? []) as { profile_id: string }[]) if (m.profile_id) ids.add(m.profile_id);
    if (input.excludeUserId) ids.delete(input.excludeUserId);
    let sent = 0;
    for (const id of ids) {
      const n = await createNotification(admin, id, "system_message", input.title, {
        body: input.body,
        link: input.link,
        audience: "organizer",
      });
      if (n) sent += 1;
    }
    return sent;
  } catch (e) {
    console.error("notifyOrganizerTeam:", e);
    return 0;
  }
}

/** 新しい申し込みが来たことを主催者に知らせる */
export async function notifyOrganizerNewApplication(input: {
  organizerId: string;
  recruitmentId: string;
  recruitmentTitle: string;
  recruitmentType?: string | null;
  applicantUserId: string;
}): Promise<void> {
  const admin = createAdminClient();
  let name = "応募した人";
  if (admin) {
    const { data } = await admin.from("profiles").select("display_name").eq("id", input.applicantUserId).maybeSingle();
    const n = (data as { display_name?: string | null } | null)?.display_name?.trim();
    if (n) name = n;
  }
  const vendor = input.recruitmentType === "vendor";
  await notifyOrganizerTeam(input.organizerId, {
    title: `${vendor ? "出店" : "スタッフ"}の申し込みが届きました：${input.recruitmentTitle}`,
    body: `${name}さんから申し込みがありました。内容を見て、承認するか決めましょう。`,
    link: `/organizer/recruitments/${input.recruitmentId}`,
    excludeUserId: input.applicantUserId,
  });
}
