"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  POST_CARD_FALLBACK_IMAGE,
  POST_CATEGORY_COLORS,
  type CommunityPost,
} from "@/lib/posts/mock-feed";
import { formatVideoDuration } from "@/lib/posts/post-video";
import { AuthorAvatar } from "@/components/posts/AuthorAvatar";
import { PostLikeButton } from "@/components/posts/PostLikeButton";
import { isExternalRelatedHref } from "@/lib/posts/related-link";

const PIN_COLORS = ["#e85d5d", "#4a90d9", "#e8b84a", "#5B9E5A", "#c47ab0"];

type Props = {
  post: CommunityPost;
  index?: number;
};

export function PostsFeedCard({ post, index = 0 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [saved, setSaved] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [videoRatio, setVideoRatio] = useState(4 / 3);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [imgSrc, setImgSrc] = useState(post.imageUrl);
  const badgeColor = POST_CATEGORY_COLORS[post.category];
  const pinColor = PIN_COLORS[index % PIN_COLORS.length];
  const tilt = index % 3 === 0 ? "-0.6deg" : index % 3 === 1 ? "0.5deg" : "0deg";
  const isVideo = Boolean(post.videoUrl);
  const gallery = post.galleryImages ?? [];
  const hasGallery = !isVideo && gallery.length > 1;
  const activePhoto = hasGallery ? gallery[photoIndex] ?? gallery[0] : imgSrc;

  async function toggleVideoPlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      // 再生ボタンを押したときは音も出す（押した操作の中なので、iPhone でも鳴る）
      el.muted = false;
      await el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  return (
    <article
      className="posts-card"
      style={{
        ["--posts-pin" as string]: pinColor,
        ["--card-tilt" as string]: tilt,
        transform: `rotate(${tilt})`,
      }}
    >
      <span className="posts-card__pin" aria-hidden />

      <Link
        href={`/posts/${post.id}`}
        className="posts-card__stretch"
        aria-label={`${post.title} の詳細を見る`}
      />

      <div className="posts-card__media">
        {isVideo && post.videoUrl ? (
          <>
            <video
              ref={videoRef}
              src={post.videoUrl}
              className="posts-card__video"
              playsInline
              preload="metadata"
              loop
              muted
              style={{ aspectRatio: String(videoRatio) }}
              onLoadedMetadata={(e) => {
                // 縦長のリール動画は、4:3 に切らず、できるだけ縦長のまま見せる（3:4 まで）
                const { videoWidth: w, videoHeight: h } = e.currentTarget;
                if (w && h) setVideoRatio(Math.min(4 / 3, Math.max(3 / 4, w / h)));
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />
            <button
              type="button"
              className={cn(
                "posts-card__play",
                playing && "posts-card__play--hidden",
              )}
              aria-label={playing ? "動画を一時停止" : "動画を再生"}
              onClick={() => void toggleVideoPlay()}
            >
              <Play className="h-4 w-4 fill-current" aria-hidden />
            </button>
            {post.durationSec != null ? (
              <span className="posts-card__duration">
                {formatVideoDuration(post.durationSec)}
              </span>
            ) : null}
          </>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={activePhoto}
            alt=""
            loading="lazy"
            onError={() => {
              if (activePhoto !== POST_CARD_FALLBACK_IMAGE) {
                setImgSrc(POST_CARD_FALLBACK_IMAGE);
              }
            }}
          />
        )}
        {hasGallery ? (
          <>
            <span className="posts-card__gallery-count">
              {photoIndex + 1}/{gallery.length}
            </span>
            <button
              type="button"
              className="posts-card__gallery-nav posts-card__gallery-nav--prev"
              aria-label="前の写真"
              onClick={() =>
                setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length)
              }
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="posts-card__gallery-nav posts-card__gallery-nav--next"
              aria-label="次の写真"
              onClick={() => setPhotoIndex((i) => (i + 1) % gallery.length)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </>
        ) : null}
        <span
          className="posts-card__badge"
          style={{ backgroundColor: badgeColor }}
        >
          {post.categoryLabel}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setSaved((v) => !v);
          }}
          className="posts-card__bookmark"
          aria-label={saved ? "保存を解除" : "保存"}
        >
          <Bookmark
            className={cn(
              "h-3.5 w-3.5",
              saved ? "fill-[#2a5540] text-[#2a5540]" : "text-[#6a6258]",
            )}
            aria-hidden
          />
        </button>
      </div>

      <div className="posts-card__body">
        <div className="posts-card__author">
          <span className="posts-card__avatar">
            <AuthorAvatar name={post.authorName} src={post.authorAvatarUrl} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#2a2218]">
              <span className="truncate">{post.authorName}</span>
              {post.organizerId ? (
                <span className="shrink-0 rounded-full bg-[#f6e3ab] px-1.5 text-[9px] font-bold leading-[14px] text-[#8a6a1c]">
                  主催者
                </span>
              ) : null}
            </p>
            <p className="text-[10px] text-[#9a9088]">{post.postedAtLabel}</p>
            {post.visitedLabel ? (
              <p className="posts-card__visited">{post.visitedLabel}</p>
            ) : null}
          </div>
        </div>

        <h3 className="posts-card__title">{post.title}</h3>
        {post.body ? (
          <p className="posts-card__excerpt">{post.body}</p>
        ) : null}

        <div className="posts-card__meta">
          <MapPin className="h-3 w-3 shrink-0 text-[#8a6a48]" aria-hidden />
          <span className="truncate">{post.areaLabel || "—"}</span>
          {post.relatedHref && post.relatedLabel ? (
            isExternalRelatedHref(post.relatedHref) ? (
              <a
                href={post.relatedHref}
                target="_blank"
                rel="noopener noreferrer"
                className="posts-card__related"
                onClick={(e) => e.stopPropagation()}
              >
                {post.relatedLabel}
              </a>
            ) : (
              <Link href={post.relatedHref} className="posts-card__related">
                {post.relatedLabel}
              </Link>
            )
          ) : null}
        </div>

        <div className="posts-card__footer">
          <PostLikeButton
            postId={post.id}
            initialLiked={Boolean(post.likedByMe)}
            initialCount={post.likeCount}
            className="posts-card__like"
            stopCardNav
          />
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden />
            {post.commentCount}
          </span>
        </div>
      </div>
    </article>
  );
}
