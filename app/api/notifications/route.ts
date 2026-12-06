import { createClient } from "@/lib/supabase/server";
import {
  deleteNotifications,
  deleteReadNotifications,
  fetchNotifications,
  getUnreadCount,
  type NotificationAudience,
} from "@/lib/db/notifications";
import { listPendingFollowers } from "@/lib/db/user-follows";
import { fetchPendingApplicationForms } from "@/lib/db/recruitments-mvp";
import {
  getStorePendingApplicationForms,
  getStoreRecruitmentById,
} from "@/lib/created-recruitments-store";
import {
  applicationFormPath,
  getManualFormInputLabels,
  resolveApplicationFormConfig,
} from "@/lib/recruitment-application-form";
import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";

export async function GET(request: Request) {
  const supabase = await createClient();
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const countOnly = searchParams.get("count") === "true";
  // ?audience=organizer|user：いまのモードの通知だけ。指定がなければ全部（前と同じ）
  const audienceParam = searchParams.get("audience");
  const audience: NotificationAudience | undefined =
    audienceParam === "organizer" || audienceParam === "user" ? audienceParam : undefined;
  const other: NotificationAudience | undefined = audience
    ? audience === "organizer"
      ? "user"
      : "organizer"
    : undefined;

  if (countOnly) {
    if (!supabase) {
      return NextResponse.json({ unreadCount: 0, otherUnreadCount: 0 });
    }
    const [unreadCount, otherUnreadCount] = await Promise.all([
      getUnreadCount(supabase, user.id, audience),
      other ? getUnreadCount(supabase, user.id, other) : Promise.resolve(0),
    ]);
    return NextResponse.json({ unreadCount, otherUnreadCount });
  }

  let notifications: Awaited<ReturnType<typeof fetchNotifications>> = [];
  let unreadCount = 0;
  let pendingApplicationForms: {
    applicationId: string;
    recruitmentId: string;
    title: string;
    roleLabel: string | null;
    formUrl: string;
    requiredLabels: string[];
    createdAt: string;
  }[] = [];

  let pendingFollowRequests: {
    followId: string;
    fromUserId: string;
    fromName: string;
    createdAt: string;
  }[] = [];

  if (supabase) {
    // 応募フォームの入力・フォロー申請は利用者としてのことなので、主催者向けの一覧には出さない
    const forUser = audience !== "organizer";
    const [notifs, unread, pending, followRows] = await Promise.all([
      fetchNotifications(supabase, user.id, 50, audience),
      getUnreadCount(supabase, user.id, audience),
      forUser ? fetchPendingApplicationForms(supabase, user.id) : Promise.resolve([]),
      forUser ? listPendingFollowers(user.id) : Promise.resolve([]),
    ]);
    notifications = notifs;
    unreadCount = unread;
    pendingApplicationForms = pending.map((p) => ({
      applicationId: p.applicationId,
      recruitmentId: p.recruitmentId,
      title: p.title,
      roleLabel: p.roleLabel,
      formUrl: applicationFormPath(p.recruitmentId),
      requiredLabels: getManualFormInputLabels(
        resolveApplicationFormConfig(p.applicationFormConfig)
      ),
      createdAt: p.createdAt,
    }));

    const followerIds = followRows.map((f) => f.follower_id);
    let nameById = new Map<string, string>();
    if (followerIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", followerIds);
      nameById = new Map(
        (profiles ?? []).map((p) => [
          p.id as string,
          ((p.display_name as string | null)?.trim() || "ユーザー") as string,
        ]),
      );
    }
    pendingFollowRequests = followRows.map((f) => ({
      followId: f.id,
      fromUserId: f.follower_id,
      fromName: nameById.get(f.follower_id) ?? "ユーザー",
      createdAt: f.created_at,
    }));
  } else {
    const storePending = getStorePendingApplicationForms(user.id);
    pendingApplicationForms = storePending.map((a) => {
      const recruitment = getStoreRecruitmentById(a.recruitment_id);
      const config = resolveApplicationFormConfig(recruitment?.application_form_config);
      return {
        applicationId: a.id,
        recruitmentId: a.recruitment_id,
        title: recruitment?.title ?? "募集",
        roleLabel: recruitment?.roles?.[0]?.name ?? null,
        formUrl: applicationFormPath(a.recruitment_id),
        requiredLabels: getManualFormInputLabels(config),
        createdAt: a.created_at,
      };
    });
  }

  return NextResponse.json({
    notifications,
    unreadCount,
    pendingApplicationForms,
    pendingFollowRequests,
  });
}

/**
 * DELETE: 自分の通知を消す。
 * - body { ids: string[] }：指定した通知（まとめて出している同じ件の通知もいっしょに）
 * - body { read: true, audience }：いまのモードの既読の通知をすべて
 */
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }
  if (!supabase) {
    return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  }
  let body: { ids?: unknown; read?: unknown; audience?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  let deleted: number | null;
  if (body.read === true) {
    const audience: NotificationAudience | undefined =
      body.audience === "organizer" || body.audience === "user" ? body.audience : undefined;
    deleted = await deleteReadNotifications(supabase, user.id, audience);
  } else {
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0).slice(0, 200)
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "消す通知を選んでください" }, { status: 400 });
    }
    deleted = await deleteNotifications(supabase, user.id, ids);
  }
  if (deleted == null) {
    return NextResponse.json({ error: "通知を消せませんでした" }, { status: 500 });
  }
  return NextResponse.json({ deleted });
}
