"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, Heart, MapPin, MessageCircle, Repeat2, Send, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  POST_CARD_FALLBACK_IMAGE,
  type CommunityPost,
} from "@/lib/posts/mock-feed";
import { AuthorAvatar } from "@/components/posts/AuthorAvatar";
import { usePostLike } from "@/components/posts/PostLikeButton";
import { PostCommentsSheet } from "@/components/posts/PostCommentsSheet";
import { ModerationMenu } from "@/components/moderation/ModerationMenu";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { shortAreaLabel } from "@/lib/posts/area-label";
import styles from "./PostsExplore.module.css";

const DOUBLE_TAP_MS = 280;
/** 写真枠の縦横比の範囲（縦長はリール動画の 9:16 まで、横長は 1.91:1。写真は 4:5 より縦長でも切らずに見せる） */
const MIN_RATIO = 9 / 16;
const MAX_RATIO = 1.91;

/** 音を出す／出さない（一度オンにしたら、次の動画でも続ける。自動再生は音なしで始まる決まりのため、最初はオフ） */
let viewerSoundPreference = false;

function clampRatio(w: number, h: number): number | null {
  if (!w || !h) return null;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h));
}

type CommentsTarget = { postId: string; onAdded: () => void };

/** 通報した投稿、ブロックした人 */
export type ViewerModeration = { postId: string } | { authorId: string };

function HiddenSlide() {
  return (
    <article className={styles.slide} aria-label="非表示にした投稿">
      <div className={styles.slideInner}>
        <p className="flex flex-col items-center gap-1 px-4 text-center text-[13px] text-white/60">
          <strong className="text-base text-white/90">この投稿は表示されません</strong>
          <span>通報またはブロックした投稿です。</span>
        </p>
      </div>
    </article>
  );
}

function ViewerSlide({
  post,
  active,
  viewerId,
  onToast,
  onOpenComments,
  onModerated,
}: {
  post: CommunityPost;
  active: boolean;
  viewerId: string | null;
  onToast: (message: string) => void;
  onOpenComments: (target: CommentsTarget) => void;
  onModerated: (m: ViewerModeration) => void;
}) {
  const { liked, count, busy, setLike, toggle } = usePostLike(
    post.id,
    Boolean(post.likedByMe),
    post.likeCount,
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastTapRef = useRef(0);
  const singleTapTimer = useRef<number | null>(null);
  const [burst, setBurst] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(viewerSoundPreference);
  /** 1 枚目（または動画）の縦横比に枠を合わせる。読み込み前は正方形 */
  const [ratio, setRatio] = useState(1);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  // リポスト（他の人の投稿だけ）。まだわからないときは、開いたときに確かめる
  const canRepost = Boolean(post.authorId && post.authorId !== viewerId);
  const [reposted, setReposted] = useState<boolean | null>(post.repostedByMe ?? null);
  const [repostBusy, setRepostBusy] = useState(false);
  useEffect(() => {
    if (!active || !viewerId || !canRepost || reposted !== null) return;
    let cancelled = false;
    fetch(`/api/posts/${post.id}/repost`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { reposted: false }))
      .then((d: { reposted?: boolean }) => {
        if (!cancelled) setReposted(Boolean(d.reposted));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, viewerId, canRepost, reposted, post.id]);

  async function toggleRepost() {
    if (!viewerId) {
      onToast("ログインするとリポストできます");
      return;
    }
    if (repostBusy) return;
    const next = !reposted;
    setRepostBusy(true);
    setReposted(next);
    try {
      const res = await fetch(`/api/posts/${post.id}/repost`, { method: next ? "POST" : "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setReposted(!next);
        onToast(data.error ?? "うまくいきませんでした");
        return;
      }
      onToast(next ? "マイページにリポストしました" : "リポストを取り消しました");
    } catch {
      setReposted(!next);
      onToast("うまくいきませんでした");
    } finally {
      setRepostBusy(false);
    }
  }

  const isVideo = Boolean(post.videoUrl);
  const photos =
    !isVideo && post.galleryImages && post.galleryImages.length > 1
      ? post.galleryImages
      : [post.imageUrl || POST_CARD_FALLBACK_IMAGE];

  // 画面に入った動画だけ再生する
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (active) {
      el.currentTime = 0;
      void el.play().catch(() => setPaused(true));
      setPaused(false);
    } else {
      el.pause();
    }
  }, [active]);

  // 音の切りかえ（ボタンを押したときに反映）
  useEffect(() => {
    const el = videoRef.current;
    if (el) el.muted = !soundOn;
  }, [soundOn, isVideo]);

  useEffect(
    () => () => {
      if (singleTapTimer.current) window.clearTimeout(singleTapTimer.current);
    },
    [],
  );

  function handleMediaTap() {
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      if (singleTapTimer.current) window.clearTimeout(singleTapTimer.current);
      setBurst((n) => n + 1);
      void setLike(true);
      return;
    }
    lastTapRef.current = now;
    if (!isVideo) return;
    singleTapTimer.current = window.setTimeout(() => {
      const el = videoRef.current;
      if (!el) return;
      if (el.paused) {
        void el.play();
        setPaused(false);
      } else {
        el.pause();
        setPaused(true);
      }
    }, DOUBLE_TAP_MS);
  }

  async function share() {
    const url = `${window.location.origin}/posts/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      onToast("リンクをコピーしました");
    } catch {
      // 共有シートを閉じただけのときは何もしない
    }
  }

  const authorHref = post.organizerId
    ? `/organizers/${post.organizerId}`
    : post.authorId
      ? `/users/${post.authorId}/album`
      : null;
  const author = (
    <>
      <span className={styles.viewerAvatar}>
        <AuthorAvatar name={post.authorName} src={post.authorAvatarUrl} />
      </span>
      <span className={styles.viewerAuthorName}>{post.authorName}</span>
      {post.isPromo ? (
        <span className={styles.viewerPr} title="運営が紹介しているお店の投稿です">
          PR
        </span>
      ) : null}
    </>
  );

  return (
    <article className={styles.slide} aria-label={post.title}>
      <div className={styles.slideInner}>
        <div className={styles.slideHead}>
          {authorHref ? (
            <Link href={authorHref} className={styles.viewerAuthor}>
              {author}
            </Link>
          ) : (
            <span className={styles.viewerAuthor}>{author}</span>
          )}
          <span className="inline-flex min-w-0 max-w-[65%] shrink items-center justify-end gap-1">
            {post.areaLabel ? (
              <span className={styles.slidePlace}>
                <MapPin className="h-3 w-3" aria-hidden />
                {shortAreaLabel(post.areaLabel)}
              </span>
            ) : null}
            <ModerationMenu
              targetType="post"
              targetId={post.id}
              authorId={post.authorId}
              authorName={post.authorName}
              viewerId={viewerId}
              iconClassName="h-5 w-5"
              ownerActions={{
                editHref: `/posts/${post.id}/edit`,
                onDeleted: () => onModerated({ postId: post.id }),
              }}
              onReported={() => onModerated({ postId: post.id })}
              onBlockChange={(blocked) => {
                if (blocked && post.authorId) onModerated({ authorId: post.authorId });
              }}
            />
          </span>
        </div>

        <div
          className={styles.slideMedia}
          style={{
            aspectRatio: String(ratio),
            maxWidth: `calc(64vh * ${ratio})`,
            // 本文を広げても、写真が細い帯にならないよう最低の高さを残す
            minHeight: `min(40vh, calc(min(100vw, 560px) / ${ratio}))`,
            marginInline: "auto",
          }}
          onClick={handleMediaTap}
        >
          {isVideo && post.videoUrl ? (
            <video
              ref={videoRef}
              src={post.videoUrl}
              poster={
                post.imageUrl && post.imageUrl !== post.videoUrl ? post.imageUrl : undefined
              }
              playsInline
              muted={!soundOn}
              loop
              preload={active ? "auto" : "metadata"}
              onLoadedMetadata={(e) => {
                const r = clampRatio(e.currentTarget.videoWidth, e.currentTarget.videoHeight);
                if (r) setRatio(r);
              }}
            />
          ) : (
            <div
              className={styles.slideGallery}
              onScroll={(e) => {
                const el = e.currentTarget;
                setPhotoIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
              }}
            >
              {photos.map((src, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={`${src}-${i}`}
                  src={src}
                  alt={i === 0 ? post.title : ""}
                  loading="lazy"
                  draggable={false}
                  onLoad={(e) => {
                    if (i !== 0) return;
                    const r = clampRatio(
                      e.currentTarget.naturalWidth,
                      e.currentTarget.naturalHeight,
                    );
                    if (r) setRatio(r);
                  }}
                  onError={(e) => {
                    if (e.currentTarget.src !== POST_CARD_FALLBACK_IMAGE) {
                      e.currentTarget.src = POST_CARD_FALLBACK_IMAGE;
                    }
                  }}
                />
              ))}
            </div>
          )}
          {isVideo && paused ? (
            <span className={styles.slidePaused} aria-hidden>
              ▶
            </span>
          ) : null}
          {isVideo ? (
            <button
              type="button"
              aria-label={soundOn ? "音を消す" : "音を出す"}
              aria-pressed={soundOn}
              onClick={(e) => {
                e.stopPropagation();
                const next = !soundOn;
                // 音の切りかえは、タップした瞬間に動画へ反映する（iPhone は押した操作の中でないと音を出せない）
                const el = videoRef.current;
                if (el) el.muted = !next;
                viewerSoundPreference = next;
                setSoundOn(next);
              }}
              className="absolute bottom-2.5 right-2.5 z-[3] flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm active:bg-black/70"
            >
              {soundOn ? <Volume2 className="h-[18px] w-[18px]" aria-hidden /> : <VolumeX className="h-[18px] w-[18px]" aria-hidden />}
            </button>
          ) : null}
          {burst > 0 ? (
            <Heart
              key={burst}
              className={styles.heartBurst}
              fill="currentColor"
              aria-hidden
            />
          ) : null}
          {photos.length > 1 ? (
            <span className={styles.photoCount}>
              {photoIndex + 1}/{photos.length}
            </span>
          ) : null}
        </div>

        <div className={styles.slideBar}>
          <div className={styles.slideActions}>
            <button
              type="button"
              className={styles.action}
              onClick={() => void toggle()}
              disabled={busy}
              aria-label="いいね"
              aria-pressed={liked}
            >
              <Heart
                className={cn(styles.actionIcon, liked && styles.actionIconLiked)}
                fill={liked ? "currentColor" : "none"}
                aria-hidden
              />
              <span>{count}</span>
            </button>
            <button
              type="button"
              className={styles.action}
              aria-label="コメントを見る"
              onClick={() =>
                onOpenComments({
                  postId: post.id,
                  onAdded: () => setCommentCount((n) => n + 1),
                })
              }
            >
              <MessageCircle className={styles.actionIcon} aria-hidden />
              <span>{commentCount}</span>
            </button>
            {canRepost ? (
              <button
                type="button"
                className={styles.action}
                onClick={() => void toggleRepost()}
                disabled={repostBusy}
                aria-label={reposted ? "リポストを取り消す" : "リポスト"}
                aria-pressed={Boolean(reposted)}
              >
                <Repeat2
                  className={styles.actionIcon}
                  style={reposted ? { color: "#5fd08f" } : undefined}
                  strokeWidth={reposted ? 2.6 : 2}
                  aria-hidden
                />
              </button>
            ) : null}
            <button
              type="button"
              className={styles.action}
              onClick={() => void share()}
              aria-label="共有"
            >
              <Send className={styles.actionIcon} aria-hidden />
            </button>
          </div>
          {photos.length > 1 ? (
            <div className={styles.dots} aria-hidden>
              {photos.map((_, i) => (
                <span key={i} className={cn(styles.dot, i === photoIndex && styles.dotActive)} />
              ))}
            </div>
          ) : null}
        </div>

        <div className={styles.slideInfo}>
          <h2 className={styles.slideTitle}>{post.title}</h2>
          {post.body ? (
            <button
              type="button"
              className={cn(styles.slideBody, expanded && styles.slideBodyExpanded)}
              onClick={() => setExpanded((v) => !v)}
            >
              {post.body}
            </button>
          ) : null}
          <p className={styles.slideDate}>
            {post.categoryLabel} · {post.postedAtLabel}
          </p>
        </div>
      </div>
    </article>
  );
}

type Props = {
  posts: CommunityPost[];
  startIndex: number;
  onClose: () => void;
  /** 通報・ブロックしたとき（一覧からも外す用） */
  onModerated?: (m: ViewerModeration) => void;
  /** 上の見出し（マイページから開いたときは「投稿」） */
  title?: string;
};

/** 投稿を全画面で、上下スワイプで次々に見るビューア */
export function PostsViewer({ posts, startIndex, onClose, onModerated, title = "みんなの投稿" }: Props) {
  const { user } = useSupabaseUser();
  const viewerId = user?.id ?? null;
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(() => new Set());
  const [hiddenAuthorIds, setHiddenAuthorIds] = useState<Set<string>>(() => new Set());
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(startIndex);
  const [toast, setToast] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentsTarget | null>(null);
  const commentsOpenRef = useRef(false);
  useEffect(() => {
    commentsOpenRef.current = comments !== null;
  }, [comments]);

  // 端末の「戻る」で閉じられるよう履歴を 1 つ積む
  useEffect(() => {
    if (!window.history.state?.postsViewer) {
      window.history.pushState({ ...window.history.state, postsViewer: true }, "");
    }
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [onClose]);

  const close = useCallback(() => {
    window.history.back();
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // コメント欄が開いていれば、まずそれだけ閉じる
      if (commentsOpenRef.current) setComments(null);
      else close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [close]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = startIndex * el.clientHeight;
  }, [startIndex]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 1800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // ヘッダーや下部ナビより前面に出すため body 直下に描画する
  return createPortal(
    <div className={styles.viewer} role="dialog" aria-modal="true" aria-label="投稿を見る">
      <header className={styles.viewerHeader}>
        <button
          type="button"
          className={styles.viewerBack}
          onClick={close}
          aria-label="一覧に戻る"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <span className={styles.viewerTitle}>{title}</span>
      </header>
      <div
        ref={scrollerRef}
        className={styles.viewerScroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
          if (i !== activeIndex) setActiveIndex(i);
        }}
      >
        {posts.map((post, i) =>
          hiddenPostIds.has(post.id) ||
          (post.authorId && hiddenAuthorIds.has(post.authorId)) ? (
            <HiddenSlide key={post.id} />
          ) : (
            <ViewerSlide
              key={post.id}
              post={post}
              active={i === activeIndex}
              viewerId={viewerId}
              onToast={setToast}
              onOpenComments={setComments}
              onModerated={(m) => {
                // スライドの位置がずれないよう、ここでは消さずに差し替える
                if ("postId" in m) setHiddenPostIds((prev) => new Set(prev).add(m.postId));
                else setHiddenAuthorIds((prev) => new Set(prev).add(m.authorId));
                onModerated?.(m);
              }}
            />
          ),
        )}
      </div>
      {comments ? (
        <PostCommentsSheet
          key={comments.postId}
          postId={comments.postId}
          viewerId={viewerId}
          onAdded={comments.onAdded}
          onClose={() => setComments(null)}
        />
      ) : null}
      {toast ? (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      ) : null}
    </div>,
    document.body,
  );
}
