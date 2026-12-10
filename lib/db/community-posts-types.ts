import type { PostCategory } from "@/lib/posts/mock-feed";

export type DbCommunityPost = {
  id: string;
  author_id: string | null;
  author_display_name: string;
  category: PostCategory;
  title: string;
  body: string;
  area_label: string;
  media_type: "image" | "video";
  media_url: string;
  poster_url: string | null;
  duration_sec: number | null;
  gallery_images: string[];
  status: "draft" | "public" | "hidden";
  like_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  related_url: string;
  related_title: string;
  related_image_url: string;
  related_site_name: string;
  /** 行った日（開始）。未指定は null */
  visited_from: string | null;
  /** 行った日（終了）。日帰り・未指定は null */
  visited_to: string | null;
  /** 団体として出した投稿の主催者（00147）。空なら個人の投稿 */
  organizer_id?: string | null;
  /** profiles（団体の投稿は主催者）から付与。DB カラムではない */
  author_avatar_url?: string | null;
};

export type CreateCommunityPostInput = {
  authorId: string | null;
  authorDisplayName: string;
  category: PostCategory;
  title: string;
  body: string;
  areaLabel: string;
  mediaUrl: string;
  galleryImages?: string[];
  posterUrl?: string | null;
  durationSec?: number | null;
  mediaType?: "image" | "video";
  /** 公開状態（既定は公開。hidden は非公開＝承認フォロワーのみ） */
  status?: "draft" | "public" | "hidden";
  relatedUrl?: string;
  relatedTitle?: string;
  relatedImageUrl?: string;
  relatedSiteName?: string;
  visitedFrom?: string | null;
  visitedTo?: string | null;
  /** 団体として出すとき、その主催者の id（00147）。権限の確認は呼ぶ側（API）で済ませておく */
  organizerId?: string | null;
};
