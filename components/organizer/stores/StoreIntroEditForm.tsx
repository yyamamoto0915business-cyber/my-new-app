"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { StoreGenrePicker, genreLabel } from "@/components/organizer/stores/StoreGenrePicker";
import { STORE_GENRES, type StoreGenreKey } from "@/lib/stores/genres";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Loader2,
  MapPin,
  Star,
  Store,
  Clock,
  Images,
  Sparkles,
  FileText,
  X,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  featureDefsForKind,
  MAX_PHOTO_CAPTION,
  MAX_STORE_GALLERY_IMAGES,
  type StoreFeatureKey,
  type StoreIntroUpdateInput,
  type StoreRecord,
} from "@/lib/stores/types";
import { isStoreNameUnset } from "@/lib/stores/draft-shell";
import { logStoreUploadError, storageErrorMessage, uploadStoreImageFile } from "@/lib/stores/upload-store-image";
import { KitActions, KitSheet, useIsMobile } from "@/components/organizer/stores/store-form-kit";

type Props = {
  store: StoreRecord;
  onSaved: (store: StoreRecord) => void;
  /** 住所・電話などを直すとき、アクセスのタブへ移る */
  onGoAccess?: () => void;
};

/** 写真は「1枚目＝カバー（公開ページの一番大きい写真）」として1つの並びで扱う */
const MAX_PHOTOS = MAX_STORE_GALLERY_IMAGES + 1;

function initialPhotos(store: StoreRecord): string[] {
  const cover = store.coverImageUrl?.trim() || "";
  const gallery = store.galleryImages.filter(Boolean);
  return cover ? [cover, ...gallery.filter((u) => u !== cover)] : gallery;
}

function cleanCaptions(captions: Record<string, string>, photos: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const url of photos) {
    const t = captions[url]?.trim();
    if (t) out[url] = t;
  }
  return out;
}

function snapshot(v: {
  name: string;
  category: string;
  tagline: string;
  description: string;
  hoursLabel: string;
  photos: string[];
  captions: Record<string, string>;
  features: StoreFeatureKey[];
  genre: StoreGenreKey | null;
  genreSub: string | null;
}): string {
  return JSON.stringify({ ...v, features: [...v.features].sort() });
}

/**
 * お店・キッチンカーの「紹介」の編集。
 * 基本・写真・紹介文・営業・設備のまとまりに分け、変えたところは下の帯から保存する（保存し忘れを防ぐ）。
 */
export function StoreIntroEditForm({ store, onSaved, onGoAccess }: Props) {
  const isKitchen = store.kind === "kitchen_car";
  const featureDefs = featureDefsForKind(store.kind);
  const nameLabel = isKitchen ? "キッチンカー名" : "店舗名";

  const initial = useMemo(
    () => ({
      name: isStoreNameUnset(store) ? "" : store.name,
      category: store.category ?? "",
      tagline: store.tagline ?? "",
      description: store.description ?? "",
      hoursLabel: store.hoursLabel ?? "",
      photos: initialPhotos(store),
      captions: store.photoCaptions ?? {},
      features: store.features,
      genre: (store.genre ?? null) as StoreGenreKey | null,
      genreSub: store.genreSub ?? null,
    }),
    // 保存のたびに updatedAt が変わるので、それで作り直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.id, store.updatedAt],
  );

  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState(initial.category);
  const [tagline, setTagline] = useState(initial.tagline);
  const [description, setDescription] = useState(initial.description);
  const [hoursLabel, setHoursLabel] = useState(initial.hoursLabel);
  const [photos, setPhotos] = useState<string[]>(initial.photos);
  const [captions, setCaptions] = useState<Record<string, string>>(initial.captions);
  const [features, setFeatures] = useState<StoreFeatureKey[]>(initial.features);
  const [genre, setGenre] = useState<StoreGenreKey | null>(initial.genre);
  const [genreSub, setGenreSub] = useState<string | null>(initial.genreSub);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // スマホで1つのまとまりを全画面で開いたときの、開いた時点の中身（やめる で戻す）
  const textNow = { name, category, tagline, description, hoursLabel, features, genre, genreSub };
  const [openSnap, setOpenSnap] = useState<typeof textNow | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const sheetDirty = openSnap != null && JSON.stringify(openSnap) !== JSON.stringify(textNow);
  const sheet = {
    saving,
    error,
    dirty: sheetDirty,
    onOpen: () => {
      setError(null);
      setOpenSnap(textNow);
    },
    onCancel: () => {
      if (openSnap) {
        setName(openSnap.name);
        setCategory(openSnap.category);
        setTagline(openSnap.tagline);
        setDescription(openSnap.description);
        setHoursLabel(openSnap.hoursLabel);
        setFeatures(openSnap.features);
        setGenre(openSnap.genre);
        setGenreSub(openSnap.genreSub);
      }
      setOpenSnap(null);
      setError(null);
    },
    onSave: async () => {
      const ok = await save();
      if (ok) setOpenSnap(null);
      return ok;
    },
  };

  function reset() {
    setResetKey((k) => k + 1);
    setName(initial.name);
    setCategory(initial.category);
    setTagline(initial.tagline);
    setDescription(initial.description);
    setHoursLabel(initial.hoursLabel);
    setPhotos(initial.photos);
    setCaptions(initial.captions);
    setFeatures(initial.features);
    setGenre(initial.genre);
    setGenreSub(initial.genreSub);
    setError(null);
  }

  // 外から変わったとき（上のカバー追加など）はフォームを合わせる
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const dirty =
    snapshot({ name, category, tagline, description, hoursLabel, photos, captions: cleanCaptions(captions, photos), features, genre, genreSub }) !==
    snapshot({ ...initial, captions: cleanCaptions(initial.captions, initial.photos) });

  // 保存していない変更があるとき、ページを離れる前に確かめる
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function toggleFeature(key: StoreFeatureKey) {
    setFeatures((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function move(i: number, d: -1 | 1) {
    setPhotos((prev) => {
      const j = i + d;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  }

  function makeCover(i: number) {
    setPhotos((prev) => [prev[i]!, ...prev.filter((_, k) => k !== i)]);
  }

  async function addFiles(files: File[]) {
    const room = MAX_PHOTOS - photos.length;
    const list = files.slice(0, room);
    if (list.length === 0) {
      setPhotoError(`写真は${MAX_PHOTOS}枚までです`);
      return;
    }
    setUploading(true);
    setPhotoError(null);
    try {
      const urls: string[] = [];
      for (const file of list) {
        urls.push(await uploadStoreImageFile({ file, kind: photos.length === 0 && urls.length === 0 ? "cover" : "gallery", storeId: store.id }));
      }
      setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS));
    } catch (err) {
      logStoreUploadError("StoreIntroEditForm upload", err);
      setPhotoError(storageErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function save(): Promise<boolean> {
    if (!name.trim()) {
      setError(`${nameLabel}を入力してください`);
      return false;
    }
    setSaving(true);
    setError(null);
    setSavedFlash(false);
    const body: StoreIntroUpdateInput = {
      name: name.trim(),
      category: category.trim() || null,
      tagline: tagline.trim() || null,
      description: description.trim() || null,
      // キッチンカーの営業時間はアクセスタブで編集
      ...(isKitchen ? {} : { hoursLabel: hoursLabel.trim() || null }),
      coverImageUrl: photos[0] ?? null,
      galleryImages: photos.slice(1),
      photoCaptions: cleanCaptions(captions, photos),
      features,
      // キッチンカーはホームのタブに出さないので、ジャンルは持たない
      ...(isKitchen ? {} : { genre, genreSub }),
    };
    try {
      const res = await fetch(`/api/organizer/stores/${store.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "保存に失敗しました");
        return false;
      }
      onSaved(json as StoreRecord);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2200);
      return true;
    } catch {
      setError("通信エラーが発生しました");
      return false;
    } finally {
      setSaving(false);
    }
  }

  const field =
    "h-11 w-full rounded-[12px] border border-[#dfe6e0] bg-white px-3.5 text-[16px] text-[#1f2f26] outline-none transition focus:border-[#c9a54e] focus:ring-2 focus:ring-[#f3e6bf] min-[900px]:text-[14.5px]";

  return (
    <form
      className="space-y-3 min-[900px]:space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {/* 基本 */}
      <Card
        sheet={sheet}
        icon={<Store className="size-4" aria-hidden />}
        title="基本"
        note="公開ページの一番上に出ます"
        summary={name.trim()}
        preview={
          <>
            <PreviewRow label="名前" value={name} />
            {!isKitchen ? <PreviewRow label="ホーム" value={genreLabel(genre, genreSub)} empty="まだ選んでいません" /> : null}
            <PreviewRow label="カテゴリ" value={category} empty="なし" />
            <PreviewRow label="ひとこと" value={tagline} empty="なし" />
          </>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[900px]:grid-cols-[repeat(2,minmax(0,1fr))]">
          <Field label={nameLabel} required>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className={field} />
          </Field>
          <Field label="カテゴリ" hint="店名の上に小さく出ます">
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={isKitchen ? "例：カフェ・ドリンク" : "例：カフェ・コワーキングスペース"}
              maxLength={40}
              className={field}
            />
          </Field>
          {!isKitchen ? (
            <div className="min-[900px]:col-span-2">
              {/* Field は label なので、ボタンが並ぶここでは使わない（すき間を押すと最初のボタンが選ばれてしまう） */}
              <div role="group" aria-label="ホームのどこに出しますか">
                <span className="mb-1.5 flex flex-col gap-0.5 min-[900px]:flex-row min-[900px]:items-baseline min-[900px]:gap-2">
                  <span className="text-[12.5px] font-bold text-[#2f4a3b]">ホームのどこに出しますか</span>
                  <span className="text-[11px] text-[#8a958d]">利用者のホームの、同じ名前のタブに出ます</span>
                </span>
                <StoreGenrePicker
                  genres={STORE_GENRES}
                  genre={genre}
                  genreSub={genreSub}
                  onChange={(g, sub) => {
                    setGenre(g);
                    setGenreSub(sub);
                  }}
                />
                {!genre ? <p className="mt-2 text-[11.5px] text-[#9a8550]">まだ選んでいません。今は名前や紹介文から自動で振り分けています。</p> : null}
              </div>
            </div>
          ) : null}
          <div className="min-[900px]:col-span-2">
            <Field label="ひとこと（キャッチコピー）" hint="店名のすぐ下に出ます" count={tagline.length} max={120} goal={40}>
              <AutoGrow value={tagline} onChange={setTagline} placeholder="例：朝6時から使える、アーケード内のコワーキングスペース" maxLength={120} minRows={1} singleLine />
            </Field>
          </div>
        </div>
      </Card>

      {/* 写真 */}
      <Card
        icon={<Images className="size-4" aria-hidden />}
        title="写真"
        note={`1枚目がカバーになります・${photos.length}/${MAX_PHOTOS}枚`}
      >
        {/* スマホは1枚ずつ横に並べて一言の欄を広く。タブレット・PC は写真を並べて下に欄 */}
        <ul className="flex flex-col gap-3 tablet:grid tablet:grid-cols-4 tablet:gap-2 min-[900px]:grid-cols-6 min-[900px]:gap-2.5">
          {photos.map((src, i) => (
            <li key={src + i} className="flex min-w-0 items-start gap-3 tablet:flex-col tablet:items-stretch tablet:gap-1.5">
              <div className={cn("group relative aspect-square w-[116px] shrink-0 tablet:w-auto overflow-hidden rounded-[14px] border bg-[#eef2ec]", i === 0 ? "border-[#d9bc6e] ring-2 ring-[#f3e6bf]" : "border-[#e3e8e2]")}>
              <Image src={src} alt="" fill sizes="160px" className="object-cover" unoptimized />
              {i === 0 ? (
                <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-[#173f2c] px-2 py-0.5 text-[10.5px] font-bold text-[#f6ebc8]">
                  <Star className="size-3" fill="currentColor" aria-hidden />
                  <span className="max-[599px]:sr-only">カバー</span>
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setPhotos((prev) => prev.filter((_, k) => k !== i))}
                aria-label={`写真${i + 1}を外す`}
                className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <X className="size-3.5" aria-hidden />
              </button>
              <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-0.5">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="前へ" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#173f2c] shadow disabled:opacity-0">
                  <ArrowLeft className="size-3.5" aria-hidden />
                </button>
                {i > 0 ? (
                  <button
                    type="button"
                    onClick={() => makeCover(i)}
                    aria-label="この写真をカバーにする"
                    title="カバーにする"
                    className="flex h-7 min-w-0 items-center justify-center gap-0.5 rounded-full bg-white/90 px-2 text-[11px] font-bold text-[#173f2c] shadow"
                  >
                    <Star className="size-3.5 shrink-0" aria-hidden />
                    <span className="hidden truncate min-[900px]:inline">カバーに</span>
                  </button>
                ) : null}
                <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label="後ろへ" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#173f2c] shadow disabled:opacity-0">
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
              </div>
              <textarea
                value={captions[src] ?? ""}
                onChange={(e) => setCaptions((prev) => ({ ...prev, [src]: e.target.value.replace(/\n/g, "") }))}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                maxLength={MAX_PHOTO_CAPTION}
                placeholder="一言（例：季節のブーケ）"
                aria-label={`写真${i + 1}の一言`}
                className="h-[116px] min-w-0 flex-1 resize-none rounded-[12px] border border-[#e3e8e2] bg-[#fafbf9] px-3 py-2.5 text-[16px] leading-relaxed text-[#1f2f26] outline-none placeholder:text-[13px] placeholder:text-[#b4bdb6] focus:border-[#c9a54e] focus:bg-white tablet:h-[72px] tablet:w-full tablet:flex-none tablet:px-2 tablet:py-1.5 tablet:placeholder:text-[12px] min-[900px]:text-[12.5px]"
              />
            </li>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <li className={cn(photos.length === 0 && "col-span-full")}>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className={cn(
                  "flex w-full items-center justify-center gap-1 rounded-[14px] border-2 border-dashed border-[#d6ccb0] bg-[#fffcf3] text-[12px] font-bold text-[#8a6d1f] transition hover:border-[#c9a54e] disabled:opacity-60",
                  photos.length === 0 ? "h-14 flex-row gap-1.5 text-[13px]" : "h-14 flex-row gap-1.5 text-[13px] tablet:aspect-square tablet:h-auto tablet:flex-col tablet:gap-1 tablet:text-[12px]",
                )}
              >
                {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
                {uploading ? "アップロード中…" : "写真を足す"}
              </button>
            </li>
          ) : null}
        </ul>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void addFiles(files);
          }}
        />
        {photoError ? <p className="mt-2 text-[12.5px] font-bold text-red-600">{photoError}</p> : null}
        {photos.length > 0 ? (
          <p className="mt-2 text-[11.5px] text-[#8a968c]">☆でカバーに、矢印で順番を変えられます。4〜6枚あると雰囲気が伝わります。</p>
        ) : null}
      </Card>

      {/* 紹介文 */}
      <Card
        sheet={sheet}
        icon={<FileText className="size-4" aria-hidden />}
        title="紹介文"
        note="「このお店について」に出ます"
        summary={description.trim()}
        preview={
          <>
            <p className="line-clamp-4 whitespace-pre-line [overflow-wrap:anywhere]">{description.trim()}</p>
            <p className="mt-1 text-right text-[11px] text-[#8a968c]">{description.trim().length}字</p>
          </>
        }
      >
        <Field label="" count={description.length} max={2000} goal={400}>
          <AutoGrow value={description} onChange={setDescription} placeholder={isKitchen ? "キッチンカーのこだわりや出店スタイルを書いてください" : "お店の雰囲気やこだわり、どんな人に来てほしいかを書いてください"} maxLength={2000} minRows={3} />
        </Field>
      </Card>

      {/* 営業・場所 */}
      <Card
        sheet={sheet}
        icon={<Clock className="size-4" aria-hidden />}
        title="営業・場所"
        note="「ひと目で分かる情報」に出ます"
        summary={isKitchen ? "" : hoursLabel.trim() || store.address?.trim() || ""}
        preview={
          <>
            <PreviewRow label="営業時間" value={hoursLabel} />
            <PreviewRow label="住所" value={store.address} />
          </>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[900px]:grid-cols-[repeat(2,minmax(0,1fr))]">
          {!isKitchen ? (
            <div>
              <p className="mb-1.5 text-[12.5px] font-bold text-[#2f4a3b]">営業時間</p>
              <HoursPicker key={resetKey} value={hoursLabel} onChange={setHoursLabel} fieldCls={field} />
            </div>
          ) : (
            <p className="rounded-[12px] bg-[#f7f9f6] px-3.5 py-3 text-[13px] text-[#56645b]">キッチンカーの営業時間・出店場所は「出店予定」「アクセス」のタブで入れます。</p>
          )}
          <div>
            <p className="mb-1.5 text-[12.5px] font-bold text-[#2f4a3b]">{isKitchen ? "連絡先など" : "住所・電話・支払いなど"}</p>
            <div className="flex min-h-11 items-center gap-2 rounded-[12px] border border-[#e3e8e2] bg-[#fafbf9] px-3.5 py-2">
              <MapPin className="size-4 shrink-0 text-[#b0913f]" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-[#1f2f26]">{store.address?.trim() || (isKitchen ? "電話・支払い・サイト" : "住所はまだ入っていません")}</span>
              {onGoAccess ? (
                <button type="button" onClick={onGoAccess} className="shrink-0 text-[12.5px] font-bold text-[#1f5e3a] hover:underline">
                  アクセスで直す ›
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </Card>

      {/* 設備・特徴 */}
      <Card
        icon={<Sparkles className="size-4" aria-hidden />}
        sheet={sheet}
        title="設備・特徴"
        note="選んだものが公開ページに出ます"
        summary={features.length ? "あり" : ""}
        preview={
          <div className="flex flex-wrap gap-1.5">
            {features.map((k) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full border border-[#cfe3d6] bg-white px-2.5 py-0.5 text-[12.5px] font-bold text-[#1f6a42]">
                <Check className="size-3" strokeWidth={3} aria-hidden />
                {featureDefs.find((d) => d.key === k)?.label ?? k}
              </span>
            ))}
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          {featureDefs.map((f) => {
            const on = features.includes(f.key);
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFeature(f.key)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold transition",
                  on ? "border-[#2f7d4e] bg-[#e9f5ed] text-[#1f6a42]" : "border-[#dfe6e0] bg-white text-[#56645b] hover:border-[#c9a54e]",
                )}
              >
                {on ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                {f.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* 保存の帯（変えたところがあるときだけ、下についてくる） */}
      <div
        className={cn(
          "sticky bottom-[calc(10px+env(safe-area-inset-bottom,0px))] z-20 transition-all min-[900px]:bottom-3",
          // スマホで文字を打っている間は、キーボードの上で入力欄にかぶらないように隠す
          "max-[899px]:[form:has(:is(input,textarea):focus)_&]:hidden",
          dirty || saving || error || savedFlash ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
        )}
        aria-live="polite"
      >
        <div className="flex items-center gap-2 rounded-[16px] border border-[#d9bc6e] bg-[#173f2c] px-3.5 py-2.5 text-[#f6ebc8] shadow-[0_10px_28px_rgba(14,42,29,0.28)]">
          <p className="min-w-0 flex-1 truncate text-[13px] font-bold">
            {error ? <span className="text-[#ffd2c8]">{error}</span> : savedFlash && !dirty ? "保存しました" : "未保存の変更があります"}
          </p>
          {dirty ? (
            <button type="button" onClick={reset} disabled={saving} className="h-9 shrink-0 rounded-[10px] px-3 text-[12.5px] font-bold text-[#dfe8e1] hover:bg-white/10">
              元に戻す
            </button>
          ) : null}
          {dirty ? (
            <button type="submit" disabled={saving || uploading} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-[#f6ebc8] px-4 text-[13px] font-bold text-[#173f2c] disabled:opacity-60">
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" strokeWidth={3} aria-hidden />}
              {saving ? "保存中…" : "保存する"}
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
}

/**
 * まとまりのカード。スマホでは、入力済み（summary がある）なら1行にたたんで始め、押すと開く。PC はいつも開いている。
 */
type CardSheet = {
  saving: boolean;
  error: string | null;
  dirty: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onSave: () => Promise<boolean>;
};

function Card({
  icon,
  title,
  note,
  summary,
  sheet,
  preview,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  note?: string;
  /** スマホでたたんだときに出す、入っている中身（空なら「まだ」） */
  summary?: string;
  /** スマホでは、押すとこのまとまりだけを全画面で開いて書く */
  sheet?: CardSheet;
  /** スマホでたたんだときに見せる、いま入っている中身 */
  preview?: React.ReactNode;
  children: React.ReactNode;
}) {
  const mobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);

  // スマホ：中身は全画面で書く。ここは「何が入っているか」と「直す」だけ
  if (mobile && sheet) {
    const filled = Boolean(summary?.trim());
    return (
      <section className="rounded-[18px] border border-[#e3e8e2] bg-white shadow-[0_2px_10px_rgba(22,56,40,0.04)]">
        <button
          type="button"
          onClick={() => {
            sheet.onOpen();
            setSheetOpen(true);
          }}
          className="flex w-full items-center gap-2.5 p-3.5 text-left active:bg-[#f7f9f6]"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fbf5e3] text-[#b0913f]">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-bold text-[#163828]">{title}</span>
            {!filled ? (
              <span className="block text-[11.5px] leading-snug text-[#a07a2a]">まだ入っていません{note ? `・${note}` : ""}</span>
            ) : null}
          </span>
          <span className="flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-[#dfe6e0] px-3 text-[12.5px] font-bold text-[#1f5e3a]">
            {filled ? "直す" : "入れる"}
            <ChevronRight className="size-4" aria-hidden />
          </span>
        </button>
        {filled && preview ? (
          <button
            type="button"
            onClick={() => {
              sheet.onOpen();
              setSheetOpen(true);
            }}
            className="block w-full px-3.5 pb-3.5 text-left"
          >
            <div className="rounded-[12px] bg-[#f7f9f6] px-3 py-2.5 text-[13.5px] leading-relaxed text-[#1f2f26]">{preview}</div>
          </button>
        ) : null}
        {sheetOpen ? (
          <KitSheet
            title={title}
            dirty={sheet.dirty}
            onClose={() => {
              sheet.onCancel();
              setSheetOpen(false);
            }}
            onSubmit={() => {
              void sheet.onSave().then((ok) => {
                if (ok) setSheetOpen(false);
              });
            }}
            footer={
              <>
                {sheet.error ? <p className="mb-2 text-[12.5px] font-bold text-[#b42318]">{sheet.error}</p> : null}
                <KitActions
                  saving={sheet.saving}
                  primaryLabel={sheet.saving ? "保存中…" : "保存する"}
                  onCancel={() => {
                    if (sheet.dirty && !window.confirm("書きかけの内容は消えます。やめますか？")) return;
                    sheet.onCancel();
                    setSheetOpen(false);
                  }}
                />
              </>
            }
          >
            {note ? <p className="-mt-1 text-[12px] text-[#8a968c]">{note}</p> : null}
            {children}
          </KitSheet>
        ) : null}
      </section>
    );
  }

  return (
    <section className="rounded-[18px] border border-[#e3e8e2] bg-white p-3.5 shadow-[0_2px_10px_rgba(22,56,40,0.04)] min-[900px]:rounded-[20px] min-[900px]:p-5">
      <div className="mb-2.5 flex items-center gap-2 min-[900px]:mb-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fbf5e3] text-[#b0913f]">{icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14.5px] font-bold text-[#163828]">{title}</h3>
          {note ? <p className="text-[11.5px] leading-snug text-[#8a968c]">{note}</p> : null}
        </div>
      </div>
      <div>{children}</div>
    </section>
  );
}

/** たたんだときの「項目：中身」1行 */
function PreviewRow({ label, value, empty = "まだ" }: { label: string; value?: string | null; empty?: string }) {
  const v = value?.trim();
  return (
    <div className="flex gap-2.5 py-0.5">
      <span className="w-[4.5em] shrink-0 text-[11.5px] font-bold leading-[1.9] text-[#8a968c]">{label}</span>
      <span className={cn("min-w-0 flex-1 [overflow-wrap:anywhere]", v ? "text-[#1f2f26]" : "text-[#b4bdb6]")}>{v || empty}</span>
    </div>
  );
}

const WEEK_DAYS = ["月", "火", "水", "木", "金", "土", "日"] as const;
const HOURS_PRESETS: [string, string][] = [
  ["9:00", "18:00"],
  ["10:00", "18:00"],
  ["11:00", "20:00"],
  ["17:00", "23:00"],
];

/** 「10:00〜18:00（火・水曜定休）」を ボタンで組み立てる。読めない書き方なら、そのまま文字で直せる */
function parseHours(v: string): { open: string; close: string; off: string[]; irregular: boolean } | null {
  const t = v.trim();
  if (!t) return { open: "", close: "", off: [], irregular: false };
  const m = t.match(/^(\d{1,2}:\d{2})\s*[〜~～\-–ー]\s*(\d{1,2}:\d{2})\s*(?:[（(]\s*(.+?)\s*[）)])?$/);
  if (!m) return null;
  const rest = m[3]?.trim() ?? "";
  if (!rest) return { open: m[1]!, close: m[2]!, off: [], irregular: false };
  if (rest === "不定休") return { open: m[1]!, close: m[2]!, off: [], irregular: true };
  const dm = rest.match(/^([月火水木金土日](?:[・、][月火水木金土日])*)曜(?:日)?定休(?:日)?$/);
  if (!dm) return null;
  return { open: m[1]!, close: m[2]!, off: dm[1]!.split(/[・、]/), irregular: false };
}

function hoursText(open: string, close: string, off: string[], irregular: boolean): string {
  if (!open || !close) return "";
  const days = WEEK_DAYS.filter((d) => off.includes(d));
  const tail = irregular ? "（不定休）" : days.length ? `（${days.join("・")}曜定休）` : "";
  return `${open}〜${close}${tail}`;
}

const trimHour = (t: string) => t.replace(/^0(\d):/, "$1:");
const padHour = (t: string) => (/^\d:/.test(t) ? `0${t}` : t);

/** 営業時間をボタンで選ぶ（お店の作成でも使う） */
export function HoursPicker({ value, onChange, fieldCls }: { value: string; onChange: (v: string) => void; fieldCls: string }) {
  const parsed = parseHours(value);
  const [free, setFree] = useState(parsed == null);
  const [open, setOpen] = useState(parsed?.open ?? "");
  const [close, setClose] = useState(parsed?.close ?? "");
  const [off, setOff] = useState<string[]>(parsed?.off ?? []);
  const [irregular, setIrregular] = useState(parsed?.irregular ?? false);

  function emit(next: { open?: string; close?: string; off?: string[]; irregular?: boolean }) {
    const o = next.open ?? open;
    const c = next.close ?? close;
    const d = next.off ?? off;
    const ir = next.irregular ?? irregular;
    if (next.open !== undefined) setOpen(o);
    if (next.close !== undefined) setClose(c);
    if (next.off !== undefined) setOff(d);
    if (next.irregular !== undefined) setIrregular(ir);
    onChange(hoursText(o, c, d, ir));
  }

  if (free) {
    return (
      <div className="space-y-1.5">
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="例：11:00〜14:00、17:00〜21:00（月曜定休）" maxLength={40} className={fieldCls} />
        <p className="text-[11.5px] text-[#8a968c]">昼休みがあるときなどは、ここに自由に書けます。</p>
        <button
          type="button"
          onClick={() => {
            setFree(false);
            emit({ open: "", close: "", off: [], irregular: false });
          }}
          className="min-h-[36px] text-[12.5px] font-bold text-[#2f6b47] underline decoration-[#cfe0d4] underline-offset-4"
        >
          ボタンで選びなおす
        </button>
      </div>
    );
  }

  const chip = (on: boolean) =>
    cn(
      "inline-flex h-10 items-center justify-center rounded-full border px-3 text-[13px] font-bold transition",
      on ? "border-[#2f7d4e] bg-[#e9f5ed] text-[#1f6a42]" : "border-[#dfe6e0] bg-white text-[#56645b]",
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {HOURS_PRESETS.map(([o, c]) => (
          <button key={o + c} type="button" aria-pressed={open === o && close === c} onClick={() => emit({ open: o, close: c })} className={chip(open === o && close === c)}>
            {o}〜{c}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="time"
          step={900}
          value={padHour(open)}
          onChange={(e) => emit({ open: trimHour(e.target.value) })}
          aria-label="開く時間"
          className={cn(fieldCls, "min-w-0 flex-1 px-2 text-center")}
        />
        <span className="text-[#8a968c]">〜</span>
        <input
          type="time"
          step={900}
          value={padHour(close)}
          onChange={(e) => emit({ close: trimHour(e.target.value) })}
          aria-label="閉める時間"
          className={cn(fieldCls, "min-w-0 flex-1 px-2 text-center")}
        />
      </div>
      <div>
        <p className="mb-1.5 text-[12px] font-bold text-[#56645b]">お休みの日</p>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEK_DAYS.map((d) => {
            const on = !irregular && off.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => emit({ irregular: false, off: on ? off.filter((x) => x !== d) : [...off, d] })}
                className={cn(chip(on), "px-0")}
              >
                {d}
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          <button type="button" aria-pressed={!irregular && off.length === 0} onClick={() => emit({ irregular: false, off: [] })} className={chip(!irregular && off.length === 0)}>
            休みなし
          </button>
          <button type="button" aria-pressed={irregular} onClick={() => emit({ irregular: !irregular, off: [] })} className={chip(irregular)}>
            不定休
          </button>
        </div>
      </div>
      <div className="rounded-[12px] bg-[#f7f9f6] px-3 py-2 text-[13px] text-[#1f2f26]">
        <span className="text-[11.5px] text-[#8a968c]">公開ページには　</span>
        {hoursText(open, close, off, irregular) || <span className="text-[#a3ada6]">時間を選ぶと出ます</span>}
      </div>
      <button type="button" onClick={() => setFree(true)} className="min-h-[36px] text-[12.5px] font-bold text-[#2f6b47] underline decoration-[#cfe0d4] underline-offset-4">
        昼休みがあるなど、自分で書く
      </button>
    </div>
  );
}

/** 書いた分だけ高さが伸びる入力欄（箱の中でスクロールしない） */
function AutoGrow({
  value,
  onChange,
  placeholder,
  maxLength,
  minRows,
  singleLine = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  minRows: number;
  singleLine?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    // たたんだカードの中（見えていない）では測れないので、そのままにする
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight + 2}px`;
  };
  useEffect(fit, [value]);
  // カードを開いたとき・幅が変わったときに測り直す
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={minRows}
      onChange={(e) => onChange(singleLine ? e.target.value.replace(/\n/g, "") : e.target.value)}
      onKeyDown={singleLine ? (e) => e.key === "Enter" && e.preventDefault() : undefined}
      placeholder={placeholder}
      maxLength={maxLength}
      className="block w-full resize-none overflow-hidden rounded-[12px] border border-[#dfe6e0] bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-[#1f2f26] outline-none transition focus:border-[#c9a54e] focus:ring-2 focus:ring-[#f3e6bf] min-[900px]:text-[14.5px]"
    />
  );
}

function Field({
  label,
  hint,
  required,
  count,
  max,
  goal,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  count?: number;
  max?: number;
  goal?: number;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      {label || count != null ? (
        <span className="mb-1.5 flex items-baseline gap-2">
          {label ? (
            <span className="text-[12.5px] font-bold text-[#2f4a3b]">
              {label}
              {required ? <em className="ml-0.5 not-italic text-[#c0473a]">*</em> : null}
            </span>
          ) : null}
          {count != null && max != null ? (
            <span className={cn("ml-auto text-[11px] tabular-nums", goal && count > goal ? "text-[#b0913f]" : "text-[#a3ada6]")}>
              {count}
              {goal ? ` / 目安${goal}字` : ` / ${max}`}
            </span>
          ) : null}
        </span>
      ) : null}
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] text-[#8a968c]">{hint}</span> : null}
    </label>
  );
}
