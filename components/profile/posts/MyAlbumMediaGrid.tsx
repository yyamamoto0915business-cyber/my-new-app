"use client";

import Image from "next/image";
import Link from "next/link";
import { ImageIcon, Play, Plus } from "lucide-react";
import type { MyPostItem } from "@/app/api/me/posts/route";
import { formatMyPostDotDate } from "@/lib/posts/visited-range";
import type { PostMutation } from "./PostCardMenu";
import { PostCardMenu } from "./PostCardMenu";
import { ProfileBannerAvatar } from "@/components/profile/profile-banner-avatar";

export function MyAlbumMediaGrid({
  posts,
  onMutated,
  showMenu = true,
  addedBy,
  addHref,
  onOpen,
  tall = false,
}: {
  posts: MyPostItem[];
  onMutated?: (id: string, change: PostMutation) => void;
  showMenu?: boolean;
  addedBy?: Record<string, { displayName: string; avatarUrl: string | null }>;
  /** 指定すると、グリッドの先頭に「写真を追加」のタイルを出す */
  addHref?: string;
  /** 指定すると、写真を押したとき別の画面に移らず、縦スワイプで続けて見る画面を開く（インスタと同じ） */
  onOpen?: (postId: string) => void;
  /** リール用：縦長のタイル（インスタのリールの並びと同じ） */
  tall?: boolean;
}) {
  return (
    <div className="mg-album-grid">
      {addHref ? (
        <div className="mg-album-tile mg-album-tile--add">
          <Link href={addHref} className="mg-album-tile__hit">
            <div className="mg-album-tile__photo mg-album-tile__add">
              <span className="mg-album-tile__add-badge" aria-hidden>
                <Plus className="h-5 w-5" strokeWidth={2.5} />
              </span>
              <span className="mg-album-tile__add-label">写真を追加</span>
            </div>
          </Link>
        </div>
      ) : null}
      {posts.map((post) => {
        const isDraft = post.status === "draft";
        const href = `/posts/${post.id}`;
        const photo = (
          // リールは縦長（インスタと同じ 9:16）
          <div className="mg-album-tile__photo" style={tall ? { aspectRatio: "9 / 16" } : undefined}>
            {post.imageUrl ? (
              <Image
                src={post.imageUrl}
                alt=""
                fill
                className="object-cover"
                sizes="(max-width: 720px) 33vw, 220px"
              />
            ) : (
              <span className="mg-album-tile__empty">
                <ImageIcon className="h-5 w-5" aria-hidden />
              </span>
            )}
            {post.mediaType === "video" ? (
              <span className="mg-album-tile__play">
                <Play className="h-3 w-3" aria-hidden />
              </span>
            ) : null}
            {isDraft ? <span className="mg-album-tile__flag">下書き</span> : null}
            {post.status === "hidden" ? (
              <span className="mg-album-tile__flag mg-album-tile__flag--hidden">
                非公開
              </span>
            ) : null}
            {addedBy?.[post.id] ? (
              <span className="mg-album-tile__who" title={addedBy[post.id].displayName}>
                <ProfileBannerAvatar
                  avatarUrl={addedBy[post.id].avatarUrl}
                  displayName={addedBy[post.id].displayName}
                />
              </span>
            ) : null}
          </div>
        );

        return (
          <article key={post.id} className="mg-album-tile" data-status={post.status}>
            {isDraft ? (
              photo
            ) : onOpen && post.viewer ? (
              <button
                type="button"
                className="mg-album-tile__hit w-full text-left"
                aria-label={post.title}
                onClick={() => onOpen(post.id)}
              >
                {photo}
              </button>
            ) : (
              <Link href={href} className="mg-album-tile__hit" aria-label={post.title}>
                {photo}
              </Link>
            )}
            <div className="mg-album-tile__meta">
              <p className="mg-album-tile__date">{formatMyPostDotDate(post)}</p>
              <p className="mg-album-tile__title">{post.title}</p>
            </div>
            {showMenu ? (
              <div className="mg-album-tile__menu">
                <PostCardMenu post={post} onMutated={onMutated} popDirection="down" />
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
