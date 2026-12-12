"use client";

import { useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { KitActions, KitLabel, KitPhoto, kitInputCls } from "@/components/organizer/stores/store-form-kit";
import { cn } from "@/lib/utils";
import { normalizePriceYen, type StoreMenuInput, type StoreMenuRecord, type StoreMenuStatus } from "@/lib/stores/types";

/**
 * メニュー・商品を足す・直す（2026-12 作りやすく）。
 * 写真 → 名前 → 価格 → 説明。「追加して、続けてもう1つ」で何品も続けて入れられる。
 */

const NAME_MAX = 80;
const DESC_MAX = 300;

type Props = {
  storeId: string;
  initial?: StoreMenuRecord | null;
  onCancel: () => void;
  /** keepOpen：続けてもう1つ足す（入力を空にして、この画面のまま） */
  onSaved: (item: StoreMenuRecord, opts?: { keepOpen?: boolean }) => void;
  /** 続けて足したときに「〇〇を追加しました」を出す */
  justAdded?: string | null;
};

export function StoreMenuEditForm({ storeId, initial = null, onCancel, onSaved, justAdded = null }: Props) {
  const isEdit = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [priceYen, setPriceYen] = useState(initial != null ? String(initial.priceYen) : "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current: StoreMenuStatus = initial?.status ?? "public";

  async function save(status: StoreMenuStatus, keepOpen = false) {
    if (!name.trim()) {
      setError("名前を入れてください");
      return;
    }
    const price = priceYen.trim() ? normalizePriceYen(priceYen) : null;
    if (price == null) {
      setError("価格を数字で入れてください");
      return;
    }
    setSaving(true);
    setError(null);
    const body: StoreMenuInput = {
      name: name.trim(),
      description: description.trim() || null,
      priceYen: price,
      imageUrl: imageUrl.trim() || null,
      status,
    };
    try {
      const url = isEdit ? `/api/organizer/stores/${storeId}/menu/${initial!.id}` : `/api/organizer/stores/${storeId}/menu`;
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
      onSaved(json as StoreMenuRecord, { keepOpen });
    } catch {
      setError("通信できませんでした。もう一度お試しください");
    } finally {
      setSaving(false);
    }
  }

  const primary = isEdit ? { label: "保存する", status: current } : { label: "追加する", status: "public" as const };
  const secondary = isEdit
    ? current === "public"
      ? [{ label: "お店のページから隠す", onClick: () => void save("draft") }]
      : [{ label: "お店のページに出す", onClick: () => void save("public") }]
    : [
        { label: "追加して、続けてもう1つ", onClick: () => void save("public", true) },
        { label: "下書きに保存", onClick: () => void save("draft") },
      ];

  const priceNum = priceYen.trim() ? normalizePriceYen(priceYen) : null;

  return (
    <form
      className="org-store-news-form !gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(primary.status);
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[16px] font-bold text-[#163828]">{isEdit ? "メニューを直す" : "メニューを足す"}</h3>
        <button type="button" onClick={onCancel} aria-label="閉じる" className="flex size-9 items-center justify-center rounded-full bg-black/5 text-[#344a3c]">
          <X className="size-4" aria-hidden />
        </button>
      </div>

      {justAdded ? (
        <p className="rounded-[12px] bg-[#e6f4ea] px-3 py-2 text-[12.5px] font-bold text-[#1f6a42]">「{justAdded}」を追加しました。続けて入れられます</p>
      ) : null}

      <KitPhoto url={imageUrl} onChange={setImageUrl} kind="menu" storeId={storeId} aspect="square" label="写真" note="写真がなくても追加できます" />

      <label className="block">
        <KitLabel required count={name.length} max={NAME_MAX}>
          名前
        </KitLabel>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="例：まちカフェブレンド" className={kitInputCls} />
      </label>

      <label className="block">
        <KitLabel required>価格（税込）</KitLabel>
        <span className="relative block max-w-[220px]">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[16px] font-bold text-[#5f6d64]">¥</span>
          <input
            inputMode="numeric"
            value={priceYen}
            onChange={(e) => setPriceYen(e.target.value.replace(/[^\d]/g, "").slice(0, 7))}
            placeholder="550"
            className={cn(kitInputCls, "pl-7 text-right tabular-nums")}
          />
        </span>
      </label>

      <label className="block">
        <KitLabel count={description.length} max={DESC_MAX}>
          説明（あれば）
        </KitLabel>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          maxLength={DESC_MAX}
          placeholder="例：すっきりとした後味のハウスブレンド"
          className={cn(kitInputCls, "resize-none leading-relaxed")}
        />
      </label>

      {/* 見本 */}
      <div>
        <p className="mb-1.5 text-[12px] font-bold text-[#8a7340]">お客さんにはこう見えます</p>
        <div className="flex items-center gap-3 rounded-[16px] border border-[#e6e1d2] bg-white p-3">
          {imageUrl.trim() ? (
            <span className="relative size-[60px] shrink-0 overflow-hidden rounded-[12px] bg-[#f3f1ea]">
              <Image src={imageUrl.trim()} alt="" fill sizes="60px" className="object-cover" unoptimized />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-[14.5px] font-bold", name.trim() ? "text-[#163828]" : "text-[#b9b2a0]")}>{name.trim() || "メニューの名前"}</p>
            {description.trim() ? <p className="line-clamp-1 text-[12px] text-[#5f6d64]">{description}</p> : null}
          </div>
          <p className="shrink-0 text-[15px] font-bold tabular-nums text-[#2D7A4F]">{priceNum != null ? `¥${priceNum.toLocaleString("ja-JP")}` : "¥ —"}</p>
        </div>
      </div>

      {error ? (
        <p className="rounded-[10px] bg-red-50 px-3 py-2 text-[12.5px] text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <KitActions saving={saving} primaryLabel={primary.label} onCancel={onCancel} secondary={secondary} />
    </form>
  );
}
