"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera } from "lucide-react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import type { MyPostItem } from "@/app/api/me/posts/route";
import {
  getPrefetchedMyPosts,
  prefetchMyPosts,
} from "@/lib/prefetch-my-posts";
import {
  prefetchMypageSummary,
  type MypageSummaryResponse,
} from "@/lib/prefetch-mypage-summary";
import { cn } from "@/lib/utils";
import { MY_POSTS_DEMO } from "@/lib/posts/my-posts-demo";
import { listAlbumYears } from "@/lib/posts/group-my-posts-by-season";
import {
  filterAlbumPosts,
  handleFromEmail,
  type AlbumCategoryFilter,
  type AlbumHubTab,
  type AlbumSortKey,
  type AlbumStatusFilter,
} from "@/lib/posts/my-album-view";
import { useOrganizerPro } from "@/lib/organizer-pro-store";
import type { PostMutation } from "./PostCardMenu";
import {
  MyAlbumProfileHeader,
  MyAlbumProfileSkeleton,
  type AlbumProfile,
} from "./MyAlbumProfileHeader";
import { MyAlbumFilterBar } from "./MyAlbumFilterBar";
import { MyAlbumViewTabs } from "./MyAlbumViewTabs";
import { MyAlbumMediaGrid } from "./MyAlbumMediaGrid";
import { MyAlbumMapPane } from "./MyAlbumMapPane";
import { MySharedAlbumsPane } from "./MySharedAlbumsPane";
import { MypageProfileHeader } from "@/components/profile/MypageProfileHeader";
import { ProfileStoreLinks, ProfileStorePhotos, useProfileStores } from "@/components/profile/ProfileStores";
import { PostsViewer } from "@/components/posts/PostsViewer";
import { SHARED_ALBUMS_ENABLED } from "@/lib/posts/shared-albums-flag";
import type { CommunityPost } from "@/lib/posts/mock-feed";

type HostProfile = AlbumProfile;

function tabFromSearch(value: string | null): AlbumHubTab {
  // マップのタブは外した（前の ?tab=map は投稿の一覧を出す）
  if (value === "reels" || value === "reposts") return value;
  if (value === "album" && SHARED_ALBUMS_ENABLED) return value;
  return "posts";
}

export function MyPostsHubClient({
  authorId,
  embedded = false,
}: {
  authorId?: string;
  /** マイページの中に入れるとき。プロフィールの見出しはマイページ側にあるので出さない */
  embedded?: boolean;
} = {}) {
  const isForeign = Boolean(authorId);
  const router = useRouter();
  const { user, loading: authLoading } = useSupabaseUser();
  const isPro = useOrganizerPro();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<MyPostItem[]>([]);
  const [host, setHost] = useState<HostProfile | null>(null);
  const [selfProfile, setSelfProfile] = useState<AlbumProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");
  const [tab, setTab] = useState<AlbumHubTab>(() => {
    if (SHARED_ALBUMS_ENABLED && (searchParams.get("join") || searchParams.get("album"))) return "album";
    if (!isForeign && searchParams.get("view") === "drafts") return "posts";
    return tabFromSearch(searchParams.get("tab"));
  });
  const [category, setCategory] = useState<AlbumCategoryFilter>("all");
  const [sort, setSort] = useState<AlbumSortKey>("new");
  const [status, setStatus] = useState<AlbumStatusFilter>(() =>
    !isForeign && searchParams.get("view") === "drafts" ? "draft" : "all",
  );
  const [albumDetailOpen, setAlbumDetailOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  /** リポストした投稿（タブを開いたときに読む） */
  const [reposts, setReposts] = useState<CommunityPost[] | null>(null);
  /** 縦スワイプで続けて見る画面（開いている投稿の id） */
  const [viewerStartId, setViewerStartId] = useState<string | null>(null);

  useEffect(() => {
    if (!embedded) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    // マイページの中：アルバムの招待・下書きなどのリンクから来たときは、投稿の所まで下げて見せる
    const deep = ["tab", "album", "join", "view"].some((k) => searchParams.get(k));
    if (!deep) return;
    const t = window.setTimeout(() => {
      document.getElementById("mypage-posts")?.scrollIntoView({ behavior: "auto", block: "start" });
    }, 120);
    return () => window.clearTimeout(t);
    // 最初に開いたときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (authorId) {
      let cancelled = false;
      setLoading(true);
      fetch(`/api/users/${authorId}/album`)
        .then(async (res) => {
          if (!res.ok) throw new Error("failed");
          return (await res.json()) as {
            isSelf: boolean;
            locked?: boolean;
            blocked?: boolean;
            blockedByMe?: boolean;
            profile: {
              displayName: string;
              avatarUrl: string | null;
              bio: string | null;
              region?: string | null;
            };
            counts: { posts: number; followers: number; following: number };
            items: MyPostItem[];
          };
        })
        .then((payload) => {
          if (cancelled) return;
          if (payload.isSelf || user?.id === authorId) {
            router.replace("/profile");
            return;
          }
          setLocked(Boolean(payload.locked));
          setBlocked(Boolean(payload.blocked));
          setBlockedByMe(Boolean(payload.blockedByMe));
          setHost({
            displayName: payload.profile.displayName,
            avatarUrl: payload.profile.avatarUrl,
            bio: payload.profile.bio,
            region: payload.profile.region ?? null,
            handle: null,
            isPro: false,
            counts: payload.counts,
          });
          setItems(payload.items.filter((p) => p.status !== "draft"));
          setLoading(false);
        })
        .catch(() => {
          if (!cancelled) {
            setItems([]);
            setLocked(false);
            setLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      setItems([]);
      setHost(null);
      setSelfProfile(null);
      setLoading(false);
      return;
    }

    const applyItems = (arr: MyPostItem[]) => {
      setItems(arr);
      setLoading(false);
    };

    const prefetched = getPrefetchedMyPosts();
    if (prefetched) {
      applyItems(prefetched);
    } else {
      setLoading(true);
      void prefetchMyPosts().then((arr) => {
        applyItems(arr ?? []);
      });
    }

    let cancelled = false;
    void prefetchMypageSummary().then((data: MypageSummaryResponse | null) => {
      if (cancelled || !data) return;
      setSelfProfile({
        displayName: data.profile.displayName,
        avatarUrl: data.profile.avatarUrl,
        bio: data.profile.bio,
        region: data.profile.region,
        handle: handleFromEmail(user.email),
        isPro,
        counts: {
          posts: data.stats.posts,
          followers: data.stats.followers,
          following: data.stats.following,
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [user, authLoading, authorId, router, reloadKey]);

  const settled = !loading && !authLoading;

  const handleMutated = useCallback((id: string, change: PostMutation) => {
    setItems((prev) => {
      if ("deleted" in change) return prev.filter((p) => p.id !== id);
      return prev.map((p) =>
        p.id === id ? { ...p, status: change.status } : p,
      );
    });
  }, []);

  const demoMode = !isForeign && searchParams.get("demo") === "1";
  const sourceItems = useMemo(
    () =>
      demoMode
        ? // 見本（?demo=1）でも縦スワイプの画面を開けるようにする
          MY_POSTS_DEMO.map((p) =>
            p.status === "draft" || p.viewer
              ? p
              : {
                  ...p,
                  viewer: {
                    id: p.id,
                    category: p.category,
                    categoryLabel: p.categoryLabel,
                    title: p.title,
                    body: p.body ?? "",
                    mediaType: p.mediaType,
                    imageUrl: p.imageUrl,
                    authorName: "やま",
                    authorAvatarUrl: null,
                    areaLabel: p.areaLabel ?? "",
                    postedAtLabel: p.dateLabel,
                    likeCount: p.likeCount,
                    commentCount: p.commentCount,
                    tags: p.tags ?? [],
                  },
                },
          )
        : items,
    [demoMode, items],
  );

  const years = useMemo(() => listAlbumYears(sourceItems), [sourceItems]);

  const visiblePosts = useMemo(
    () =>
      filterAlbumPosts(sourceItems, {
        season: "all",
        category,
        year: selectedYear,
        status,
        sort,
        includeDrafts: false,
      }),
    [sourceItems, category, selectedYear, status, sort],
  );

  const profile: AlbumProfile | null = isForeign
    ? host
    : selfProfile
      ? {
          ...selfProfile,
          isPro,
          handle: selfProfile.handle ?? handleFromEmail(user?.email),
          counts: {
            ...selfProfile.counts,
            posts:
              sourceItems.filter((p) => p.status !== "draft").length ||
              selfProfile.counts.posts,
          },
        }
      : user
        ? {
            displayName:
              (user.user_metadata?.display_name as string | undefined) ??
              user.email?.split("@")[0] ??
              "あなた",
            avatarUrl: null,
            bio: null,
            region: null,
            handle: handleFromEmail(user.email),
            isPro,
            counts: {
              posts: sourceItems.filter((p) => p.status !== "draft").length,
              followers: 0,
              following: 0,
            },
          }
        : demoMode
          ? {
              displayName: "やま",
              avatarUrl: "https://picsum.photos/seed/mg-yama/96/96",
              bio: "まちの魅力を、未来のしるしに。",
              region: null,
              handle: "machi_glyph",
              isPro: false,
              counts: {
                posts: sourceItems.filter((p) => p.status !== "draft").length,
                followers: 24,
                following: 18,
              },
            }
          : null;

  const heading =
    isForeign && host ? `${host.displayName}のアルバム` : "マイアルバム";

  // 縦スワイプで見られるのは、今の一覧に出ている公開済みの投稿だけ（下書きは出さない）
  // リール（動画だけ）
  const reelPosts = useMemo(
    () => visiblePosts.filter((p) => p.mediaType === "video" && p.status !== "draft"),
    [visiblePosts],
  );
  useEffect(() => {
    if (tab !== "reposts" || reposts !== null || demoMode) return;
    if (!isForeign && !user) return;
    let cancelled = false;
    fetch(isForeign ? `/api/users/${authorId}/reposts` : "/api/me/reposts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { posts: [] }))
      .then((d: { posts?: CommunityPost[] }) => {
        if (!cancelled) setReposts(d.posts ?? []);
      })
      .catch(() => {
        if (!cancelled) setReposts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, reposts, demoMode, isForeign, user, authorId]);

  // 一覧のタイルに出す形にそろえる（押すと縦スワイプの画面）
  const repostItems = useMemo<MyPostItem[]>(
    () =>
      (demoMode ? [] : (reposts ?? [])).map((p) => ({
        id: p.id,
        title: p.title,
        imageUrl: p.imageUrl,
        mediaType: p.mediaType ?? "image",
        category: p.category,
        categoryLabel: p.categoryLabel,
        status: "public",
        dateLabel: p.postedAtLabel,
        // 日付が空だと一覧の日付の表示で落ちる（Invalid time value）ので、必ず入れる
        createdAt: p.createdAt || new Date().toISOString(),
        visitedFrom: p.visitedFrom ?? null,
        visitedTo: p.visitedTo ?? null,
        likeCount: p.likeCount,
        commentCount: p.commentCount,
        viewCount: 0,
        viewer: p,
      })),
    [reposts, demoMode],
  );

  const viewerPosts = useMemo(
    () =>
      (tab === "reels" ? reelPosts : tab === "reposts" ? repostItems : visiblePosts).flatMap((p) =>
        p.viewer ? [p.viewer] : [],
      ),
    [tab, reelPosts, repostItems, visiblePosts],
  );
  const viewerIndex = viewerStartId
    ? viewerPosts.findIndex((p) => p.id === viewerStartId)
    : -1;
  /** 縦スワイプの画面で消した投稿。閉じたときに一覧から外す（開いている間に外すと位置がずれるため） */
  const removedInViewerRef = useRef<string[]>([]);
  const closeViewer = useCallback(() => {
    const removed = removedInViewerRef.current;
    removedInViewerRef.current = [];
    if (removed.length > 0) setItems((prev) => prev.filter((p) => !removed.includes(p.id)));
    // リポストを取り消したものが一覧に残らないよう、裏で読み直す（今の一覧は出したまま）
    if (tab === "reposts" && !isForeign) {
      fetch("/api/me/reposts", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { posts?: CommunityPost[] } | null) => {
          if (d?.posts) setReposts(d.posts);
        })
        .catch(() => {});
    }
    setViewerStartId(null);
  }, [tab, isForeign]);

  const handleTab = useCallback((next: AlbumHubTab) => {
    setTab(next);
    setAlbumDetailOpen(false);
  }, []);

  // その人が出しているお店（主催者のアカウントのとき）。プロフィールに出し、投稿がまだなければ写真で埋める
  const { stores, owner: storeOwner } = useProfileStores(demoMode ? null : isForeign ? authorId : user?.id);

  const emptyMessage = isForeign
    ? "公開中の記録はまだありません"
    : status === "draft"
      ? "保存した下書きはありません"
      : "まだ投稿がありません";

  const gridOrEmpty = (posts: MyPostItem[]) => {
    const hasStorePhotos = stores.some((st) => st.coverImageUrl || st.galleryImages.length > 0);
    if (posts.length === 0 && status !== "draft" && hasStorePhotos) {
      return (
        <>
          <ProfileStorePhotos stores={stores} />
          {isForeign ? null : (
            <div className="mg-album-empty mt-3">
              <p>まだ投稿がありません</p>
              <Link href="/posts/new" className="mg-album-empty__cta">
                <Camera className="h-4 w-4" aria-hidden />
                写真を追加する
              </Link>
            </div>
          )}
        </>
      );
    }
    if (posts.length === 0) {
      return (
        <div className="mg-album-empty">
          <p>{emptyMessage}</p>
          {isForeign || status === "draft" ? null : (
            <Link href="/posts/new" className="mg-album-empty__cta">
              <Camera className="h-4 w-4" aria-hidden />
              写真を追加する
            </Link>
          )}
        </div>
      );
    }
    return (
      <MyAlbumMediaGrid
        posts={posts}
        onMutated={isForeign ? undefined : handleMutated}
        showMenu={!isForeign}
        addHref={isForeign || status === "draft" ? undefined : "/posts/new"}
        onOpen={setViewerStartId}
      />
    );
  };

  const main = () => {
    if (tab === "album") {
      return (
        <MySharedAlbumsPane
          isOwn={!isForeign}
          demoMode={demoMode}
          posts={sourceItems.filter((p) => p.status !== "draft")}
          profile={profile}
          peerId={authorId}
          initialAlbumId={searchParams.get("album")}
          joinToken={searchParams.get("join")}
          onDetailOpenChange={setAlbumDetailOpen}
        />
      );
    }
    if (tab === "map") {
      return <MyAlbumMapPane posts={visiblePosts} />;
    }
    if (tab === "reposts") {
      if (reposts === null && !demoMode) {
        return <div className="py-10 text-center text-[13px] text-[#8a8882]">読み込み中…</div>;
      }
      if (repostItems.length === 0) {
        return (
          <div className="mg-album-empty">
            <p>{isForeign ? "リポストはまだありません" : "まだリポストはありません"}</p>
            {isForeign ? null : (
              <p className="mt-1 text-[12px] text-[#8a8882]">
                みんなの投稿で ⇄ を押すと、ここに並びます
              </p>
            )}
          </div>
        );
      }
      return (
        <MyAlbumMediaGrid posts={repostItems} showMenu={false} onOpen={setViewerStartId} />
      );
    }
    if (tab === "reels") {
      if (reelPosts.length === 0) {
        return (
          <div className="mg-album-empty">
            <p>{isForeign ? "動画の投稿はまだありません" : "まだ動画はありません"}</p>
            {isForeign ? null : (
              <Link href="/posts/new" className="mg-album-empty__cta">
                <Camera className="h-4 w-4" aria-hidden />
                動画を投稿する
              </Link>
            )}
          </div>
        );
      }
      return (
        <MyAlbumMediaGrid
          posts={reelPosts}
          onMutated={isForeign ? undefined : handleMutated}
          showMenu={!isForeign}
          onOpen={setViewerStartId}
          tall
        />
      );
    }
    return gridOrEmpty(visiblePosts);
  };

  if (embedded && settled && !user && !demoMode) return null;

  if (!isForeign && settled && !user && !demoMode) {
    return (
      <div className="mg-album-hub my-album-page min-h-screen-dvh">
        <div className="my-album-shell">
          <MyAlbumProfileHeader
            profile={null}
            eyebrow="マイアルバム"
            headline="まちの思い出をアルバムに"
            lead="あなたの好きな景色や出来事を、未来のしるしに残そう。"
            isOwn
          />
          <div className="mg-album-empty mg-album-empty--auth">
            <p>ログインすると、自分のアルバムを残せます。</p>
            <Link href="/auth?next=/profile" className="mg-album-empty__cta">
              ログインはこちら
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hideChrome = albumDetailOpen && tab === "album";
  const showPostTools = tab === "posts" && !hideChrome;
  const showSkeleton = !demoMode && (loading || authLoading);

  return (
    <div
      className={cn(
        "mg-album-hub",
        embedded || isForeign
          ? "mg-album-hub--embedded"
          : "my-album-page min-h-screen-dvh",
        isForeign && "min-h-screen-dvh",
      )}
      // ほかの人のページはマイページと同じ白（.mg-album-hub--embedded の透明より強くするため直接指定）
      style={isForeign ? { background: "#fff" } : undefined}
    >
      {/* ほかの人のページも、マイページと同じ形（インスタを参考にした上の部分＋写真の一覧） */}
      <div
        className={
          isForeign
            ? "mx-auto w-full max-w-screen-sm pb-24 min-[900px]:max-w-[760px] min-[900px]:px-6 min-[900px]:pb-10"
            : undefined
        }
      >
      <div className="my-album-shell">
        {isForeign && !hideChrome ? (
          <div className="px-4 pt-1.5 pb-1 min-[900px]:px-0 min-[900px]:pt-5">
            {profile && authorId ? (
              <MypageProfileHeader
                displayName={profile.displayName}
                // アイコン・紹介文が空なら、お店の運営のロゴと紹介文を代わりに出す（本人のプロフィールは書きかえない）
                avatarUrl={profile.avatarUrl || storeOwner?.avatarUrl || null}
                bio={profile.bio?.trim() ? profile.bio : storeOwner?.shortBio ?? null}
                region={profile.region}
                handle={null}
                userId={authorId}
                counts={profile.counts}
                other={{
                  blockedByMe,
                  onFollowChange: (status) => {
                    if (status === "accepted" || status === "none") {
                      setReloadKey((n) => n + 1);
                      setReposts(null);
                    }
                  },
                  onBlockChange: () => setReloadKey((n) => n + 1),
                }}
              />
            ) : (
              <div className="h-[150px]" aria-hidden />
            )}
          </div>
        ) : null}
        {embedded || isForeign || hideChrome ? null : showSkeleton ? (
          <MyAlbumProfileSkeleton />
        ) : (
          <MyAlbumProfileHeader
            profile={profile}
            eyebrow={heading}
            headline="まちの思い出をアルバムに"
            lead="あなたの好きな景色や出来事を、未来のしるしに残そう。"
            isOwn={!isForeign}
            authorId={authorId}
            shareUserId={isForeign ? authorId : user?.id}
            onSelectPosts={() => handleTab("posts")}
          />
        )}

        {isForeign && locked && !showSkeleton ? (
          <div className="mg-album-empty mg-album-locked">
            {blocked ? (
              <>
                <p className="mg-album-locked__title">
                  {blockedByMe ? "このユーザーをブロックしています" : "このアルバムは表示できません"}
                </p>
                {blockedByMe ? (
                  <p>名前の横の「…」からブロックを解除できます。</p>
                ) : null}
              </>
            ) : (
              <>
                <p className="mg-album-locked__title">このアカウントは非公開です</p>
                <p>フォローが承認されると、アルバムを見られます。</p>
              </>
            )}
          </div>
        ) : null}

        <div className="mg-album-controls">
          {showPostTools && (!isForeign || (!locked && !showSkeleton)) ? (
            // スマホ・タブレット縦では、写真の一覧をすぐ見せるため絞り込み・並び順は出さない（PC だけ）。
            <div className="mg-album-toolbar max-[899px]:!hidden">
              <MyAlbumFilterBar
                category={category}
                onCategory={setCategory}
                sort={sort}
                onSort={setSort}
                year={selectedYear}
                years={years}
                onYear={setSelectedYear}
                status={status}
                onStatus={setStatus}
                hideDrafts={isForeign}
              />
            </div>
          ) : null}

          {hideChrome || (isForeign && (locked || showSkeleton)) ? null : <ProfileStoreLinks stores={stores} />}

          {hideChrome || (isForeign && (locked || showSkeleton)) ? null : (
            <MyAlbumViewTabs value={tab} onChange={handleTab} showAlbum={SHARED_ALBUMS_ENABLED} />
          )}

        </div>

        <div className="mg-album-main">
          {showSkeleton ? (
            <div className="mg-album-grid">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="mg-album-tile is-skeleton">
                  <div className="mg-album-tile__photo" />
                  <div className="mg-album-tile__meta">
                    <div className="mg-album-skel mg-album-skel--date" />
                    <div className="mg-album-skel mg-album-skel--title" />
                  </div>
                </div>
              ))}
            </div>
          ) : isForeign && locked ? null : (
            main()
          )}
        </div>
      </div>
      </div>
      {viewerIndex >= 0 ? (
        <PostsViewer
          posts={viewerPosts}
          startIndex={viewerIndex}
          onClose={closeViewer}
          title={tab === "reposts" ? "リポスト" : tab === "reels" ? "リール" : "投稿"}
          onModerated={(m) => {
            if ("postId" in m) removedInViewerRef.current.push(m.postId);
          }}
        />
      ) : null}
    </div>
  );
}
