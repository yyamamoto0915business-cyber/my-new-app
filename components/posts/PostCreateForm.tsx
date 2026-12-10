"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Link2,
  Luggage,
  MapPin,
  Pencil,
  Plus,
  Hash,
  Send,
  Sun,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PostCreateMediaInput } from "@/components/posts/PostCreateMediaInput";
import {
  POST_CREATE_ATMOSPHERE_CHIPS,
  POST_CREATE_BODY_MAX,
  POST_CREATE_TAG_LENGTH_MAX,
  POST_CREATE_TAG_MAX,
  POST_CREATE_TITLE_MAX,
  getPostCreateMediaKind,
  togglePostCreateTag,
  type PostCreateDraft,
} from "@/lib/posts/post-create-draft";
import {
  POST_CATEGORY_COLORS,
  POST_CATEGORY_TABS,
  type PostCategory,
} from "@/lib/posts/mock-feed";
import { classifyRelatedHref } from "@/lib/posts/related-link";
import {
  todayYmdTokyo,
  visitedToMaxYmd,
} from "@/lib/posts/visited-range";

const CREATE_CATEGORIES = POST_CATEGORY_TABS.filter((t) => t.key !== "all");

function visibilityHint(visibility: PostCreateDraft["visibility"], albumTitle?: string) {
  if (visibility === "public") {
    return albumTitle
      ? `みんなの投稿とマイページに載ります。あわせて「${albumTitle}」にも入ります。`
      : "みんなの投稿とマイページに載ります。";
  }
  return albumTitle
    ? `マイページに載ります。フォローを承認した人と、「${albumTitle}」のメンバーにだけ見えます。`
    : "マイページに載ります。フォローを承認した人にだけ見えます。";
}

const CATEGORY_ICONS: Record<
  PostCategory,
  ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  spot: MapPin,
  kitchen: UtensilsCrossed,
  scenery: Sun,
  event: CalendarDays,
  trip: Luggage,
};

type Props = {
  draft: PostCreateDraft;
  onChange: (patch: Partial<PostCreateDraft>) => void;
  onPhotosAdd: (files: File[], previewUrls: string[]) => void;
  onPhotoRemove: (index: number) => void;
  onPhotosClear: () => void;
  onVideoReady: (file: File, previewUrl: string, durationSec: number) => void;
  onVideoClear: () => void;
  onMediaConflictClear: () => void;
  onPreview: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
  done: boolean;
  canSubmit: boolean;
  submitError?: string | null;
  /** 送信ボタンの文言（編集モードでは「変更を保存」など） */
  submitLabel?: string;
  /** 送信処理中の文言 */
  submittingLabel?: string;
  /** 完了パネルの見出し・説明（編集モードで差し替える） */
  doneTitle?: string;
  doneDescription?: string;
  /** 共有アルバムから開いたとき、先に選んだアルバム */
  albums?: { id: string; title: string }[];
  albumId?: string | null;
  /** 団体（主催者）として投稿するとき。投稿者の表示と、公開範囲（いつも公開）が変わる */
  organizer?: { id: string; name: string; avatarUrl: string | null };
};

export function PostCreateForm({
  draft,
  onChange,
  onPhotosAdd,
  onPhotoRemove,
  onPhotosClear,
  onVideoReady,
  onVideoClear,
  onMediaConflictClear,
  onPreview,
  onSubmit,
  submitting,
  done,
  canSubmit,
  submitError,
  submitLabel = "投稿する",
  submittingLabel = "アップロード中…",
  doneTitle = "投稿を受け付けました",
  doneDescription = "みんなの投稿へ戻ります…",
  albums = [],
  albumId = null,
  organizer,
}: Props) {
  const [tagDraft, setTagDraft] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaKind = getPostCreateMediaKind(draft);
  const hasMedia = mediaKind != null;
  const tagsFull = draft.tags.length >= POST_CREATE_TAG_MAX;
  const albumTitle = albums.find((album) => album.id === albumId)?.title;

  const detailsFilledCount =
    (draft.spotName.trim() ? 1 : 0) +
    (draft.area.trim() ? 1 : 0) +
    (draft.relatedUrl.trim() ? 1 : 0) +
    (draft.tags.length > 0 ? 1 : 0) +
    (draft.visitedFrom.trim() ? 1 : 0);

  useEffect(() => {
    if (detailsFilledCount > 0) setDetailsOpen(true);
  }, [detailsFilledCount]);

  const autoGrow = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  // 下書き再開・編集で本文が後から入っても高さを合わせる
  useEffect(() => {
    autoGrow(bodyRef.current);
  }, [draft.body, autoGrow]);

  if (done) {
    return (
      <div className="posts-create__panel px-4 py-8 text-center">
        <p className="text-[14px] font-semibold text-[#1a3e28]">
          {doneTitle}
        </p>
        <p className="mt-1 text-[12px] text-[#3d5c48]">{doneDescription}</p>
      </div>
    );
  }

  function addTagFromInput() {
    const next = togglePostCreateTag(draft.tags, tagDraft);
    if (next !== draft.tags) {
      onChange({ tags: next });
      setTagDraft("");
    }
  }

  return (
    <form onSubmit={onSubmit} className="posts-create-form">
      {/* スマホ：写真を選ぶ → 書く の2段階（インスタと同じ流れ） */}
      <MobileComposer
        draft={draft}
        onChange={onChange}
        onPhotosAdd={onPhotosAdd}
        onPhotoRemove={onPhotoRemove}
        onPhotosClear={onPhotosClear}
        onVideoReady={onVideoReady}
        onVideoClear={onVideoClear}
        onMediaConflictClear={onMediaConflictClear}
        onPreview={onPreview}
        submitting={submitting}
        canSubmit={canSubmit}
        submitError={submitError}
        submitLabel={submitLabel}
        submittingLabel={submittingLabel}
        albumTitle={albumTitle}
        tagDraft={tagDraft}
        setTagDraft={setTagDraft}
        addTagFromInput={addTagFromInput}
        tagsFull={tagsFull}
        organizer={organizer}
      />
      <div className="posts-create__panel space-y-2.5 max-[899px]:hidden">
        {organizer ? <OrganizerBand organizer={organizer} className="rounded-[12px]" /> : null}
        <PostCreateMediaInput
          imagePreviewUrls={draft.imagePreviewUrls}
          videoPreviewUrl={draft.videoPreviewUrl}
          videoDurationSec={draft.videoDurationSec}
          onPhotosAdd={onPhotosAdd}
          onPhotoRemove={onPhotoRemove}
          onPhotosClear={onPhotosClear}
          onVideoReady={onVideoReady}
          onVideoClear={onVideoClear}
          onMediaConflictClear={onMediaConflictClear}
        />

        <label className="posts-create-row">
          <span className="posts-create-row__label">
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            タイトル
            <span className="posts-create-form__toolbar-badge posts-create-form__toolbar-badge--inline">
              必須
            </span>
          </span>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => onChange({ title: e.target.value })}
            maxLength={POST_CREATE_TITLE_MAX}
            placeholder="例）週末に楽しめる公園のピクニック"
            className="posts-create-row__input"
            required
          />
          <span className="posts-create-row__count">
            {draft.title.length}/{POST_CREATE_TITLE_MAX}
          </span>
        </label>

        <label className="posts-create-row posts-create-row--top">
          <span className="posts-create-row__label">
            <FileText className="h-3.5 w-3.5" aria-hidden />
            本文
          </span>
          <textarea
            ref={(el) => {
              bodyRef.current = el;
              autoGrow(el);
            }}
            value={draft.body}
            onChange={(e) => {
              onChange({ body: e.target.value });
              autoGrow(e.currentTarget);
            }}
            rows={1}
            maxLength={POST_CREATE_BODY_MAX}
            placeholder="あなたのおすすめや体験を教えてください…"
            className="posts-create-row__input posts-create-row__input--area"
          />
          <span className="posts-create-row__count">
            {draft.body.length}/{POST_CREATE_BODY_MAX}
          </span>
        </label>

        <fieldset className="posts-create-block posts-create-block--cat">
          <legend className="posts-create-block__label">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden />
            カテゴリー
          </legend>
          <div className="posts-create-cat__pills flex flex-wrap gap-1.5">
            {CREATE_CATEGORIES.map((tab) => {
              const active = draft.category === tab.key;
              const Icon = CATEGORY_ICONS[tab.key as PostCategory];
              const color = POST_CATEGORY_COLORS[tab.key as PostCategory];
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onChange({ category: tab.key as PostCategory })}
                  className={cn(
                    "posts-create-category-pill",
                    active && "posts-create-category-pill--active",
                  )}
                  style={
                    active
                      ? { backgroundColor: color, borderColor: color }
                      : { color }
                  }
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                  <span className={active ? "" : "text-[#4a3e32]"}>
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="posts-create-details">
          <button
            type="button"
            className="posts-create-details__toggle"
            aria-expanded={detailsOpen}
            aria-controls="posts-create-details-body"
            onClick={() => setDetailsOpen((v) => !v)}
          >
            <span className="posts-create-details__title">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span className="posts-create-details__label--full">詳細を追加</span>
              <span className="posts-create-details__label--short">場所・日付・タグ</span>
              <span className="posts-create-row__optional">任意</span>
            </span>
            {detailsFilledCount > 0 && !detailsOpen ? (
              <span className="posts-create-details__badge">
                {detailsFilledCount}項目入力済み
              </span>
            ) : null}
            <ChevronDown
              className={cn(
                "posts-create-details__chevron h-4 w-4",
                detailsOpen && "is-open",
              )}
              aria-hidden
            />
          </button>

          {detailsOpen ? (
            <div
              id="posts-create-details-body"
              className="posts-create-details__body"
            >
              <div className="posts-create-geo">
          <div className="posts-create-geo__head">
            <span className="posts-create-block__label posts-create-block__label--tight">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              位置情報を追加
              <span className="posts-create-row__optional">任意</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.locationEnabled}
              className={cn(
                "posts-create-location-toggle__switch",
                draft.locationEnabled && "is-on",
              )}
              onClick={() =>
                onChange({ locationEnabled: !draft.locationEnabled })
              }
            >
              <span className="posts-create-location-toggle__knob" aria-hidden />
            </button>
          </div>
          <div className="posts-create-duo">
            <label className="posts-create-row posts-create-row--half">
              <span className="posts-create-row__label">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                場所・スポット名
              </span>
              <input
                type="text"
                value={draft.spotName}
                onChange={(e) => onChange({ spotName: e.target.value })}
                placeholder="例）立川公園"
                className="posts-create-row__input"
                disabled={!draft.locationEnabled}
              />
            </label>

            <label className="posts-create-row posts-create-row--half">
              <span className="posts-create-row__label">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                住所またはエリア
              </span>
              <input
                type="text"
                value={draft.area}
                onChange={(e) => onChange({ area: e.target.value })}
                placeholder="例）東京都立川市緑町〜"
                className="posts-create-row__input"
                disabled={!draft.locationEnabled}
              />
            </label>
          </div>
        </div>

        <fieldset className="posts-create-block">
          <legend className="posts-create-block__label">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden />
            行った日
            <span className="posts-create-row__optional">任意</span>
          </legend>
          <p className="posts-create-block__hint">
            過去の旅行も残せます。日帰りなら開始だけ入れてください。
          </p>
          <div className="posts-create-duo posts-create-duo--dates">
            <label className="posts-create-row posts-create-row--half">
              <span className="posts-create-row__label">開始</span>
              <input
                type="date"
                value={draft.visitedFrom}
                max={todayYmdTokyo()}
                onChange={(e) => {
                  const visitedFrom = e.target.value;
                  const next: Partial<PostCreateDraft> = { visitedFrom };
                  if (!visitedFrom) {
                    next.visitedTo = "";
                  } else if (
                    draft.visitedTo &&
                    draft.visitedTo < visitedFrom
                  ) {
                    next.visitedTo = "";
                  }
                  onChange(next);
                }}
                className="posts-create-row__input"
              />
            </label>
            <label className="posts-create-row posts-create-row--half">
              <span className="posts-create-row__label">終了</span>
              <input
                type="date"
                value={draft.visitedTo}
                min={draft.visitedFrom || undefined}
                max={
                  draft.visitedFrom
                    ? visitedToMaxYmd(draft.visitedFrom)
                    : todayYmdTokyo()
                }
                onChange={(e) => onChange({ visitedTo: e.target.value })}
                className="posts-create-row__input"
                disabled={!draft.visitedFrom}
              />
            </label>
          </div>
          {draft.visitedFrom || draft.visitedTo ? (
            <button
              type="button"
              className="posts-create-visit__clear"
              onClick={() => onChange({ visitedFrom: "", visitedTo: "" })}
            >
              日付をクリア
            </button>
          ) : null}
        </fieldset>

        <label className="posts-create-row">
          <span className="posts-create-row__label">
            <Link2 className="h-3.5 w-3.5" aria-hidden />
            関連リンク
            <span className="posts-create-row__optional">任意</span>
          </span>
          <input
            type="url"
            value={draft.relatedUrl}
            onChange={(e) => onChange({ relatedUrl: e.target.value })}
            placeholder="例）Googleマップやお店のURL"
            className="posts-create-row__input"
          />
          <ChevronRight className="posts-create-row__chevron h-4 w-4" aria-hidden />
        </label>
        <RelatedLinkComposerPreview url={draft.relatedUrl} />

        <fieldset className="posts-create-block">
          <legend className="posts-create-block__label">
            <Sun className="h-3.5 w-3.5" aria-hidden />
            タグ・雰囲気
            <span className="posts-create-row__optional">任意</span>
          </legend>
          <p className="posts-create-block__hint">
            選ぶか自由に足すと、見つけてもらいやすくなります
          </p>
          <div className="posts-create-tagfield">
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTagFromInput();
                }
              }}
              maxLength={POST_CREATE_TAG_LENGTH_MAX}
              placeholder="例）桜、ピクニック、子連れOK"
              className="posts-create-row__input"
              disabled={tagsFull}
            />
            <button
              type="button"
              className="posts-create-row__add"
              onClick={addTagFromInput}
              disabled={!tagDraft.trim() || tagsFull}
              aria-label="タグを追加"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="posts-create-atmosphere">
            {[...POST_CREATE_ATMOSPHERE_CHIPS, ...draft.tags]
              .filter((c, i, arr) => arr.indexOf(c) === i)
              .map((chip) => {
                const active = draft.tags.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    className={cn(
                      "posts-create-atmosphere__chip",
                      active && "is-active",
                    )}
                    onClick={() =>
                      onChange({ tags: togglePostCreateTag(draft.tags, chip) })
                    }
                  >
                    #{chip}
                  </button>
                );
              })}
          </div>
              </fieldset>
            </div>
          ) : null}
        </div>

        {albumTitle ? (
          <p className="posts-create-album">
            <span className="posts-create-visibility__label">共有アルバム</span>
            <span className="posts-create-album__name">「{albumTitle}」に残します</span>
          </p>
        ) : null}

        {/* 団体の投稿はいつも公開（フォロワーだけ、はない） */}
        {organizer ? null : (
        <div className="posts-create-visibility" role="radiogroup" aria-label="公開範囲">
          <p className="posts-create-visibility__label">公開範囲</p>
          <div className="posts-create-visibility__row">
            <button
              type="button"
              role="radio"
              aria-checked={draft.visibility === "public"}
              className={cn(
                "posts-create-visibility__chip",
                draft.visibility === "public" && "is-active",
              )}
              onClick={() => onChange({ visibility: "public" })}
            >
              みんなに公開
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={draft.visibility === "hidden"}
              className={cn(
                "posts-create-visibility__chip",
                draft.visibility === "hidden" && "is-active",
              )}
              onClick={() => onChange({ visibility: "hidden" })}
            >
              フォロワーだけ
            </button>
          </div>
          <p className="posts-create-visibility__hint">
            {visibilityHint(draft.visibility, albumTitle)}
          </p>
        </div>
        )}

        <div className="posts-create-actions">
          {/* スマホ：非公開を選んだときだけ、どこに載るかを一言 */}
          {draft.visibility === "hidden" ? (
            <p className="posts-create-actions__vis-hint">{visibilityHint(draft.visibility, albumTitle)}</p>
          ) : null}
          {/* スマホ：公開／非公開は「投稿する」の横で選ぶ（押す前に必ず目に入るように） */}
          <div className="posts-create-actions__vis" role="radiogroup" aria-label="公開範囲">
            {(
              [
                ["public", "みんなに公開"],
                ["hidden", "フォロワーだけ"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={draft.visibility === value}
                className={draft.visibility === value ? "is-on" : undefined}
                onClick={() => onChange({ visibility: value })}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onPreview}
            aria-label="プレビュー"
            className={cn("posts-create-actions__preview", !hasMedia && "posts-create-actions__preview--nomedia")}
            title={
              hasMedia
                ? "投稿プレビューを見る"
                : "写真か動画を追加するとプレビューできます"
            }
          >
            <Eye className="h-4 w-4" aria-hidden />
            <span className="posts-create-actions__preview-label">プレビュー</span>
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className={cn(
              "posts-create-actions__submit",
              !canSubmit && "posts-create-actions__submit--disabled",
            )}
          >
            <Send className="h-4 w-4" aria-hidden />
            {submitting ? submittingLabel : submitLabel}
          </button>
        </div>

        {submitError ? (
          <p className="posts-create-video__error text-center">{submitError}</p>
        ) : null}
      </div>
    </form>
  );
}

/** 下から出るシート（form の外に出すので、Enter で投稿が送られない） */
function DetailSheet({
  open,
  title,
  onClose,
  children,
  compact = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** 入力のない選ぶだけの画面は、下から出る小さなシートにする */
  compact?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  if (compact) {
    return createPortal(
      <div className="fixed inset-0 z-[300] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="absolute inset-0 bg-black/40" onClick={onClose} aria-label="閉じる" />
        <div className="relative mx-auto flex max-h-[80dvh] w-full max-w-[600px] flex-col rounded-t-[20px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,.18)]">
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#DEDAD2]" aria-hidden />
          <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-2">
            <div className="text-[16px] font-bold text-[#18181a]">{title}</div>
            <button type="button" onClick={onClose} className="px-2 py-1 text-[14px] font-semibold text-[#8c8a84]">
              閉じる
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(20px,env(safe-area-inset-bottom,0px))]">
            {children}
          </div>
        </div>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div className="fixed inset-0 z-[300] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mx-auto flex h-full w-full max-w-[600px] flex-col">
        <div className="grid shrink-0 grid-cols-[72px_1fr_72px] items-center border-b border-[#ECEAE4] px-3 pb-2 pt-[max(10px,env(safe-area-inset-top,0px))]">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,.12)] active:bg-[#F5F4EF]"
            aria-label="戻る"
          >
            <ChevronLeft className="h-5 w-5 text-[#18181a]" aria-hidden />
          </button>
          <div className="truncate text-center text-[16px] font-bold text-[#18181a]">{title}</div>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className="px-2 py-2 text-[15px] font-bold text-[#2F8F57]">
              完了
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(24px,env(safe-area-inset-bottom,0px))] pt-4">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

const SHEET_INPUT =
  "w-full rounded-[12px] border border-[#DEDAD2] bg-[#F5F4EF] px-[14px] py-[12px] text-[16px] text-[#18181a] outline-none placeholder:text-[#b5b2ac] disabled:opacity-50 focus:border-[#2F8F57] focus:bg-white";

function formatYmdJa(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : ymd;
}

type DetailKey = "category" | "place" | "date" | "tag" | "link" | "vis";

function MobileDetailRows({
  draft,
  onChange,
  tagDraft,
  setTagDraft,
  addTagFromInput,
  tagsFull,
  albumTitle,
  hideVisibility = false,
}: {
  draft: PostCreateDraft;
  onChange: (patch: Partial<PostCreateDraft>) => void;
  tagDraft: string;
  setTagDraft: (v: string) => void;
  addTagFromInput: () => void;
  tagsFull: boolean;
  albumTitle?: string;
  /** 団体の投稿はいつも公開なので、公開範囲の行を出さない */
  hideVisibility?: boolean;
}) {
  const [sheet, setSheet] = useState<null | DetailKey>(null);
  const close = () => setSheet(null);

  const placeValue = [draft.spotName.trim(), draft.area.trim()].filter(Boolean).join("・");
  const dateValue = draft.visitedFrom
    ? draft.visitedTo
      ? `${formatYmdJa(draft.visitedFrom)}〜${formatYmdJa(draft.visitedTo)}`
      : formatYmdJa(draft.visitedFrom)
    : "";
  const tagValue = draft.tags.map((t) => `#${t}`).join(" ");
  const linkValue = draft.relatedUrl.trim().replace(/^https?:\/\//i, "");

  const categoryLabel = CREATE_CATEGORIES.find((c) => c.key === draft.category)?.label ?? "";
  const visLabel = draft.visibility === "public" ? "みんなに公開" : "フォロワーだけ";

  const allRows: { key: DetailKey; icon: ReactNode; label: string; value: string; strong?: boolean }[] = [
    { key: "category", icon: <Sun className="h-[18px] w-[18px]" aria-hidden />, label: "カテゴリ", value: categoryLabel, strong: true },
    { key: "place", icon: <MapPin className="h-[18px] w-[18px]" aria-hidden />, label: "場所を追加", value: placeValue },
    { key: "date", icon: <CalendarDays className="h-[18px] w-[18px]" aria-hidden />, label: "行った日", value: dateValue },
    { key: "tag", icon: <Hash className="h-[18px] w-[18px]" aria-hidden />, label: "タグ", value: tagValue },
    { key: "link", icon: <Link2 className="h-[18px] w-[18px]" aria-hidden />, label: "関連リンク", value: linkValue },
    { key: "vis", icon: <Eye className="h-[18px] w-[18px]" aria-hidden />, label: "公開範囲", value: visLabel, strong: true },
  ];
  const rows = hideVisibility ? allRows.filter((r) => r.key !== "vis") : allRows;

  return (
    <div className="-mx-4 overflow-hidden border-y border-[#ECEAE4] bg-white">
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={() => setSheet(r.key)}
          className="flex min-h-[52px] w-full items-center gap-3 border-b border-[#f0eee9] px-4 text-left last:border-b-0 active:bg-[#f3f8f5]"
        >
          <span className="text-[#6b6962]">{r.icon}</span>
          <span className="shrink-0 text-[15px] text-[#18181a]">{r.label}</span>
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-right text-[13.5px]",
              r.value ? "font-semibold text-[#2F8F57]" : "text-[#b5b2ac]",
            )}
          >
            {r.value || (r.strong ? "" : "任意")}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#c5c2ba]" aria-hidden />
        </button>
      ))}

      <DetailSheet compact open={sheet === "category"} title="カテゴリを選ぶ" onClose={close}>
        <div className="grid grid-cols-3 gap-2 pt-1">
          {CREATE_CATEGORIES.map((c) => {
            const on = draft.category === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  onChange({ category: c.key as PostCategory });
                  close();
                }}
                aria-pressed={on}
                className={cn(
                  "min-h-[46px] rounded-[12px] border px-1 text-[14px]",
                  on
                    ? "border-[#2F8F57] bg-[#2F8F57] font-bold text-white"
                    : "border-[#DEDAD2] bg-[#FAFAF8] font-medium text-[#18181a] active:bg-[#EAF6EF]",
                )}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </DetailSheet>

      <DetailSheet compact open={sheet === "vis"} title="公開範囲" onClose={close}>
        <div className="flex flex-col gap-2 pt-1">
          {(
            [
              ["public", "みんなに公開"],
              ["hidden", "フォロワーだけ"],
            ] as const
          ).map(([value, label]) => {
            const on = draft.visibility === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  onChange({ visibility: value });
                  close();
                }}
                className={cn(
                  "rounded-[14px] border px-4 py-3 text-left",
                  on ? "border-[#2F8F57] bg-[#EAF6EF]" : "border-[#DEDAD2] bg-white active:bg-[#F5F4EF]",
                )}
              >
                <div className={cn("text-[15px]", on ? "font-bold text-[#1f5e3a]" : "font-semibold text-[#18181a]")}>{label}</div>
                <div className="mt-0.5 text-[12px] leading-[1.5] text-[#8a877e]">{visibilityHint(value, albumTitle)}</div>
              </button>
            );
          })}
        </div>
      </DetailSheet>

      <DetailSheet open={sheet === "place"} title="場所" onClose={close}>
        <div className="mb-3 flex items-center justify-between rounded-[12px] bg-[#F5F4EF] px-3 py-2.5">
          <span className="text-[13px] font-semibold text-[#18181a]">位置情報を追加する</span>
          <button
            type="button"
            role="switch"
            aria-checked={draft.locationEnabled}
            aria-label="位置情報を追加する"
            onClick={() => onChange({ locationEnabled: !draft.locationEnabled })}
            className={cn(
              "relative h-[26px] w-[44px] rounded-full transition-colors",
              draft.locationEnabled ? "bg-[#4fa82a]" : "bg-[#D6D3CC]",
            )}
          >
            <span
              className={cn(
                "absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all",
                draft.locationEnabled ? "left-[21px]" : "left-[3px]",
              )}
            />
          </button>
        </div>
        <label className="mb-3 block">
          <span className="mb-1 block text-[12px] font-semibold">場所・スポット名</span>
          <input
            type="text"
            value={draft.spotName}
            onChange={(e) => onChange({ spotName: e.target.value })}
            placeholder="例）立川公園"
            className={SHEET_INPUT}
            disabled={!draft.locationEnabled}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold">住所またはエリア</span>
          <input
            type="text"
            value={draft.area}
            onChange={(e) => onChange({ area: e.target.value })}
            placeholder="例）東京都立川市緑町〜"
            className={SHEET_INPUT}
            disabled={!draft.locationEnabled}
          />
        </label>
      </DetailSheet>

      <DetailSheet open={sheet === "date"} title="行った日" onClose={close}>
        <p className="mb-3 text-[12px] leading-[1.6] text-[#8a877e]">
          過去の旅行も残せます。日帰りなら開始だけ入れてください。
        </p>
        <label className="mb-3 block">
          <span className="mb-1 block text-[12px] font-semibold">開始</span>
          <input
            type="date"
            value={draft.visitedFrom}
            max={todayYmdTokyo()}
            onChange={(e) => {
              const visitedFrom = e.target.value;
              const next: Partial<PostCreateDraft> = { visitedFrom };
              if (!visitedFrom) {
                next.visitedTo = "";
              } else if (draft.visitedTo && draft.visitedTo < visitedFrom) {
                next.visitedTo = "";
              }
              onChange(next);
            }}
            className={SHEET_INPUT}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold">終了</span>
          <input
            type="date"
            value={draft.visitedTo}
            min={draft.visitedFrom || undefined}
            max={draft.visitedFrom ? visitedToMaxYmd(draft.visitedFrom) : todayYmdTokyo()}
            onChange={(e) => onChange({ visitedTo: e.target.value })}
            className={SHEET_INPUT}
            disabled={!draft.visitedFrom}
          />
        </label>
        {draft.visitedFrom || draft.visitedTo ? (
          <button
            type="button"
            onClick={() => onChange({ visitedFrom: "", visitedTo: "" })}
            className="mt-4 w-full rounded-[12px] border border-[#DEDAD2] py-3 text-[14px] font-semibold text-[#8c8a84] active:bg-[#F5F4EF]"
          >
            日付をクリア
          </button>
        ) : null}
      </DetailSheet>

      <DetailSheet open={sheet === "tag"} title="タグ・雰囲気" onClose={close}>
        <p className="mb-3 text-[12px] leading-[1.6] text-[#8a877e]">
          選ぶか自由に足すと、見つけてもらいやすくなります
        </p>
        <div className="mb-3 flex gap-2">
          <input
            type="text"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTagFromInput();
              }
            }}
            maxLength={POST_CREATE_TAG_LENGTH_MAX}
            placeholder="例）桜、ピクニック、子連れOK"
            className={SHEET_INPUT}
            disabled={tagsFull}
          />
          <button
            type="button"
            onClick={addTagFromInput}
            disabled={!tagDraft.trim() || tagsFull}
            aria-label="タグを追加"
            className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[12px] bg-[#2F8F57] text-white disabled:opacity-40"
          >
            <Plus className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[...POST_CREATE_ATMOSPHERE_CHIPS, ...draft.tags]
            .filter((c, i, arr) => arr.indexOf(c) === i)
            .map((chip) => {
              const active = draft.tags.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onChange({ tags: togglePostCreateTag(draft.tags, chip) })}
                  className={cn(
                    "min-h-[40px] rounded-full border px-3.5 text-[14px]",
                    active
                      ? "border-[#2F8F57] bg-[#2F8F57] font-bold text-white"
                      : "border-[#DEDAD2] bg-white text-[#18181a] active:bg-[#EAF6EF]",
                  )}
                >
                  #{chip}
                </button>
              );
            })}
        </div>
      </DetailSheet>

      <DetailSheet open={sheet === "link"} title="関連リンク" onClose={close}>
        <input
          type="url"
          inputMode="url"
          autoCapitalize="none"
          value={draft.relatedUrl}
          onChange={(e) => onChange({ relatedUrl: e.target.value })}
          placeholder="例）Googleマップやお店のURL"
          className={SHEET_INPUT}
        />
        <RelatedLinkComposerPreview url={draft.relatedUrl} />
      </DetailSheet>
    </div>
  );
}

/** スマホ：① 写真を選ぶ → ② 書く（キャプション＋1行ずつの項目）。下に固定のボタン */
function MobileComposer({
  draft,
  onChange,
  onPhotosAdd,
  onPhotoRemove,
  onPhotosClear,
  onVideoReady,
  onVideoClear,
  onMediaConflictClear,
  onPreview,
  submitting,
  canSubmit,
  submitError,
  submitLabel,
  submittingLabel,
  albumTitle,
  tagDraft,
  setTagDraft,
  addTagFromInput,
  tagsFull,
  organizer,
}: {
  draft: PostCreateDraft;
  onChange: (patch: Partial<PostCreateDraft>) => void;
  onPhotosAdd: (files: File[], previewUrls: string[]) => void;
  onPhotoRemove: (index: number) => void;
  onPhotosClear: () => void;
  onVideoReady: (file: File, previewUrl: string, durationSec: number) => void;
  onVideoClear: () => void;
  onMediaConflictClear: () => void;
  onPreview: () => void;
  submitting: boolean;
  canSubmit: boolean;
  submitError?: string | null;
  submitLabel: string;
  submittingLabel: string;
  albumTitle?: string;
  tagDraft: string;
  setTagDraft: (v: string) => void;
  addTagFromInput: () => void;
  tagsFull: boolean;
  organizer?: { id: string; name: string; avatarUrl: string | null };
}) {
  const mediaKind = getPostCreateMediaKind(draft);
  const hasMedia = mediaKind != null;
  // 下書きの再開・編集のように、はじめから写真があるときは「書く」から始める
  const [step, setStep] = useState<"photo" | "write">(hasMedia ? "write" : "photo");
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const autoGrow = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useEffect(() => {
    autoGrow(bodyRef.current);
  }, [draft.body, step, autoGrow]);

  // 写真を全部外したら、選ぶ画面に戻す
  useEffect(() => {
    if (!hasMedia && step === "write") setStep("photo");
  }, [hasMedia, step]);

  // 画面の一番下に固定（中身が短くても下に出る）。下の余白は、固定ボタンに隠れないための逃がし
  const barClass =
    "flex items-center gap-2 border-t border-[#ece3d5] bg-[rgba(255,253,248,.97)] px-4 pb-[calc(.65rem+env(safe-area-inset-bottom,0px))] pt-2.5 backdrop-blur-sm";

  const coverUrl = draft.imagePreviewUrls[0] ?? null;

  return (
    <div className="min-[900px]:hidden">
      {organizer ? <OrganizerBand organizer={organizer} className="-mx-4 mb-3" /> : null}
      {step === "photo" ? (
        <>
          <div className="pt-1">
            <PostCreateMediaInput
              variant="hero"
              imagePreviewUrls={draft.imagePreviewUrls}
              videoPreviewUrl={draft.videoPreviewUrl}
              videoDurationSec={draft.videoDurationSec}
              onPhotosAdd={onPhotosAdd}
              onPhotoRemove={onPhotoRemove}
              onPhotosClear={onPhotosClear}
              onVideoReady={onVideoReady}
              onVideoClear={onVideoClear}
              onMediaConflictClear={onMediaConflictClear}
            />
          </div>
          <MobileBar className={barClass}>
            <button
              type="button"
              disabled={!hasMedia}
              onClick={() => setStep("write")}
              className={cn(
                "flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[16px] font-bold text-white",
                hasMedia ? "bg-[#2F8F57]" : "bg-[#c9d8cf]",
              )}
            >
              次へ
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </MobileBar>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setStep("photo")}
            className="-ml-1 mb-2 inline-flex items-center gap-0.5 rounded-full px-1 py-1 text-[13px] font-semibold text-[#2f6b4f] active:bg-[#eef6f2]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            写真を選びなおす
          </button>

          {/* キャプション：左に表紙の写真、右にタイトル（必須）と本文 */}
          <div className="-mx-4 flex gap-3 border-y border-[#ECEAE4] bg-white px-4 py-3.5">
            <button
              type="button"
              onClick={() => setStep("photo")}
              aria-label="写真を選びなおす"
              className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[12px] bg-[#e3f1e8] shadow-[0_2px_8px_rgba(0,0,0,.14)]"
            >
              {draft.videoPreviewUrl ? (
                <video src={draft.videoPreviewUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
              ) : coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt="" className="h-full w-full object-cover" />
              ) : null}
              {draft.imagePreviewUrls.length > 1 ? (
                <span className="absolute bottom-1 right-1 rounded-full bg-black/55 px-1.5 py-px text-[10px] font-bold text-white">
                  {draft.imagePreviewUrls.length}枚
                </span>
              ) : null}
            </button>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => onChange({ title: e.target.value })}
                maxLength={POST_CREATE_TITLE_MAX}
                placeholder="タイトル（必須）"
                aria-label="タイトル（必須）"
                enterKeyHint="next"
                className="block w-full bg-transparent text-[16px] font-bold leading-[1.4] text-[#18181a] outline-none placeholder:font-bold placeholder:text-[#b5b2ac]"
              />
              <textarea
                ref={(el) => {
                  bodyRef.current = el;
                  autoGrow(el);
                }}
                value={draft.body}
                onChange={(e) => {
                  onChange({ body: e.target.value });
                  autoGrow(e.currentTarget);
                }}
                rows={2}
                maxLength={POST_CREATE_BODY_MAX}
                placeholder="あなたのおすすめや体験を教えてください…"
                aria-label="本文"
                className="mt-1 block max-h-[40dvh] w-full resize-none bg-transparent text-[15px] leading-[1.6] text-[#18181a] outline-none placeholder:text-[#b5b2ac]"
              />
            </div>
          </div>

          <div className="mt-3">
            <MobileDetailRows
              draft={draft}
              onChange={onChange}
              tagDraft={tagDraft}
              setTagDraft={setTagDraft}
              addTagFromInput={addTagFromInput}
              tagsFull={tagsFull}
              albumTitle={albumTitle}
              hideVisibility={Boolean(organizer)}
            />
          </div>

          {albumTitle ? (
            <p className="mt-3 text-center text-[12px] text-[#6a5a48]">共有アルバム「{albumTitle}」に残します</p>
          ) : null}
          {submitError ? <p className="posts-create-video__error mt-3 text-center">{submitError}</p> : null}

          <MobileBar className={barClass}>
            <button
              type="button"
              onClick={onPreview}
              disabled={!hasMedia}
              aria-label="プレビュー"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e0d4c0] bg-white text-[#6a5a48] disabled:opacity-40"
            >
              <Eye className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={cn(
                "flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[16px] font-bold text-white",
                canSubmit ? "bg-[#2F8F57]" : "bg-[#c9d8cf]",
              )}
            >
              <Send className="h-4 w-4" aria-hidden />
              {submitting ? submittingLabel : submitLabel}
            </button>
          </MobileBar>
        </>
      )}
    </div>
  );
}

/** 画面の一番下に固定するバー（幅は 600px まで） */
function MobileBar({ className, children }: { className: string; children: ReactNode }) {
  return (
    <>
      <div className="h-24" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-40 min-[900px]:hidden">
        <div className={cn("mx-auto w-full max-w-[600px]", className)}>{children}</div>
      </div>
    </>
  );
}

/** 団体として投稿するときの、投稿者の帯（主催者の名前・画像） */
function OrganizerBand({
  organizer,
  className,
}: {
  organizer: { id: string; name: string; avatarUrl: string | null };
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 bg-[#FFF6DD] px-4 py-2.5", className)}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e6f4ea] text-[15px]">
        {organizer.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={organizer.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          "🌱"
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[14px] font-bold text-[#5a430c]">{organizer.name}</span>
          <span className="shrink-0 rounded-full bg-[#f6e3ab] px-2 py-px text-[10px] font-bold text-[#8a6a1c]">主催者</span>
        </div>
        <div className="text-[11.5px] text-[#8a6a1c]">団体として投稿します（公開ページにも載ります）</div>
      </div>
    </div>
  );
}

type PreviewJson = {
  title?: string;
  imageUrl?: string;
  siteName?: string;
  kind?: string;
};

function RelatedLinkComposerPreview({ url }: { url: string }) {
  const [preview, setPreview] = useState<PreviewJson | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setPreview(null);
      setLoading(false);
      return;
    }
    if (classifyRelatedHref(trimmed) === "map") {
      setPreview({ kind: "map", siteName: "Google マップ" });
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setLoading(true);
      void fetch("/api/link-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("preview");
          return (await res.json()) as PreviewJson;
        })
        .then((json) => setPreview(json))
        .catch(() => setPreview({ siteName: "" }))
        .finally(() => setLoading(false));
    }, 700);

    return () => window.clearTimeout(timer);
  }, [url]);

  if (!/^https?:\/\//i.test(url.trim())) return null;

  if (preview?.kind === "map") {
    return (
      <p className="posts-create-related-preview__hint">
        地図リンクとして保存します
      </p>
    );
  }

  const title = preview?.title?.trim();
  const imageUrl = preview?.imageUrl?.trim();
  const siteName = preview?.siteName?.trim();

  return (
    <div className="posts-create-related-preview">
      {loading ? (
        <p className="posts-create-related-preview__hint">プレビューを取得中…</p>
      ) : (
        <>
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt=""
              className="posts-create-related-preview__img"
            />
          ) : null}
          <div className="posts-create-related-preview__meta">
            <p className="posts-create-related-preview__title">
              {title || siteName || "サイトを開く"}
            </p>
            {siteName && title ? (
              <p className="posts-create-related-preview__host">{siteName}</p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
