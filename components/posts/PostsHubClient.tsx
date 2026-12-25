"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  applyPostFilters,
  type CommunityPost,
  type PostCategoryTab,
  type PostDateKey,
  type PostSortKey,
} from "@/lib/posts/mock-feed";
import { fetchJsonArray } from "@/lib/fetch-json-array";
import { PostsGrid } from "@/components/posts/PostsGrid";
import { PostsSearch } from "@/components/posts/PostsSearch";
import { PostsViewer, type ViewerModeration } from "@/components/posts/PostsViewer";
import {
  PostsDiscoverFooter,
  PostsFollowingStories,
} from "@/components/posts/PostsDiscover";
import { collectPopularTags, postMatchesArea } from "@/lib/posts/area-label";
import { arrangeFeedWithPromos } from "@/lib/posts/promo-feed";
import styles from "./PostsExplore.module.css";

/** グリッドに一度に足す件数（3 列 × 8 行） */
const GRID_PAGE_SIZE = 24;

export function PostsHubClient() {
  // 絞りこみの帯はやめた（スマホと同じく検索とタグで探す）。並びは人気順
  const category: PostCategoryTab = "all";
  const area = "";
  const sort: PostSortKey = "popular";
  const dateKey: PostDateKey = "all";
  const [apiPosts, setApiPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(GRID_PAGE_SIZE);
  /** 全画面ビューア：一覧から開くときは null（絞り込み結果を使う） */
  const [viewer, setViewer] = useState<{
    posts: CommunityPost[] | null;
    index: number;
  } | null>(null);

  const loadPosts = useCallback(async (cat: PostCategoryTab) => {
    setLoading(true);
    setLoadError(false);
    const qs = cat !== "all" ? `?category=${encodeURIComponent(cat)}` : "";
    const result = await fetchJsonArray<CommunityPost>(`/api/posts${qs}`);
    if (result.ok) {
      setApiPosts(result.data);
      setLoadError(false);
    } else {
      setLoadError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPosts(category);
  }, [category, loadPosts]);

  const posts = useMemo(
    () =>
      // 人気順で並べたあとも、代わりに掲載の投稿は利用者の投稿の間にはさむ
      arrangeFeedWithPromos(
        applyPostFilters(apiPosts, {
          category,
          sort,
          date: dateKey,
          // 「#カフェ」でもタグに当たるよう先頭の # は外す
          query: query.trim().replace(/^[#＃]/, ""),
        }).filter((post) => postMatchesArea(post, area)),
      ),
    [apiPosts, category, area, sort, dateKey, query],
  );

  useEffect(() => {
    setVisibleCount(GRID_PAGE_SIZE);
  }, [category, area, sort, dateKey, query]);

  const loadMore = useCallback(
    () => setVisibleCount((c) => c + GRID_PAGE_SIZE),
    [],
  );
  /** ビューアで通報・ブロックしたもの。閉じたときに一覧から外す */
  const moderatedRef = useRef<ViewerModeration[]>([]);
  const closeViewer = useCallback(() => {
    const moderated = moderatedRef.current;
    moderatedRef.current = [];
    if (moderated.length > 0) {
      setApiPosts((prev) =>
        prev.filter(
          (p) =>
            !moderated.some((m) =>
              "postId" in m ? m.postId === p.id : m.authorId === p.authorId,
            ),
        ),
      );
    }
    setViewer(null);
  }, []);
  const openFromGrid = useCallback(
    (index: number) => setViewer({ posts: null, index }),
    [],
  );
  const popularTags = useMemo(() => collectPopularTags(apiPosts, 8), [apiPosts]);

  const renderGrid = (variant: "default" | "mobile" = "default") => (
    <PostsGrid
      variant={variant}
      posts={posts}
      loading={loading}
      loadError={loadError}
      onRetry={() => void loadPosts(category)}
      onOpen={openFromGrid}
      visibleCount={visibleCount}
      onLoadMore={loadMore}
    />
  );

  return (
    <div className="posts-board-page">
      {/* スマホも PC も同じ部品（PC は真ん中の列に置く。2026-12-11） */}
      <main className={cn("posts-board-main posts-board-main--mobile", styles.mobileMain)}>
        <div className={styles.mobileTop}>
          <div className={styles.mobileTitleRow}>
            <span className={styles.mobileEyebrow}>COMMUNITY</span>
            <h1 className={styles.mobileTitle}>みんなの投稿</h1>
            {/* PC は右下の丸いボタンの代わりに、見出しの横に置く */}
            <Link href="/posts/new" className={styles.pcPostButton}>
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
              投稿する
            </Link>
          </div>
          <div className={styles.mobileSearchRow}>
            <PostsSearch value={query} onQueryChange={setQuery} />
            <Link href="/saved" className={styles.mobileSavedLink} aria-label="お気に入り">
              <Bookmark className="h-[22px] w-[22px]" aria-hidden />
            </Link>
          </div>
          <PostsFollowingStories
            onOpen={(story) => setViewer({ posts: story.posts, index: 0 })}
          />
        </div>

        <section aria-label="投稿一覧">{renderGrid("mobile")}</section>


        {!loading ? (
          <PostsDiscoverFooter
            tags={popularTags}
            onTagSelect={(tag) => {
              setQuery(tag);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : null}

        <Link href="/posts/new" className={styles.fab}>
          <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          投稿する
        </Link>
      </main>

      {viewer ? (
        <PostsViewer
          posts={viewer.posts ?? posts}
          startIndex={viewer.index}
          onClose={closeViewer}
          onModerated={(m) => moderatedRef.current.push(m)}
        />
      ) : null}
    </div>
  );
}
