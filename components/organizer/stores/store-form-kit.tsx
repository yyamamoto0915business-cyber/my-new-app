"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { Camera, ChevronDown, Loader2, RefreshCw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  logStoreUploadError,
  storageErrorMessage,
  uploadStoreImageFile,
  type StoreImageKind,
} from "@/lib/stores/upload-store-image";

/**
 * お店の管理画面で「作る」画面に使う部品（2026-12 作りやすく）。
 * 写真は上に大きく・選ぶものはボタン・期間はボタン・保存は下に大きく。
 */

export const kitInputCls =
  "w-full rounded-[12px] border border-[#dbe3dc] bg-white px-3 py-2.5 text-[16px] text-[#163828] outline-none placeholder:text-[#a3aca5] focus:border-[#2f7d4e] min-[900px]:text-[14px]";

export function KitLabel({ children, count, max, required }: { children: ReactNode; count?: number; max?: number; required?: boolean }) {
  return (
    <span className="mb-1 flex items-baseline justify-between text-[12.5px] font-bold text-[#344a3c]">
      <span>
        {children}
        {required ? <span className="ml-1 text-[11px] font-semibold text-[#b0913f]">必須</span> : null}
      </span>
      {max != null ? (
        <span className="font-semibold text-[#8a968c]">
          {count ?? 0}/{max}
        </span>
      ) : null}
    </span>
  );
}

/** 写真：押すと写真を選ぶ（スマホではカメラも選べる）。入っていれば大きく見せて「変える」「外す」 */
export function KitPhoto({
  url,
  onChange,
  kind,
  storeId,
  aspect = "wide",
  label = "写真",
  note,
}: {
  url: string;
  onChange: (url: string) => void;
  kind: StoreImageKind;
  storeId: string;
  aspect?: "wide" | "square";
  label?: string;
  note?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = Boolean(url.trim());

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      onChange(await uploadStoreImageFile({ file, kind, storeId }));
    } catch (err) {
      logStoreUploadError("KitPhoto upload", err);
      setError(storageErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  const box = aspect === "square" ? "aspect-square w-[120px]" : has ? "aspect-[16/9] w-full max-w-[360px]" : "h-[112px] w-full max-w-[520px]";

  return (
    <div>
      <input ref={inputRef} type="file" accept="image/*" onChange={(e) => void pick(e)} className="hidden" />
      <div className={cn("flex gap-3", aspect === "square" ? "items-end" : "flex-col")}>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-label={has ? `${label}を変える` : `${label}を選ぶ`}
          className={cn(
            "relative shrink-0 overflow-hidden rounded-[16px]",
            box,
            has ? "bg-[#f3f1ea]" : "border-2 border-dashed border-[#d9cfa9] bg-[#fffbf1]",
          )}
        >
          {has ? (
            <Image src={url.trim()} alt="" fill sizes="(max-width: 900px) 100vw, 480px" className="object-cover" unoptimized />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-1.5 text-[#9a7a2c]">
              <Camera className="size-6" strokeWidth={1.8} aria-hidden />
              <span className="text-[13px] font-bold">{label}を選ぶ</span>
              {note && aspect === "wide" ? <span className="px-4 text-center text-[11.5px] font-semibold text-[#a8955c]">{note}</span> : null}
            </span>
          )}
          {uploading ? (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="size-6 animate-spin text-[#173f2c]" aria-hidden />
            </span>
          ) : null}
        </button>
        {has ? (
          <div className={cn("flex gap-2", aspect === "square" ? "flex-col" : "")}>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dbe3dc] bg-white px-3.5 text-[12.5px] font-bold text-[#173f2c]"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              変える
            </button>
            <button
              type="button"
              onClick={() => onChange("")}
              disabled={uploading}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#f1d4d4] bg-white px-3.5 text-[12.5px] font-bold text-[#b33]"
            >
              <Trash2 className="size-3.5" aria-hidden />
              外す
            </button>
          </div>
        ) : aspect === "square" && note ? (
          <p className="pb-1 text-[12px] leading-relaxed text-[#8a968c]">{note}</p>
        ) : null}
      </div>
      {error ? <p className="mt-1.5 text-[12px] font-semibold text-[#b91c1c]">{error}</p> : null}
    </div>
  );
}

/** ボタンで1つ選ぶ */
export function KitChoice<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            aria-pressed={on}
            className={cn(
              "min-h-[38px] rounded-full border px-3.5 text-[13px] font-bold",
              on ? "border-[#173f2c] bg-[#173f2c] text-[#f6ebc8]" : "border-[#dbe3dc] bg-white text-[#344a3c]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- 期間（クーポンと同じ形） ---------- */

export type KitPeriodId = "none" | "today" | "week" | "month" | "custom";
const PERIOD_OPTIONS: { id: KitPeriodId; label: string }[] = [
  { id: "none", label: "期限なし" },
  { id: "today", label: "今日だけ" },
  { id: "week", label: "1週間" },
  { id: "month", label: "今月末まで" },
  { id: "custom", label: "日付を選ぶ" },
];

export function jstTodayYmd(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}
function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function monthEnd(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
function md(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}
export function periodIdOf(start: string, end: string, today = jstTodayYmd()): KitPeriodId {
  if (start && start !== today) return "custom";
  if (!end) return start ? "custom" : "none";
  if (end === today) return "today";
  if (end === addDays(today, 6)) return "week";
  if (end === monthEnd(today)) return "month";
  return "custom";
}

/** 期間のボタン。「日付を選ぶ」のときだけ日付の欄を出す */
export function KitPeriod({
  start,
  end,
  onChange,
  noneNote = "ずっと出します。あとから変えられます",
  endNote = (e: string) => `${md(e)}まで出します`,
}: {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  noneNote?: string;
  endNote?: (end: string) => string;
}) {
  const [custom, setCustom] = useState(() => periodIdOf(start, end) === "custom" && Boolean(start || end));
  const choice: KitPeriodId = custom ? "custom" : periodIdOf(start, end);

  function choose(id: KitPeriodId) {
    if (id === "custom") {
      setCustom(true);
      return;
    }
    setCustom(false);
    const t = jstTodayYmd();
    onChange("", id === "none" ? "" : id === "today" ? t : id === "week" ? addDays(t, 6) : monthEnd(t));
  }

  return (
    <div>
      <KitChoice value={choice} options={PERIOD_OPTIONS} onChange={choose} />
      {choice === "custom" ? (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-[12px] font-bold text-[#5f6d64]">始まる日</span>
            <input type="date" value={start} onChange={(e) => onChange(e.target.value, end)} className={kitInputCls} />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[12px] font-bold text-[#5f6d64]">最後の日</span>
            <input type="date" value={end} onChange={(e) => onChange(start, e.target.value)} className={kitInputCls} />
          </label>
        </div>
      ) : (
        <p className="mt-1.5 text-[11.5px] text-[#8a968c]">{end ? endNote(end) : noneNote}</p>
      )}
    </div>
  );
}

/** たためる「くわしく決める」 */
export function KitMore({ summary, children, defaultOpen = false }: { summary: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-[14px] border border-[#e6e1d2] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 text-left text-[13px] font-bold text-[#344a3c]"
      >
        <span className="min-w-0">
          くわしく決める
          <span className="ml-1.5 text-[11.5px] font-semibold text-[#8a968c]">{summary}</span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-[#8a968c] transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? <div className="space-y-3 border-t border-[#eee9da] px-3.5 pb-3.5 pt-3">{children}</div> : null}
    </div>
  );
}

/** 下の保存ボタン。「公開する」を大きく、下書き・続けて足すは小さく */
export function KitActions({
  saving,
  primaryLabel,
  onCancel,
  secondary,
}: {
  saving: boolean;
  primaryLabel: string;
  onCancel: () => void;
  /** 「下書きに保存」「追加して、続けてもう1つ」など */
  secondary?: { label: string; onClick: () => void }[];
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-[48px] flex-1 rounded-[14px] border border-[#dbe3dc] bg-white text-[14px] font-bold text-[#344a3c] disabled:opacity-60"
        >
          やめる
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[48px] flex-[2] items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14.5px] font-bold text-[#f6ebc8] disabled:opacity-60"
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {primaryLabel}
        </button>
      </div>
      {secondary?.length ? (
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          {secondary.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={s.onClick}
              disabled={saving}
              className="min-h-[36px] text-[13px] font-bold text-[#2f6b47] underline decoration-[#cfe0d4] underline-offset-4 disabled:opacity-60"
            >
              {s.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- 全画面の入れ物（スマホ）／その場に出す（PC） ---------- */

const MOBILE_QUERY = "(max-width: 899px)";
function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

/**
 * 作る・直す画面の入れ物。
 * スマホ：全画面で開き、上に「×・題名」、下に保存ボタンを固定。書きかけで閉じるときは確かめる。
 * PC：今までどおり、その場（パネルの中）に出す。
 */
export function KitSheet({
  title,
  onClose,
  onSubmit,
  dirty = false,
  footer,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  /** 書きかけがあるか（閉じるときに確かめる） */
  dirty?: boolean;
  footer: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const mobile = useIsMobile();

  function close() {
    if (dirty && !window.confirm("書きかけの内容は消えます。閉じますか？")) return;
    onClose();
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    // 画面の外側の form（ポータルでも React ではつながっている）に届かないようにする
    e.stopPropagation();
    onSubmit();
  }

  useEffect(() => {
    if (!mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobile]);

  if (!mobile) {
    return (
      <form onSubmit={submit} className={cn("org-store-news-form !gap-4", className)}>
        <div className="flex items-center justify-between">
          <h3 className="text-[16px] font-bold text-[#163828]">{title}</h3>
          <button type="button" onClick={close} aria-label="閉じる" className="flex size-9 items-center justify-center rounded-full bg-black/5 text-[#344a3c]">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {children}
        {footer}
      </form>
    );
  }

  return createPortal(
    <form
      onSubmit={submit}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[220] flex flex-col bg-[#fbfaf6]"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-[#ece8dc] bg-[#fbfaf6]/95 px-2 pb-2 pt-[calc(8px+env(safe-area-inset-top,0px))] backdrop-blur">
        <button type="button" onClick={close} aria-label="閉じる" className="flex size-10 items-center justify-center rounded-full text-[#344a3c] active:bg-black/5">
          <X className="size-5" aria-hidden />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-bold text-[#163828]">{title}</h2>
        <span className="size-10" aria-hidden />
      </header>
      <div className={cn("min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-6 pt-4", className)}>{children}</div>
      <div className="shrink-0 border-t border-[#ece8dc] bg-white px-4 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-2.5 shadow-[0_-6px_18px_rgba(22,56,40,0.06)]">
        {footer}
      </div>
    </form>,
    document.body,
  );
}
