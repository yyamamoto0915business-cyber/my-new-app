"use client";

import { useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { KitActions, KitChoice, KitLabel, KitPeriod, KitPhoto, kitInputCls } from "@/components/organizer/stores/store-form-kit";
import { cn } from "@/lib/utils";
import {
  newsCategoryDefsForKind,
  STORE_NEWS_CATEGORY_LABEL,
  type StoreKind,
  type StoreNewsCategory,
  type StoreNewsInput,
  type StoreNewsRecord,
  type StoreNewsStatus,
} from "@/lib/stores/types";

/**
 * お知らせ（ニュース）を書く・直す（2026-12 作りやすく）。
 * 写真 → 種類 → タイトル → ひとこと → 期間。保存ボタンで公開／下書きを選ぶ（ステータスの選択はなくした）。
 */

const TITLE_MAX = 100;
const EXCERPT_MAX = 300;

type Props = {
  storeId: string;
  kind?: StoreKind;
  initial?: StoreNewsRecord | null;
  onCancel: () => void;
  onSaved: (news: StoreNewsRecord) => void;
};

function md(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

export function StoreNewsEditForm({ storeId, kind = "store", initial = null, onCancel, onSaved }: Props) {
  const isEdit = Boolean(initial);
  const categoryDefs = newsCategoryDefsForKind(kind);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [category, setCategory] = useState<StoreNewsCategory>(initial?.category ?? categoryDefs[0]?.key ?? "sale");
  const [periodStart, setPeriodStart] = useState(initial?.periodStart ?? "");
  const [periodEnd, setPeriodEnd] = useState(initial?.periodEnd ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState(initial?.thumbnailUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current: StoreNewsStatus = initial?.status ?? "draft";
  // 前のデータで今は選べない種類（クーポンなど）は、そのまま残して見せる
  const options = categoryDefs.some((c) => c.key === category)
    ? categoryDefs.map((c) => ({ id: c.key, label: c.label }))
    : [{ id: category, label: STORE_NEWS_CATEGORY_LABEL[category] }, ...categoryDefs.map((c) => ({ id: c.key, label: c.label }))];

  async function save(status: StoreNewsStatus) {
    if (!title.trim()) {
      setError("タイトルを入れてください");
      return;
    }
    setSaving(true);
    setError(null);
    const body: StoreNewsInput = {
      title: title.trim(),
      excerpt: excerpt.trim() || null,
      category,
      status,
      periodStart: periodStart || null,
      periodEnd: periodEnd || null,
      thumbnailUrl: thumbnailUrl.trim() || null,
    };
    try {
      const url = isEdit ? `/api/organizer/stores/${storeId}/news/${initial!.id}` : `/api/organizer/stores/${storeId}/news`;
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "保存できませんでした");
        return;
      }
      onSaved(json as StoreNewsRecord);
    } catch {
      setError("通信できませんでした。もう一度お試しください");
    } finally {
      setSaving(false);
    }
  }

  // 保存ボタン：今の状態に合わせて、大きいボタンと小さい選択肢を変える
  const primary: { label: string; status: StoreNewsStatus } = !isEdit
    ? { label: "公開する", status: "public" }
    : current === "draft"
      ? { label: "公開する", status: "public" }
      : { label: "保存する", status: current };
  const secondary: { label: string; status: StoreNewsStatus }[] = !isEdit
    ? [{ label: "下書きに保存", status: "draft" }]
    : current === "public"
      ? [
          { label: "掲載を終える", status: "ended" },
          { label: "下書きに戻す", status: "draft" },
        ]
      : current === "ended"
        ? [{ label: "もう一度公開する", status: "public" }]
        : [{ label: "下書きのまま保存", status: "draft" }];

  const period = periodStart && periodEnd ? `${md(periodStart)}〜${md(periodEnd)}` : periodEnd ? `${md(periodEnd)}まで` : periodStart ? `${md(periodStart)}から` : null;
  const catLabel = options.find((o) => o.id === category)?.label ?? "";

  return (
    <form
      className="org-store-news-form !gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(primary.status);
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[16px] font-bold text-[#163828]">{isEdit ? "お知らせを直す" : "お知らせを書く"}</h3>
        <button type="button" onClick={onCancel} aria-label="閉じる" className="flex size-9 items-center justify-center rounded-full bg-black/5 text-[#344a3c]">
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <KitPhoto url={thumbnailUrl} onChange={setThumbnailUrl} kind="news" storeId={storeId} label="写真" note="写真があると、ぐっと目に留まります" />

      <div>
        <KitLabel>種類</KitLabel>
        <KitChoice value={category} options={options} onChange={setCategory} />
      </div>

      <label className="block">
        <KitLabel required count={title.length} max={TITLE_MAX}>
          タイトル
        </KitLabel>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder="例：季節のフルーツパフェ 10%OFF！" className={kitInputCls} />
      </label>

      <label className="block">
        <KitLabel count={excerpt.length} max={EXCERPT_MAX}>
          ひとこと（一覧に出る短い説明）
        </KitLabel>
        <textarea
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
          rows={3}
          maxLength={EXCERPT_MAX}
          placeholder="例：今だけ、旬のいちごをたっぷり使ったパフェが10%OFFです"
          className={cn(kitInputCls, "resize-none leading-relaxed")}
        />
      </label>

      <div>
        <KitLabel>出しておく期間</KitLabel>
        <KitPeriod
          start={periodStart}
          end={periodEnd}
          onChange={(s, e) => {
            setPeriodStart(s);
            setPeriodEnd(e);
          }}
        />
      </div>

      {/* 見本 */}
      <div>
        <p className="mb-1.5 text-[12px] font-bold text-[#8a7340]">お客さんにはこう見えます</p>
        <div className="flex gap-3 rounded-[16px] border border-[#e6e1d2] bg-white p-3">
          {thumbnailUrl.trim() ? (
            <span className="relative size-[72px] shrink-0 overflow-hidden rounded-[12px] bg-[#f3f1ea]">
              <Image src={thumbnailUrl.trim()} alt="" fill sizes="72px" className="object-cover" unoptimized />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-[#fbf3dc] px-2 py-0.5 text-[10.5px] font-bold text-[#8a6a1c]">{catLabel}</span>
            <p className={cn("mt-1 line-clamp-2 text-[14.5px] font-bold leading-snug", title.trim() ? "text-[#163828]" : "text-[#b9b2a0]")}>
              {title.trim() || "お知らせのタイトル"}
            </p>
            {excerpt.trim() ? <p className="mt-0.5 line-clamp-2 text-[12px] text-[#5f6d64]">{excerpt}</p> : null}
            {period ? <p className="mt-1 text-[11px] font-semibold text-[#8a968c]">{period}</p> : null}
          </div>
        </div>
      </div>

      {error ? (
        <p className="rounded-[10px] bg-red-50 px-3 py-2 text-[12.5px] text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <KitActions
        saving={saving}
        primaryLabel={primary.label}
        onCancel={onCancel}
        secondary={secondary.map((s) => ({ label: s.label, onClick: () => void save(s.status) }))}
      />
    </form>
  );
}
