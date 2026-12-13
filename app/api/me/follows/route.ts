import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  countAcceptedFollowers,
  countAcceptedFollowing,
  listAcceptedFollowers,
  listAcceptedFollowing,
  unfollow,
} from "@/lib/db/user-follows";
import {
  resolveAvatarUrlByRole,
  type ProfileAvatarFields,
} from "@/lib/profile-avatar";

/**
 * フォロー中の相手が主催者なら、主催者の名前と主催者ページで出す。
 * 主催者のフォローは運営しているアカウントへのフォローとして保存されるので、そのままだと個人名になる。
 * 公開中のお店やイベントがない主催者は、ふつうの利用者として出す。
 */
async function publicOrganizersByProfile(profileIds: string[]) {
  const result = new Map<string, { name: string; href: string; linkLabel: string }>();
  const admin = createAdminClient();
  if (!admin || profileIds.length === 0) return result;
  const { data: orgs } = await admin
    .from("organizers")
    .select("id, profile_id, organization_name")
    .in("profile_id", profileIds);
  const orgIds = (orgs ?? []).map((o) => o.id as string);
  if (orgIds.length === 0) return result;
  const [stores, events] = await Promise.all([
    admin.from("stores").select("id, organizer_id").in("organizer_id", orgIds).eq("status", "public"),
    admin.from("events").select("organizer_id").in("organizer_id", orgIds).eq("status", "published"),
  ]);
  const hasEvent = new Set((events.data ?? []).map((r) => r.organizer_id as string));
  const storeByOrg = new Map(
    (stores.data ?? []).map((r) => [r.organizer_id as string, r.id as string]),
  );
  for (const o of orgs ?? []) {
    const name = (o.organization_name as string | null)?.trim();
    if (!name) continue;
    // 主催者ページにはお店が載らないので、イベントがない主催者はお店のページへ
    const storeId = storeByOrg.get(o.id as string);
    if (hasEvent.has(o.id as string)) {
      result.set(o.profile_id as string, { name, href: `/organizers/${o.id}`, linkLabel: "主催者ページを見る" });
    } else if (storeId) {
      result.set(o.profile_id as string, { name, href: `/stores/${storeId}`, linkLabel: "お店を見る" });
    }
  }
  return result;
}

export async function GET(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }
  const tab = new URL(request.url).searchParams.get("tab") === "following"
    ? "following"
    : "followers";

  const rows =
    tab === "following"
      ? await listAcceptedFollowing(user.id)
      : await listAcceptedFollowers(user.id);

  const ids = rows.map((r) =>
    tab === "following" ? r.followee_id : r.follower_id,
  );
  const supabase = await createClient();
  const profileById = new Map<
    string,
    { displayName: string; avatarUrl: string | null; organizerAvatarUrl: string | null }
  >();
  if (supabase && ids.length > 0) {
    const { data } = await supabase
      .from("profiles")
      .select(
        "id, display_name, avatar_url, participant_avatar_url, organizer_avatar_url, active_profile_role",
      )
      .in("id", ids);
    for (const p of data ?? []) {
      const fields = p as ProfileAvatarFields & { id: string };
      profileById.set(fields.id, {
        displayName: (fields.display_name as string | null)?.trim() || "ユーザー",
        avatarUrl: resolveAvatarUrlByRole(fields),
        organizerAvatarUrl: fields.organizer_avatar_url ?? null,
      });
    }
  }

  const organizers =
    tab === "following"
      ? await publicOrganizersByProfile(ids)
      : new Map<string, { name: string; href: string; linkLabel: string }>();

  const items = rows.map((r) => {
    const id = tab === "following" ? r.followee_id : r.follower_id;
    const profile = profileById.get(id);
    const organizer = organizers.get(id);
    return {
      id,
      displayName: organizer?.name ?? profile?.displayName ?? "ユーザー",
      avatarUrl: (organizer ? profile?.organizerAvatarUrl : null) ?? profile?.avatarUrl ?? null,
      albumHref: organizer?.href ?? `/users/${id}/album`,
      linkLabel: organizer?.linkLabel,
    };
  });

  const [followerCount, followingCount] = await Promise.all([
    countAcceptedFollowers(user.id),
    countAcceptedFollowing(user.id),
  ]);

  let selfName = user.name?.trim() || "ユーザー";
  if (supabase) {
    const { data: self } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    const fromProfile = (self?.display_name as string | null | undefined)?.trim();
    if (fromProfile) selfName = fromProfile;
  }

  return NextResponse.json({
    tab,
    items,
    followerCount,
    followingCount,
    displayName: selfName,
  });
}

export async function DELETE(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }
  const followerId = new URL(request.url).searchParams.get("followerId") ?? "";
  if (!followerId) {
    return NextResponse.json({ error: "followerId が必要です" }, { status: 400 });
  }
  await unfollow(followerId, user.id);
  return NextResponse.json({ ok: true });
}
