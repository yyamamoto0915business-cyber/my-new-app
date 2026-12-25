"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bookmark, CalendarDays, Heart, ImageIcon, Play, Store } from "lucide-react";
import { getBookmarks, toggleBookmark } from "@/lib/bookmark-storage";
import { getFavoriteStoreIds, setStoreFavorite } from "@/lib/store-favorites";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import type { Event } from "@/lib/db/types";
import type { StoreRecord } from "@/lib/stores/types";
import type { CommunityPost } from "@/lib/posts/mock-feed";
import { PostsViewer } from "@/components/posts/PostsViewer";
import { formatEventDateTime } from "@/lib/format-date";
import { cn } from "@/lib/utils";

/**
 * お気に入り（2026-12-10〜 インスタの「保存済み」を参考に）。
 * いいねした投稿が主役（3列の写真）。お店・まちの情報はアイコンの切りかえで。
 */
type Tab = "posts" | "stores" | "events";

const TABS: { id: Tab; label: string; icon: typeof Heart }[] = [
  { id: "posts", label: "いいねした投稿", icon: Heart },
  { id: "stores", label: "お気に入りのお店", icon: Store },
  { id: "events", label: "保存したまちの情報", icon: CalendarDays },
];

function parseTab(value: string | null): Tab {
  return value === "events" || value === "stores" ? value : "posts";
}

export function SavedPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));

  const setTab = useCallback(
    (next: Tab) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "posts") params.delete("tab");
      else params.set("tab", next);
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="relative z-[1] min-h-svh bg-white">
      <div className="mx-auto max-w-[935px]">
        <header className="px-4 pb-1 pt-4 min-[900px]:px-0 min-[900px]:pt-8">
          <h1 className="font-serif text-[20px] font-semibold tracking-[0.02em] text-[#163828]">
            お気に入り
          </h1>
          <p className="mt-0.5 text-[12px] text-[#7b877f]">{current.label}</p>
        </header>

        <nav
          className="sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-[2] min-[900px]:top-[var(--mg-pc-top-nav-h,52px)] grid grid-cols-3 border-b border-[#e9ece8] bg-white"
          aria-label="お気に入りの切りかえ"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.label}
                title={t.label}
                aria-current={on ? "page" : undefined}
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative flex h-11 items-center justify-center border-0 bg-transparent outline-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2f7d4e]/30",
                  on ? "text-[#163828]" : "text-[#a3aaa5] hover:text-[#5f6d64]",
                )}
              >
                <Icon className="h-[21px] w-[21px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                <span
                  className={cn(
                    "absolute inset-x-8 -bottom-px h-[2px] rounded-full",
                    on ? "bg-[#163828]" : "bg-transparent",
                  )}
                  aria-hidden
                />
              </button>
            );
          })}
        </nav>

        <main className="pb-28 pt-[2px]">
          {tab === "posts" ? (
            <LikedPostsPanel />
          ) : tab === "stores" ? (
            <FavoriteStoresPanel />
          ) : (
            <SavedEventsPanel />
          )}
        </main>
      </div>
    </div>
  );
}

/* ---------- 共通 ---------- */

function Loading() {
  return (
    <div className="grid grid-cols-3 gap-[2px]" aria-label="読み込み中">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="aspect-[4/5] animate-pulse bg-[#f1f3f0]" />
      ))}
    </div>
  );
}

function Empty({
  icon: Icon,
  title,
  body,
  href,
  action,
}: {
  icon: typeof Heart;
  title: string;
  body: string;
  href: string;
  action: string;
}) {
  return (
    <div className="flex flex-col items-center px-8 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#163828] text-[#163828]">
        <Icon className="h-7 w-7" strokeWidth={1.8} aria-hidden />
      </span>
      <p className="mt-4 font-serif text-[18px] font-semibold text-[#163828]">{title}</p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#7b877f]">{body}</p>
      <Link href={href} className="mt-4 text-[14px] font-semibold text-[#2f7d4e]">
        {action}
      </Link>
    </div>
  );
}

/* ---------- いいねした投稿 ---------- */

function LikedPostsPanel() {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const load = useCallback((quiet = false) => {
    let cancelled = false;
    if (!quiet) setLoading(true);
    fetchWithTimeout("/api/me/liked-posts")
      .then(async (r) => {
        if (r.status === 401) {
          if (!cancelled) setUnauthorized(true);
          return;
        }
        const data = (await r.json()) as { posts?: CommunityPost[] };
        if (!cancelled) setPosts(Array.isArray(data.posts) ? data.posts : []);
      })
      .catch(() => {
        if (!cancelled && !quiet) setPosts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  const closeViewer = useCallback(() => {
    setViewerIndex(null);
    // 見ている間にいいねを外した投稿を消す
    load(true);
  }, [load]);

  if (loading) return <Loading />;
  if (unauthorized) {
    return (
      <Empty
        icon={Heart}
        title="いいねした投稿"
        body="ログインすると、いいねした投稿がここにまとまります"
        href="/auth?next=/saved"
        action="ログイン"
      />
    );
  }
  if (posts.length === 0) {
    return (
      <Empty
        icon={Heart}
        title="いいねした投稿"
        body="気になった投稿にいいねすると、ここにまとまります"
        href="/posts"
        action="みんなの投稿を見る"
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-[2px]">
        {posts.map((post, i) => {
          const isVideo = post.mediaType === "video";
          const src = post.imageUrl;
          return (
            <button
              key={post.id}
              type="button"
              onClick={() => setViewerIndex(i)}
              className="relative block aspect-[4/5] overflow-hidden bg-[#f1f3f0] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2f7d4e]/40"
              aria-label={post.title ? `投稿：${post.title.slice(0, 30)}` : "投稿を見る"}
            >
              {src ? (
                <Image
                  src={src}
                  alt=""
                  fill
                  className="object-cover transition-transform duration-300 hover:scale-[1.03]"
                  sizes="(max-width: 935px) 33vw, 310px"
                />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[#a3aaa5]">
                  <ImageIcon className="h-5 w-5" aria-hidden />
                </span>
              )}
              {isVideo ? (
                <span className="absolute right-1.5 top-1.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                  <Play className="h-4 w-4" fill="currentColor" aria-hidden />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {viewerIndex !== null ? (
        <PostsViewer
          posts={posts}
          startIndex={viewerIndex}
          onClose={closeViewer}
          title="いいね"
        />
      ) : null}
    </>
  );
}

/* ---------- お気に入りのお店 ---------- */

function FavoriteStoresPanel() {
  const [ids, setIds] = useState<string[] | null>(null);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setIds(getFavoriteStoreIds());
  }, []);

  useEffect(() => {
    if (ids === null) return;
    if (ids.length === 0) {
      setStores([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    fetchWithTimeout(`/api/stores?ids=${encodeURIComponent(ids.join(","))}`)
      .then((r) => r.json())
      .then((data: StoreRecord[]) => {
        if (cancelled) return;
        const map = new Map((Array.isArray(data) ? data : []).map((s) => [s.id, s]));
        setStores(ids.map((id) => map.get(id)).filter((s): s is StoreRecord => s != null));
      })
      .catch(() => {
        if (!cancelled) setStores([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // ids は外すときにだけ変わる。外したお店は下で消すので取り直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids === null]);

  const remove = (id: string) => {
    setStoreFavorite(id, false);
    setStores((list) => list.filter((s) => s.id !== id));
  };

  if (loading) return <Loading />;
  if (stores.length === 0) {
    return (
      <Empty
        icon={Store}
        title="お気に入りのお店"
        body="お店のページで ♡ を押すと、ここにまとまります"
        href="/"
        action="お店を探す"
      />
    );
  }

  return (
    <ul className="divide-y divide-[#f0f2ef] px-4 min-[900px]:px-0">
      {stores.map((store) => {
        const photo = store.coverImageUrl || store.galleryImages[0] || null;
        const sub = [store.category, store.address].filter(Boolean).join("・");
        return (
          <li key={store.id} className="flex items-center gap-3 py-3">
            <Link href={`/stores/${store.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#f1f3f0]">
                {photo ? (
                  <Image src={photo} alt="" fill className="object-cover" sizes="64px" unoptimized={isPartnerImageUrl(photo)} />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[#a3aaa5]">
                    <Store className="h-5 w-5" aria-hidden />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-[#163828]">
                  {store.name}
                </span>
                {store.tagline ? (
                  <span className="mt-0.5 block truncate text-[12.5px] text-[#5f6d64]">
                    {store.tagline}
                  </span>
                ) : null}
                {sub ? (
                  <span className="mt-0.5 block truncate text-[12px] text-[#9aa49d]">{sub}</span>
                ) : null}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => remove(store.id)}
              aria-label={`${store.name}をお気に入りから外す`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#d0567a] transition active:scale-90"
            >
              <Heart className="h-[20px] w-[20px]" fill="currentColor" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- 保存したまちの情報 ---------- */

function SavedEventsPanel() {
  const [bookmarkIds, setBookmarkIds] = useState<string[] | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setBookmarkIds(getBookmarks());
  }, []);

  useEffect(() => {
    if (bookmarkIds === null) return;
    if (bookmarkIds.length === 0) {
      setEvents([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    fetchWithTimeout("/api/events")
      .then((r) => r.json())
      .then((data: Event[]) => {
        if (cancelled) return;
        const map = new Map(data.map((e) => [e.id, e]));
        setEvents(
          bookmarkIds.map((id) => map.get(id)).filter((e): e is Event => e != null),
        );
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarkIds === null]);

  const remove = (eventId: string) => {
    toggleBookmark(eventId);
    setEvents((list) => list.filter((e) => e.id !== eventId));
  };

  if (loading) return <Loading />;
  if (events.length === 0) {
    return (
      <Empty
        icon={CalendarDays}
        title="保存したまちの情報"
        body="イベントのページで保存すると、ここにまとまります"
        href="/"
        action="まちの情報を探す"
      />
    );
  }

  return (
    <ul className="divide-y divide-[#f0f2ef] px-4 min-[900px]:px-0">
      {events.map((event) => (
        <li key={event.id} className="flex items-center gap-3 py-3">
          <Link href={`/events/${event.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#f1f3f0]">
              {event.imageUrl ? (
                <Image src={event.imageUrl} alt="" fill className="object-cover" sizes="64px" unoptimized={isPartnerImageUrl(event.imageUrl)} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[#a3aaa5]">
                  <CalendarDays className="h-5 w-5" aria-hidden />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-[#163828]">
                {event.title}
              </span>
              <span className="mt-0.5 block truncate text-[12px] text-[#9aa49d]">
                {formatEventDateTime(event.date, event.startTime)}
                {event.location ? `・${event.location}` : ""}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => remove(event.id)}
            aria-label={`${event.title}の保存を外す`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#2f7d4e] transition active:scale-90"
          >
            <Bookmark className="h-[19px] w-[19px]" fill="currentColor" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
