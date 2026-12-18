import type { SupabaseClient } from "@supabase/supabase-js";
import { applicationFormPath } from "@/lib/recruitment-application-form";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeNotificationLink } from "@/lib/notification-link";

export type NotificationType =
  | "new_message"
  | "system_message"
  | "participation_confirmed"
  | "status_updated"
  | "other"
  | "follow_request"
  | "follow_accepted"
  | "post_like";

/** 利用者向け／主催者向け（ベルはいまのモードの分だけを出す） */
export type NotificationAudience = "user" | "organizer";

export function parseNotificationAudience(v: string | null | undefined): NotificationAudience {
  return v === "organizer" ? "organizer" : "user";
}

export type Notification = {
  id: string;
  audience?: NotificationAudience;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function createNotification(
  supabase: SupabaseClient,
  userId: string,
  type: NotificationType,
  title: string,
  options?: { body?: string; link?: string; audience?: NotificationAudience }
): Promise<Notification | null> {
  const audience = options?.audience ?? "user";
  const link = safeNotificationLink(options?.link);
  // お知らせを作る関数は service_role だけが呼べる（だれでも他人にお知らせを送れないように）
  const db = createAdminClient() ?? supabase;
  const { data, error } =
    audience === "organizer"
      ? await db.rpc("create_notification_with_audience", {
          p_user_id: userId,
          p_type: type,
          p_title: title,
          p_body: options?.body ?? null,
          p_link: link,
          p_audience: audience,
        })
      : await db.rpc("create_notification_for_user", {
          p_user_id: userId,
          p_type: type,
          p_title: title,
          p_body: options?.body ?? null,
          p_link: link,
        });

  if (error || !data) return null;
  if (typeof window === "undefined") {
    void import("@/lib/push/send")
      .then((mod) =>
        mod.sendPushToUser(userId, {
          title,
          body: options?.body,
          link,
        })
      )
      .catch((err) => {
        console.error("[push]", err);
      });
  }
  const { data: notif } = await supabase
    .from("notifications")
    .select("*")
    .eq("id", data)
    .single();
  return notif as Notification | null;
}

export async function fetchNotifications(
  supabase: SupabaseClient,
  userId: string,
  limit = 50,
  audience?: NotificationAudience
): Promise<Notification[]> {
  let q = supabase.from("notifications").select("*").eq("user_id", userId);
  if (audience) q = q.eq("audience", audience);
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return [];
  return (data ?? []) as Notification[];
}

export async function getUnreadCount(
  supabase: SupabaseClient,
  userId: string,
  audience?: NotificationAudience
): Promise<number> {
  let q = supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (audience) q = q.eq("audience", audience);
  const { count, error } = await q;

  if (error) return 0;
  return count ?? 0;
}

export async function markAsRead(
  supabase: SupabaseClient,
  notificationId: string,
  userId: string
): Promise<boolean> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", userId);

  return !error;
}

export async function markAllAsRead(
  supabase: SupabaseClient,
  userId: string,
  audience?: NotificationAudience
): Promise<boolean> {
  let q = supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);
  if (audience) q = q.eq("audience", audience);
  const { error } = await q;

  return !error;
}

/** 既読の通知は、この日数がたったら毎日の処理で消す */
export const READ_NOTIFICATION_RETENTION_DAYS = 30;

/** 自分の通知を消す（ids で指定）。消した件数を返す。失敗したら null */
export async function deleteNotifications(
  supabase: SupabaseClient,
  userId: string,
  ids: string[]
): Promise<number | null> {
  if (ids.length === 0) return 0;
  const { data, error } = await supabase
    .from("notifications")
    .delete()
    .eq("user_id", userId)
    .in("id", ids)
    .select("id");
  if (error) return null;
  return data?.length ?? 0;
}

/** 自分の既読の通知をまとめて消す（いまのモードの分だけ）。消した件数を返す。失敗したら null */
export async function deleteReadNotifications(
  supabase: SupabaseClient,
  userId: string,
  audience?: NotificationAudience
): Promise<number | null> {
  let q = supabase.from("notifications").delete().eq("user_id", userId).not("read_at", "is", null);
  if (audience) q = q.eq("audience", audience);
  const { data, error } = await q.select("id");
  if (error) return null;
  return data?.length ?? 0;
}

/** 毎日の処理：既読になって一定の日数がたった通知を、全員分消す（管理者の権限で呼ぶ）。未読は消さない */
export async function deleteOldReadNotifications(
  admin: SupabaseClient,
  days = READ_NOTIFICATION_RETENTION_DAYS
): Promise<number> {
  const before = new Date(Date.now() - days * 86_400_000).toISOString();
  const { count, error } = await admin
    .from("notifications")
    .delete({ count: "exact" })
    .not("read_at", "is", null)
    .lt("read_at", before);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export type EventParticipantNotifyKind = "message" | "emergency";

const STAFF_ACTIVE_STATUSES = ["accepted", "confirmed", "checked_in", "completed"] as const;

export async function fetchEventParticipantUserIds(
  supabase: SupabaseClient,
  eventId: string
): Promise<string[]> {
  const [{ data: participants }, { data: checkins }] = await Promise.all([
    supabase
      .from("event_participants")
      .select("user_id")
      .eq("event_id", eventId)
      .not("status", "eq", "declined"),
    supabase
      .from("event_checkins")
      .select("user_id")
      .eq("event_id", eventId)
      .not("user_id", "is", null),
  ]);

  const ids = new Set<string>();
  for (const row of participants ?? []) {
    if (row.user_id) ids.add(row.user_id);
  }
  for (const row of checkins ?? []) {
    if (row.user_id) ids.add(row.user_id);
  }
  return Array.from(ids);
}

/** このイベントのスタッフ募集で採用済みのユーザーID */
export async function fetchEventStaffUserIds(
  supabase: SupabaseClient,
  eventId: string
): Promise<string[]> {
  const { data: recruitments, error: recError } = await supabase
    .from("recruitments")
    .select("id")
    .eq("event_id", eventId);

  if (recError || !recruitments?.length) return [];

  const recruitmentIds = recruitments.map((r) => r.id as string);
  const { data: applications, error: appError } = await supabase
    .from("recruitment_applications")
    .select("user_id, status")
    .in("recruitment_id", recruitmentIds)
    .in("status", [...STAFF_ACTIVE_STATUSES]);

  if (appError || !applications?.length) return [];

  const ids = new Set<string>();
  for (const row of applications) {
    if (row.user_id) ids.add(row.user_id as string);
  }
  return Array.from(ids);
}

export async function notifyEventParticipants(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    eventTitle: string;
    kind: EventParticipantNotifyKind;
    content: string;
    excludeUserId?: string;
  }
): Promise<{ sent: number; total: number }> {
  const recipientIds = await fetchEventParticipantUserIds(supabase, input.eventId);
  const targets = input.excludeUserId
    ? recipientIds.filter((id) => id !== input.excludeUserId)
    : recipientIds;

  const title =
    input.kind === "emergency"
      ? `【重要】${input.eventTitle}`
      : `${input.eventTitle}からのお知らせ`;
  const link = `/events/${input.eventId}`;

  let sent = 0;
  for (const userId of targets) {
    const notif = await createNotification(supabase, userId, "system_message", title, {
      body: input.content,
      link,
    });
    if (notif) sent++;
  }

  return { sent, total: targets.length };
}

/** イベントに登録されたスタッフへお知らせ通知を送信 */
export async function notifyEventStaff(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    eventTitle: string;
    content: string;
    excludeUserId?: string;
  }
): Promise<{ sent: number; total: number }> {
  const recipientIds = await fetchEventStaffUserIds(supabase, input.eventId);
  const targets = input.excludeUserId
    ? recipientIds.filter((id) => id !== input.excludeUserId)
    : recipientIds;

  const title = `【スタッフ連絡】${input.eventTitle}`;
  const link = `/events/${input.eventId}`;

  let sent = 0;
  for (const userId of targets) {
    const notif = await createNotification(supabase, userId, "system_message", title, {
      body: input.content,
      link,
    });
    if (notif) sent++;
  }

  return { sent, total: targets.length };
}

/** 募集の承認済みスタッフへお知らせ通知を送信（ダッシュボードお知らせと同じ通知経路） */
export async function notifyRecruitmentStaff(
  supabase: SupabaseClient,
  input: {
    recruitmentId: string;
    recruitmentTitle: string;
    eventId?: string | null;
    content: string;
    excludeUserId?: string;
    targetUserIds?: string[];
  }
): Promise<{ sent: number; total: number; failedParticipantIds: string[] }> {
  const { data: applications, error } = await supabase
    .from("recruitment_applications")
    .select("user_id, status")
    .eq("recruitment_id", input.recruitmentId)
    .in("status", [...STAFF_ACTIVE_STATUSES]);

  if (error) {
    throw error;
  }

  const acceptedIds = new Set<string>();
  for (const row of applications ?? []) {
    if (row.user_id) acceptedIds.add(row.user_id as string);
  }

  let recipientIds =
    input.targetUserIds && input.targetUserIds.length > 0
      ? input.targetUserIds.filter((id) => acceptedIds.has(id))
      : Array.from(acceptedIds);

  if (input.excludeUserId) {
    recipientIds = recipientIds.filter((id) => id !== input.excludeUserId);
  }

  const title = `【スタッフ連絡】${input.recruitmentTitle}`;
  const link = input.eventId
    ? `/events/${input.eventId}`
    : `/volunteer/${input.recruitmentId}`;

  let sent = 0;
  const failedParticipantIds: string[] = [];
  for (const userId of recipientIds) {
    const notif = await createNotification(supabase, userId, "system_message", title, {
      body: input.content,
      link,
    });
    if (notif) sent++;
    else failedParticipantIds.push(userId);
  }

  return { sent, total: recipientIds.length, failedParticipantIds };
}

/** 応募後: フォーム入力を促すお知らせ */
export async function notifyApplicationFormRequired(
  supabase: SupabaseClient,
  userId: string,
  recruitment: { id: string; title: string }
): Promise<boolean> {
  const notif = await createNotification(
    supabase,
    userId,
    "system_message",
    "応募フォームの入力が必要です",
    {
      body: "必須項目を入力して提出しないと、応募は完了しません。",
      link: applicationFormPath(recruitment.id),
    }
  );
  return Boolean(notif);
}
