"use client";

import { useRef, useState } from "react";
import { Camera, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  POST_PHOTO_MAX_COUNT,
  validatePhotoFiles,
} from "@/lib/posts/post-photos";
import {
  formatVideoDuration,
  POST_VIDEO_MAX_DURATION_SEC,
  validateVideoFile,
} from "@/lib/posts/post-video";
import { PostPhotoCropSheet } from "@/components/posts/PostPhotoCropSheet";

type Props = {
  imagePreviewUrls: string[];
  videoPreviewUrl: string | null;
  videoDurationSec: number | null;
  onPhotosAdd: (files: File[], previewUrls: string[]) => void;
  onPhotoRemove: (index: number) => void;
  onPhotosClear: () => void;
  onVideoReady: (file: File, previewUrl: string, durationSec: number) => void;
  onVideoClear: () => void;
  onMediaConflictClear: () => void;
  /** スマホの「写真を選ぶ」画面：大きな1枚＋下に小さな一覧 */
  variant?: "default" | "hero";
};

export function PostCreateMediaInput({
  imagePreviewUrls,
  videoPreviewUrl,
  videoDurationSec,
  onPhotosAdd,
  onPhotoRemove,
  onPhotosClear,
  onVideoReady,
  onVideoClear,
  onMediaConflictClear,
  variant = "default",
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [cropIndex, setCropIndex] = useState(0);

  const hasVideo = videoPreviewUrl != null;
  const hasPhotos = imagePreviewUrls.length > 0;
  const remainingPhotos = POST_PHOTO_MAX_COUNT - imagePreviewUrls.length;

  function openPicker() {
    fileInputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    setBusy(true);
    setError(null);

    try {
      const videos = files.filter((f) => f.type.startsWith("video/"));
      const images = files.filter((f) => f.type.startsWith("image/"));

      if (videos.length && images.length) {
        setError("写真と動画は同時に追加できません。どちらか一方を選んでください");
        return;
      }

      if (videos.length > 1) {
        setError("動画は1本までです");
        return;
      }

      if (videos.length === 1) {
        if (hasPhotos) {
          onMediaConflictClear();
        }
        const file = videos[0];
        const duration = await validateVideoFile(file);
        onVideoReady(file, URL.createObjectURL(file), duration);
        return;
      }

      if (!images.length) {
        setError(
          `JPEG / PNG / WebP の写真、または${POST_VIDEO_MAX_DURATION_SEC}秒以内の動画を選んでください`,
        );
        return;
      }

      if (hasVideo) {
        onMediaConflictClear();
      }

      const existingCount = hasVideo ? 0 : imagePreviewUrls.length;
      const result = validatePhotoFiles(images, existingCount);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setCropQueue(result.files);
      setCropIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "メディアを追加できませんでした");
    } finally {
      setBusy(false);
    }
  }

  function handleCropConfirm(file: File) {
    onPhotosAdd([file], [URL.createObjectURL(file)]);
    if (cropIndex + 1 >= cropQueue.length) {
      setCropQueue([]);
      setCropIndex(0);
      return;
    }
    setCropIndex((i) => i + 1);
  }

  function handleCropCancel() {
    setCropQueue([]);
    setCropIndex(0);
  }

  function handleClearAll() {
    if (hasVideo) onVideoClear();
    if (hasPhotos) onPhotosClear();
    setError(null);
  }

  const coverUrl = imagePreviewUrls[0] ?? null;
  const extraUrls = imagePreviewUrls.slice(1);
  const canAddMore = !hasVideo && remainingPhotos > 0;

  if (variant === "hero") {
    return (
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={openPicker}
          disabled={busy}
          aria-label="写真または動画を選ぶ"
          className="relative block aspect-square max-h-[46dvh] w-full overflow-hidden rounded-[20px] border border-[#cfe5d6] bg-[linear-gradient(150deg,#f4faf6_0%,#e3f1e8_100%)] shadow-[0_4px_18px_rgba(47,143,87,.12)]"
        >
          {hasVideo && videoPreviewUrl ? (
            <video src={videoPreviewUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
          ) : coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="relative flex h-full w-full flex-col items-center justify-center gap-4 text-[#1f5e3a]">
              {/* やわらかい光 */}
              <span aria-hidden className="pointer-events-none absolute -top-16 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(201,162,75,.22),transparent_70%)]" />
              {/* 点線のふち */}
              <span aria-hidden className="pointer-events-none absolute inset-3 rounded-[15px] border-[1.5px] border-dashed border-[#b9d6c3]" />
              {/* 写真が重なったイメージ */}
              <span className="relative mb-1 h-[88px] w-[104px]" aria-hidden>
                <span className="absolute left-0 top-3 h-[68px] w-[56px] -rotate-[9deg] rounded-[11px] border-[3px] border-white bg-[linear-gradient(160deg,#cfe8d8,#a9d3b9)] shadow-[0_4px_12px_rgba(31,94,58,.18)]" />
                <span className="absolute right-0 top-3 h-[68px] w-[56px] rotate-[9deg] rounded-[11px] border-[3px] border-white bg-[linear-gradient(160deg,#f3e4b8,#e2c374)] shadow-[0_4px_12px_rgba(31,94,58,.18)]" />
                <span className="absolute left-1/2 top-0 flex h-[76px] w-[62px] -translate-x-1/2 items-center justify-center rounded-[12px] border-[3px] border-white bg-[linear-gradient(160deg,#ffffff,#eaf5ee)] shadow-[0_6px_16px_rgba(31,94,58,.22)]">
                  <Camera className="h-7 w-7 text-[#2f8f57]" strokeWidth={1.6} />
                </span>
                <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#2f8f57] text-white shadow-[0_3px_8px_rgba(47,143,87,.4)] ring-2 ring-white">
                  <Plus className="h-4 w-4" strokeWidth={2.8} />
                </span>
              </span>
              <span className="relative text-[17px] font-bold tracking-wide">写真・動画を選ぶ</span>
              <span className="relative inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-[11.5px] font-medium text-[#5f8470] shadow-[0_1px_4px_rgba(31,94,58,.08)]">
                <span>写真 {POST_PHOTO_MAX_COUNT}枚まで</span>
                <span aria-hidden className="h-3 w-px bg-[#c6dccf]" />
                <span>動画 {POST_VIDEO_MAX_DURATION_SEC}秒まで</span>
              </span>
            </span>
          )}
          {hasVideo || hasPhotos ? (
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-semibold text-white">
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
              {hasVideo ? "動画を変える" : "写真を追加"}
            </span>
          ) : null}
          {hasPhotos ? (
            <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">
              {imagePreviewUrls.length}/{POST_PHOTO_MAX_COUNT}
            </span>
          ) : null}
          {hasVideo && videoDurationSec != null ? (
            <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">
              {formatVideoDuration(videoDurationSec)}
            </span>
          ) : null}
        </button>

        {hasPhotos || hasVideo ? (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {hasVideo ? (
              <div className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,.16)]">
                {videoPreviewUrl ? <video src={videoPreviewUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" /> : null}
                <button type="button" onClick={handleClearAll} aria-label="動画を削除" className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              imagePreviewUrls.map((url, i) => (
                <div key={url} className={cn("relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,.16)]", i === 0 && "ring-2 ring-[#2F8F57] ring-offset-1")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  {i === 0 ? <span className="absolute bottom-1 left-1 rounded-full bg-[#173f2c]/85 px-1.5 py-px text-[9.5px] font-bold text-[#f6ebc8]">表紙</span> : null}
                  <button type="button" onClick={() => onPhotoRemove(i)} aria-label={`${i + 1}枚目を削除`} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
            {canAddMore ? (
              <button type="button" onClick={openPicker} disabled={busy} aria-label="写真を追加" className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[14px] border border-[#cfe5d6] bg-[#f4faf6] text-[#2f8f57]">
                <Plus className="h-5 w-5" strokeWidth={2.5} />
              </button>
            ) : null}
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*,video/mp4,video/webm,video/quicktime,video/*"
          multiple
          className="sr-only"
          onChange={handleFileChange}
        />
        {busy ? <p className="text-center text-[12px] text-[#8a9a90]">メディアを確認しています…</p> : null}
        {error ? <p className="posts-create-video__error">{error}</p> : null}
        {cropQueue[cropIndex] ? (
          <PostPhotoCropSheet
            file={cropQueue[cropIndex]}
            index={cropIndex}
            total={cropQueue.length}
            onConfirm={handleCropConfirm}
            onCancel={handleCropCancel}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="posts-create-photo">
      {/* スマホ：写真は小さな四角を横に並べる。先頭の「＋」で選び、選んだものはその右に並ぶ */}
      <div className="posts-create-strip" aria-label="写真・動画">
        {canAddMore || (!hasVideo && !hasPhotos) ? (
          <button
            type="button"
            className="posts-create-strip__add"
            onClick={openPicker}
            disabled={busy}
            aria-label="写真または動画を追加"
          >
            <span className="posts-create-strip__plus" aria-hidden>
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span>{hasPhotos ? "追加" : "写真・動画"}</span>
            <small>
              {imagePreviewUrls.length}/{POST_PHOTO_MAX_COUNT}
            </small>
          </button>
        ) : null}
        {hasVideo && videoPreviewUrl ? (
          <div className="posts-create-strip__item">
            <video src={videoPreviewUrl} muted playsInline preload="metadata" />
            {videoDurationSec != null ? (
              <span className="posts-create-strip__badge">{formatVideoDuration(videoDurationSec)}</span>
            ) : null}
            <button type="button" className="posts-create-strip__remove" aria-label="動画を削除" onClick={handleClearAll}>
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}
        {imagePreviewUrls.map((url, i) => (
          <div key={url} className="posts-create-strip__item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" />
            {i === 0 ? <span className="posts-create-strip__badge">表紙</span> : null}
            <button
              type="button"
              className="posts-create-strip__remove"
              aria-label={`${i + 1}枚目を削除`}
              onClick={() => onPhotoRemove(i)}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
      {!hasVideo && !hasPhotos ? (
        <p className="posts-create-strip__hint">
          写真は{POST_PHOTO_MAX_COUNT}枚まで・動画は{POST_VIDEO_MAX_DURATION_SEC}秒まで
        </p>
      ) : null}
      <div className="posts-create-photo-area">
        <div className="posts-create-photo-area__main-wrap">
          <button
            type="button"
            className="posts-create-photo-area__main"
            onClick={openPicker}
            disabled={busy}
            aria-label="写真または動画を追加"
          >
            {hasVideo && videoPreviewUrl ? (
              <>
                <video
                  src={videoPreviewUrl}
                  className="posts-create-photo-area__cover"
                  muted
                  playsInline
                  preload="metadata"
                />
                {videoDurationSec != null ? (
                  <span className="posts-create-photo-area__duration">
                    {formatVideoDuration(videoDurationSec)}
                  </span>
                ) : null}
              </>
            ) : coverUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={coverUrl}
                alt=""
                className="posts-create-photo-area__cover"
              />
            ) : (
              <>
                <span className="posts-create-photo-area__icon-ring" aria-hidden>
                  <Camera className="h-6 w-6" strokeWidth={1.6} />
                </span>
                <p className="posts-create-photo-area__title">写真・動画を追加</p>
                <p className="posts-create-photo-area__hint">
                  写真は10枚まで・動画は{POST_VIDEO_MAX_DURATION_SEC}秒まで
                </p>
              </>
            )}
            <p className="posts-create-photo-area__count">
              {hasVideo
                ? `動画 1本 · ${POST_VIDEO_MAX_DURATION_SEC}秒`
                : `${imagePreviewUrls.length}/${POST_PHOTO_MAX_COUNT}枚`}
            </p>
          </button>

          {!hasVideo && !hasPhotos ? (
            <button
              type="button"
              className="posts-create-photo-area__add-btn"
              onClick={openPicker}
              disabled={busy}
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
              追加
            </button>
          ) : null}
        </div>

        <div
          className={cn(
            "posts-create-photo-area__thumbs",
            extraUrls.length === 0 &&
              "posts-create-photo-area__thumbs--mobile-hidden",
          )}
        >
          {hasVideo ? (
            <>
              <button
                type="button"
                className="posts-create-photo-area__thumb posts-create-photo-area__thumb--muted"
                aria-label="動画を削除して写真に切り替え"
                onClick={handleClearAll}
                title="動画を削除"
              >
                −
              </button>
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={`empty-v-${i}`} className="posts-create-photo-area__thumb" />
              ))}
            </>
          ) : (
            Array.from({ length: 6 }).map((_, i) => {
              const url = extraUrls[i];
              if (url) {
                return (
                  <div
                    key={url}
                    className="posts-create-photo-area__thumb-filled"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" />
                    <button
                      type="button"
                      className="posts-create-photo-area__thumb-remove"
                      aria-label={`${i + 2}枚目を削除`}
                      onClick={() => onPhotoRemove(i + 1)}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              }
              return (
                <button
                  key={`add-${i}`}
                  type="button"
                  className="posts-create-photo-area__thumb posts-create-photo-area__thumb--add"
                  aria-label="メディアを追加"
                  onClick={openPicker}
                  disabled={busy || !canAddMore}
                >
                  <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                </button>
              );
            })
          )}
        </div>
      </div>

      {hasVideo || hasPhotos ? (
        <div className="posts-create-photo__actions">
          {hasPhotos && remainingPhotos > 0 ? (
            <button
              type="button"
              className="posts-create-video__secondary-btn"
              onClick={openPicker}
              disabled={busy}
            >
              写真を追加
            </button>
          ) : null}
          {hasVideo ? (
            <button
              type="button"
              className="posts-create-video__secondary-btn"
              onClick={openPicker}
              disabled={busy}
            >
              別の動画を選ぶ
            </button>
          ) : null}
          <button
            type="button"
            className="posts-create-video__secondary-btn"
            onClick={handleClearAll}
            disabled={busy}
          >
            すべて削除
          </button>
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*,video/mp4,video/webm,video/quicktime,video/*"
        multiple
        className="sr-only"
        onChange={handleFileChange}
      />

      {busy ? (
        <p className="posts-create-video__hint">メディアを確認しています…</p>
      ) : null}
      {error ? <p className="posts-create-video__error">{error}</p> : null}

      {cropQueue[cropIndex] ? (
        <PostPhotoCropSheet
          file={cropQueue[cropIndex]}
          index={cropIndex}
          total={cropQueue.length}
          onConfirm={handleCropConfirm}
          onCancel={handleCropCancel}
        />
      ) : null}
    </div>
  );
}
