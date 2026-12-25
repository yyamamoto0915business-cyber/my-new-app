import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrganizerAccess, roleAtLeast } from "@/lib/organizer/team";
import { filterPostsVisibleDespitePrivateAccounts } from "@/lib/db/account-privacy";
import { filterModerated } from "@/lib/db/moderation";
import {
  createCommunityPost,
  listPublicCommunityPosts,
} from "@/lib/db/community-posts";
import { listLikedPostIds } from "@/lib/db/community-post-likes";
import {
  applyLikedByMe,
  buildPostTitleFromDraft,
  mapDbCommunityPostToView,
} from "@/lib/posts/map-community-post";
import { POST_PHOTO_MAX_COUNT } from "@/lib/posts/post-photos";
import { arrangeFeedWithPromos } from "@/lib/posts/promo-feed";
import { listUnclaimedProxyOrganizerIds } from "@/lib/stores/editorial-pr";
import {
  POST_VIDEO_MAX_DURATION_SEC,
  isVideoDurationValid,
} from "@/lib/posts/post-video";
import type { PostCategory } from "@/lib/posts/mock-feed";
import { parseVisitedRangeInput } from "@/lib/posts/visited-range";

/** 一覧を整える前に DB から取る件数（整えたあと limit 件に切る） */
const FEED_FETCH_ROWS = 400;

const CATEGORIES = new Set<PostCategory>([
  "spot",
  "kitchen",
  "scenery",
  "event",
  "trip",
]);

function normalizeGalleryUrls(value: unknown, coverUrl: string): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>([coverUrl]);
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const url = item.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= POST_PHOTO_MAX_COUNT - 1) break;
  }
  return out;
}

/**
 * 団体（主催者）として投稿するときの確認。
 * その人が、その団体の編集者以上（オーナー・管理者を含む）であることをサーバーで確かめる。
 * 通らなければ理由つきで返す（個人の投稿として勝手に出すことはしない）。
 */
async function resolvePostingOrganizer(
  userId: string,
  organizerId: string,
): Promise<
  | { ok: true; organizerId: string; name: string }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, status: 503, error: "主催者の情報を確認できません" };
  }
  const access = await getOrganizerAccess(supabase, userId);
  if (!access || access.organizerId !== organizerId) {
    return { ok: false, status: 403, error: "この主催者として投稿する権限がありません" };
  }
  if (!roleAtLeast(access.role, "editor")) {
    return { ok: false, status: 403, error: "団体としての投稿は、編集者以上だけができます" };
  }
  const reader = createAdminClient() ?? supabase;
  const { data } = await reader
    .from("organizers")
    .select("organization_name")
    .eq("id", organizerId)
    .maybeSingle();
  const name = ((data?.organization_name as string | undefined) ?? "").trim();
  return { ok: true, organizerId, name: name || "主催者" };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const categoryParam = searchParams.get("category");
  const category =
    categoryParam === "shop" ? "spot" : categoryParam;
  const limitRaw = searchParams.get("limit");
  const limitNum = limitRaw ? Math.min(200, Math.max(1, Number(limitRaw))) : 120;
  const limit = Number.isFinite(limitNum) ? limitNum : 120;

  try {
    // 代わりに掲載の投稿は 1 主催者 1 件に絞るので、多めに取ってから整えて limit 件にする
    const [rows, user, promoOrganizerIds] = await Promise.all([
      listPublicCommunityPosts({
        category:
          category &&
          category !== "all" &&
          CATEGORIES.has(category as PostCategory)
            ? (category as PostCategory)
            : "all",
        // 少なく取ると代わりに掲載の投稿だけで埋まり、利用者の投稿が届かないので、いつも多めに取る
        limit: FEED_FETCH_ROWS,
      }),
      getApiUser(),
      listUnclaimedProxyOrganizerIds(createAdminClient()),
    ]);
    const visible = await filterModerated(
      await filterPostsVisibleDespitePrivateAccounts(rows, user?.id ?? null),
      user?.id ?? null,
      "post",
    );

    const views = arrangeFeedWithPromos(
      visible.map((row) => {
        const view = mapDbCommunityPostToView(row);
        return row.organizer_id && promoOrganizerIds.has(row.organizer_id)
          ? { ...view, isPromo: true }
          : view;
      }),
    ).slice(0, limit);
    if (!user) {
      return NextResponse.json(views, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const likedIds = await listLikedPostIds(
      user.id,
      views.map((p) => p.id),
    );
    return NextResponse.json(applyLikedByMe(views, likedIds), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("posts GET:", e);
    return NextResponse.json([], {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}

export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON が不正です" }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const mediaType = String(data.mediaType ?? "video");
  const category = String(data.category ?? "scenery");
  const titleRaw = String(data.title ?? "");
  const bodyText = String(data.body ?? "").slice(0, 1000);
  const areaLabel = String(data.area ?? "").slice(0, 120);
  const mediaUrl = String(data.mediaUrl ?? "").trim();
  const statusRaw = String(data.status ?? "public");
  // 団体の投稿に「フォロワーだけ」はない（団体はフォローを承認する仕組みがないため、公開か下書き）
  const hasOrganizer =
    typeof data.organizerId === "string" && data.organizerId.trim() !== "";
  const status =
    statusRaw === "draft"
      ? "draft"
      : statusRaw === "hidden" && !hasOrganizer
        ? "hidden"
        : "public";
  const isDraft = status === "draft";

  // 団体として投稿するとき（主催者モードから）。権限をサーバーで確かめる
  const organizerIdRaw =
    typeof data.organizerId === "string" ? data.organizerId.trim() : "";
  let organizer: { organizerId: string; name: string } | null = null;
  if (organizerIdRaw) {
    const resolved = await resolvePostingOrganizer(user.id, organizerIdRaw);
    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }
    organizer = { organizerId: resolved.organizerId, name: resolved.name };
  }

  if (!CATEGORIES.has(category as PostCategory)) {
    return NextResponse.json({ error: "カテゴリが不正です" }, { status: 400 });
  }
  if (!mediaUrl) {
    return NextResponse.json({ error: "メディアURLが必要です" }, { status: 400 });
  }

  const visited = parseVisitedRangeInput(data.visitedFrom, data.visitedTo);
  if (!visited.ok) {
    return NextResponse.json({ error: visited.error }, { status: 400 });
  }

  if (mediaType === "image") {
    const title = titleRaw.trim();
    if (!title && !isDraft) {
      return NextResponse.json({ error: "タイトルは必須です" }, { status: 400 });
    }
    const galleryImages = normalizeGalleryUrls(data.galleryImages, mediaUrl);

    try {
      const row = await createCommunityPost({
        authorId: user.id,
        authorDisplayName: organizer?.name ?? user.name ?? "ユーザー",
        organizerId: organizer?.organizerId ?? null,
        category: category as PostCategory,
        title: (title || "無題の下書き").slice(0, 100),
        body: bodyText,
        areaLabel,
        mediaUrl,
        galleryImages,
        mediaType: "image",
        status,
        relatedUrl: String(data.relatedUrl ?? "").trim(),
        visitedFrom: visited.visitedFrom,
        visitedTo: visited.visitedTo,
      });

      return NextResponse.json(mapDbCommunityPostToView(row), { status: 201 });
    } catch (e) {
      console.error("posts POST image:", e);
      return NextResponse.json(
        { error: "投稿の保存に失敗しました" },
        { status: 500 },
      );
    }
  }

  const durationSec = Number(data.durationSec);
  if (!isVideoDurationValid(durationSec)) {
    return NextResponse.json(
      { error: `動画は${POST_VIDEO_MAX_DURATION_SEC}秒以内にしてください` },
      { status: 400 },
    );
  }

  const title = buildPostTitleFromDraft({ title: titleRaw, body: bodyText });

  try {
    const row = await createCommunityPost({
      authorId: user.id,
      authorDisplayName: organizer?.name ?? user.name ?? "ユーザー",
      organizerId: organizer?.organizerId ?? null,
      category: category as PostCategory,
      title,
      body: bodyText,
      areaLabel,
      mediaUrl,
      durationSec,
      mediaType: "video",
      status,
      relatedUrl: String(data.relatedUrl ?? "").trim(),
      visitedFrom: visited.visitedFrom,
      visitedTo: visited.visitedTo,
    });

    return NextResponse.json(mapDbCommunityPostToView(row), { status: 201 });
  } catch (e) {
    console.error("posts POST video:", e);
    return NextResponse.json(
      { error: "投稿の保存に失敗しました" },
      { status: 500 },
    );
  }
}
