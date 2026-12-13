"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Copy, GripVertical, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * PC のゲーム作成で使う「左に一覧・右に編集欄」の作り（ミッション・クイズなど共通）。
 * 一覧は1行ずつ（つまんで並べかえ・複製と削除は選んだ行に出す）、右は選んだものの編集欄。
 */
export const ITEM_BUILDER_CSS = `
.mb__head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.2rem 0.9rem; }
.mb__head h2 { margin: 0; font-size: 1.15rem; font-weight: 800; color: #173f2c; }
.mb__head h2 small { margin-left: 0.4rem; font-size: 0.78rem; font-weight: 700; color: #7b877f; }
.mb__head p { margin: 0; font-size: 0.78rem; color: #6a7568; }
.mb__kinds { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.8rem 0 0.9rem; padding: 0.55rem 0.65rem; border-radius: 0.9rem; background: #f6f9f6; border: 1px solid #e4ece6; }
.mb__kinds > span { font-size: 0.75rem; font-weight: 800; color: #9a7a2c; margin-right: 0.2rem; }
.mb__kinds button { display: inline-flex; align-items: center; gap: 0.3rem; min-height: 2.1rem; padding: 0 0.75rem; border-radius: 999px; border: 1px solid #dfe8e2; background: #fff; color: #173f2c; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
.mb__kinds button:hover { border-color: #9fd3b2; background: #f3fbf6; }
.mb__sample { margin-top: 0.6rem; min-height: 2.5rem; padding: 0 1rem; border-radius: 999px; border: 1px solid #e1d6b4; background: #fffdf7; color: #173f2c; font-weight: 700; font-size: 0.85rem; cursor: pointer; }
.mb__split { display: grid; grid-template-columns: repeat(auto-fit, minmax(20.5rem, 1fr)); gap: 1rem; align-items: start; }
.mb__list { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.mb__row { position: relative; display: flex; align-items: center; gap: 0.35rem; padding: 0.45rem 0.55rem 0.45rem 0.3rem; border: 1.5px solid #e4ece6; border-radius: 0.85rem; background: #fff; transition: border-color .15s, box-shadow .15s; }
.mb__row:hover { border-color: #cfe3d6; }
.mb__row.is-selected { border-color: #2d7a4f; box-shadow: 0 0 0 3px rgba(45,122,79,.12); background: #fbfefc; }
.mb__row.is-dragging { opacity: .45; }
.mb__row.is-off .mb__text b { color: #8a968e; }
.mb__grip { display: inline-flex; color: #b3bfb7; cursor: grab; flex: none; }
.mb__pick { display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 0; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
.mb__num { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: #e7f4ec; color: #1f7a4a; font-weight: 900; font-size: 0.72rem; }
.mb__row.is-selected .mb__num { background: #2d7a4f; color: #fff; }
.mb__kind { flex: none; padding: 0.3rem !important; }
.mb__thumb { flex: none; width: 2.4rem; height: 1.8rem; border-radius: 0.4rem; overflow: hidden; background: #eef3ef; }
.mb__thumb img { width: 100%; height: 100%; object-fit: cover; }
.mb__text { display: grid; gap: 0.15rem; min-width: 0; flex: 1; }
.mb__text b { font-size: 0.9rem; color: #1a2214; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mb__text b.is-empty { color: #9aa59d; font-weight: 700; }
.mb__text small { font-size: 0.72rem; color: #6a7568; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mb__text em { justify-self: start; white-space: nowrap; font-style: normal; font-size: 0.68rem; font-weight: 800; color: #b45309; background: #fff4dc; border-radius: 999px; padding: 0.05rem 0.45rem; }
.mb__tools { display: none; gap: 0.1rem; flex: none; }
.mb__row:hover .mb__tools, .mb__row.is-selected .mb__tools, .mb__row:focus-within .mb__tools { display: inline-flex; }
.mb__tools button { display: inline-flex; align-items: center; justify-content: center; width: 1.8rem; height: 1.8rem; border-radius: 0.5rem; border: 0; background: none; color: #5d6b62; cursor: pointer; }
.mb__tools button:hover:not(:disabled) { background: #eef5f0; color: #173f2c; }
.mb__tools button.is-danger:hover { background: #fdecea; color: #c0392b; }
.mb__tools button:disabled { opacity: .3; cursor: default; }
.mb__add { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; min-height: 2.6rem; border: 1.5px dashed #b9d8c4; border-radius: 0.85rem; background: #fbfefc; color: #1f7a4a; font-size: 0.85rem; font-weight: 800; cursor: pointer; }
.mb__add:hover { border-color: #2d7a4f; background: #f1f8f3; }
.mb__editor { position: sticky; top: calc(var(--mg-pc-top-nav-h, 52px) + 5.5rem); padding: 0.9rem 1rem 1rem; border: 1.5px solid #cfe3d6; border-radius: 1rem; background: #fbfefc; }
.mb__editor-head { display: flex; align-items: center; gap: 0.45rem; margin: 0 0 0.6rem; font-size: 0.85rem; font-weight: 800; color: #173f2c; }
.mb__editor-head span { display: inline-flex; align-items: center; justify-content: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: #2d7a4f; color: #fff; font-size: 0.72rem; }
.mb__editor-head small { margin-left: auto; font-size: 0.7rem; font-weight: 700; color: #b45309; background: #fff4dc; border-radius: 999px; padding: 0.1rem 0.55rem; }
.mb__editor-head small.is-on { color: #1f7a4a; background: #e7f4ec; }
.mb__tip { margin: 0 0 0.2rem; font-size: 0.72rem; color: #5f6f64; line-height: 1.5; }
.mb__chev { display: none; flex: none; width: 1.1rem; height: 1.1rem; color: #9aa59d; }
/* スマホ：行を押すと全画面の編集が開く。並べかえ・複製・削除はその中で。 */
@media (max-width: 899px) {
  /* 横に流す。中身の幅でまわりを広げないように contain で閉じる。 */
  .mb__kinds { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; contain: inline-size; margin: 0.6rem 0 0.7rem; }
  .mb__kinds > span { flex: none; white-space: nowrap; }
  .mb__kinds::-webkit-scrollbar { display: none; }
  .mb__kinds button { flex: none; }
  .mb__row { padding: 0.6rem 0.6rem 0.6rem 0.55rem; gap: 0.5rem; }
  .mb__grip, .mb__row .mb__tools { display: none !important; }
  .mb__chev { display: inline-flex; }
  .mb__text b { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.35; }
  .mb__add { min-height: 3rem; }
}
.mb-sheet { position: fixed; inset: 0; z-index: 70; display: flex; flex-direction: column; background: #f7faf8; }
.mb-sheet__head { display: flex; align-items: center; gap: 0.4rem; padding: calc(env(safe-area-inset-top, 0px) + 0.5rem) 0.6rem 0.5rem; border-bottom: 1px solid #e4ece6; background: #fff; }
.mb-sheet__head h2 { flex: 1; margin: 0; font-size: 0.95rem; font-weight: 800; color: #173f2c; text-align: center; }
.mb-sheet__head h2 small { margin-left: 0.35rem; font-size: 0.75rem; color: #7b877f; font-weight: 700; }
.mb-sheet__icon { display: inline-flex; align-items: center; justify-content: center; width: 2.5rem; height: 2.5rem; border: 0; border-radius: 999px; background: none; color: #2a3a30; cursor: pointer; }
.mb-sheet__icon:disabled { opacity: .3; }
.mb-sheet__icon svg { width: 1.25rem; height: 1.25rem; }
.mb-sheet__body { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 0.9rem 0.9rem 1.5rem; }
.mb-sheet__body .org-mission__editor, .mb-sheet__body .org-quiz__editor { margin: 0; padding: 0; border: 0; background: none; }
/* 中の欄が横に広がって、画面の外にはみ出さないように */
.mb-sheet__body { overflow-x: hidden; }
.mb-sheet__body .org-store-intro__grid { grid-template-columns: minmax(0, 1fr); }
.mb-sheet__body .org-store-intro__field { min-width: 0; }
.mb-sheet__body .org-mission__editor h3, .mb-sheet__body .org-mission__editor-done, .mb-sheet__body .org-quiz__editor-done { display: none; }
.mb-sheet__foot { display: flex; align-items: center; gap: 0.25rem; padding: 0.55rem 0.7rem calc(env(safe-area-inset-bottom, 0px) + 0.55rem); border-top: 1px solid #e4ece6; background: #fff; }
.mb-sheet__tool { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.1rem; width: 3.1rem; height: 2.9rem; border: 0; border-radius: 0.7rem; background: none; color: #3c4a40; font-size: 0.62rem; font-weight: 700; cursor: pointer; }
.mb-sheet__tool svg { width: 1.1rem; height: 1.1rem; }
.mb-sheet__tool:disabled { opacity: .3; }
.mb-sheet__tool.is-danger { color: #c0392b; }
.mb-sheet__done { flex: 1; min-height: 2.9rem; margin-left: 0.3rem; border: 0; border-radius: 999px; background: #1f7a4a; color: #fff; font-size: 0.95rem; font-weight: 800; cursor: pointer; }
`;

/** PC（900px 以上）か。PC は「左に一覧・右に編集欄」で作る。 */
export function useWideBuilder(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/** つまんで落とした先へ並べかえる（下へ動かすときは落とした行のあと、上へは前）。 */
export function reorderByDrop<T>(list: T[], keyOf: (item: T) => string, from: string, to: string): T[] {
  if (from === to) return list;
  const moving = list.find((item) => keyOf(item) === from);
  if (!moving) return list;
  const rest = list.filter((item) => keyOf(item) !== from);
  const at = rest.findIndex((item) => keyOf(item) === to);
  const fromIndex = list.findIndex((item) => keyOf(item) === from);
  const toIndex = list.findIndex((item) => keyOf(item) === to);
  rest.splice(fromIndex < toIndex ? at + 1 : at, 0, moving);
  return rest;
}

export type ItemBuilderRow = {
  key: string;
  /** 番号の横に出す小さな絵（種類のアイコン・写真など）。 */
  lead?: ReactNode;
  title: string;
  /** 空のときに出す言葉（薄い色）。 */
  emptyTitle: string;
  sub?: string;
  /** まだ足りないもの（オレンジの札）。 */
  todo?: string | null;
  off?: boolean;
  /** 行の右端に足すもの（公開スイッチなど）。 */
  trailing?: ReactNode;
};

/** 左の一覧。行を押すと選び、つまんで並べかえる。 */
export function ItemBuilderList({
  rows,
  selectedKey,
  label,
  onSelect,
  onReorder,
  onDuplicate,
  onRemove,
  canDuplicate = true,
  canRemove = true,
  add,
}: {
  rows: ItemBuilderRow[];
  selectedKey: string | null;
  /** 読み上げ用（例：「問題」）。 */
  label: string;
  onSelect: (key: string) => void;
  onReorder: (from: string, to: string) => void;
  onDuplicate: (key: string) => void;
  onRemove: (key: string) => void;
  canDuplicate?: boolean;
  canRemove?: boolean;
  /** 一覧の下の「足す」ボタン。 */
  add?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  const [dragKey, setDragKey] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: "0.5rem" }}>
      <ol className="mb__list" aria-label={`${label}の一覧`}>
        {rows.map((row, index) => {
          const selected = row.key === selectedKey;
          return (
            <li
              key={row.key}
              draggable
              onDragStart={(event) => {
                setDragKey(row.key);
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(event) => {
                if (dragKey) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragKey) onReorder(dragKey, row.key);
                setDragKey(null);
              }}
              onDragEnd={() => setDragKey(null)}
              className={cn("mb__row", selected && "is-selected", dragKey === row.key && "is-dragging", row.off && "is-off")}
            >
              <span className="mb__grip" aria-hidden title="つまんで動かす">
                <GripVertical className="h-4 w-4" />
              </span>
              <button type="button" className="mb__pick" aria-pressed={selected} onClick={() => onSelect(row.key)}>
                <span className="mb__num">{index + 1}</span>
                {row.lead}
                <span className="mb__text">
                  <b className={cn(!row.title.trim() && "is-empty")}>{row.title.trim() || row.emptyTitle}</b>
                  {row.sub ? <small>{row.sub}</small> : null}
                  {row.todo ? <em>{row.todo}</em> : null}
                </span>
              </button>
              <span className="mb__tools">
                <button type="button" title="複製" aria-label="複製" disabled={!canDuplicate} onClick={() => onDuplicate(row.key)}>
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  title="削除"
                  aria-label="削除"
                  className="is-danger"
                  disabled={!canRemove}
                  onClick={() => onRemove(row.key)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
              {row.trailing}
              <ChevronRight className="mb__chev" aria-hidden />
            </li>
          );
        })}
      </ol>
      {add ? (
        <button type="button" className="mb__add" onClick={add.onClick} disabled={add.disabled}>
          ＋ {add.label}
        </button>
      ) : null}
    </div>
  );
}

/** 右の編集欄。上に番号と見出し。 */
export function ItemBuilderEditor({
  number,
  title,
  badge,
  tip,
  children,
}: {
  number: number;
  title: string;
  badge?: { text: string; on?: boolean } | null;
  tip?: string;
  children: ReactNode;
}) {
  return (
    <div className="mb__editor">
      <p className="mb__editor-head">
        <span>{number}</span>
        {title}
        {badge ? <small className={cn(badge.on && "is-on")}>{badge.text}</small> : null}
      </p>
      {tip ? <p className="mb__tip">{tip}</p> : null}
      {children}
    </div>
  );
}

/**
 * スマホで1件を編集する全画面。上で前後の件へ、下に並べかえ・複製・削除と「できた」を固定する。
 * 作成画面の下の帯より上に出すため、body の直下に置く。
 */
export function ItemEditSheet({
  label,
  index,
  total,
  onIndex,
  onClose,
  onMove,
  onDuplicate,
  onRemove,
  canDuplicate = true,
  canRemove = true,
  children,
}: {
  /** 例：「問題」「ミッション」。 */
  label: string;
  index: number;
  total: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  canDuplicate?: boolean;
  canRemove?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    // うしろの画面がいっしょに動かないようにする。
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="mb-sheet" role="dialog" aria-modal="true" aria-label={`${label}を編集`}>
      {/* 一覧の部品を使わない画面（スタンプラリーなど）からも開けるよう、見た目はここでも読みこむ */}
      <style>{ITEM_BUILDER_CSS}</style>
      <div className="mb-sheet__head">
        <button type="button" className="mb-sheet__icon" aria-label="閉じる" onClick={onClose}>
          <X aria-hidden />
        </button>
        <button type="button" className="mb-sheet__icon" aria-label={`前の${label}`} disabled={index <= 0} onClick={() => onIndex(index - 1)}>
          <ChevronLeft aria-hidden />
        </button>
        <h2>
          {label} {index + 1}
          <small>/ {total}</small>
        </h2>
        <button
          type="button"
          className="mb-sheet__icon"
          aria-label={`次の${label}`}
          disabled={index >= total - 1}
          onClick={() => onIndex(index + 1)}
        >
          <ChevronRight aria-hidden />
        </button>
        <span style={{ width: "2.5rem" }} aria-hidden />
      </div>
      <div className="mb-sheet__body">{children}</div>
      <div className="mb-sheet__foot">
        <button type="button" className="mb-sheet__tool" disabled={index <= 0} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden />
          上へ
        </button>
        <button type="button" className="mb-sheet__tool" disabled={index >= total - 1} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden />
          下へ
        </button>
        <button type="button" className="mb-sheet__tool" disabled={!canDuplicate} onClick={onDuplicate}>
          <Copy aria-hidden />
          複製
        </button>
        <button
          type="button"
          className="mb-sheet__tool is-danger"
          disabled={!canRemove}
          onClick={() => {
            if (window.confirm(`この${label}を削除しますか？`)) onRemove();
          }}
        >
          <Trash2 aria-hidden />
          削除
        </button>
        <button type="button" className="mb-sheet__done" onClick={onClose}>
          できた
        </button>
      </div>
    </div>,
    document.body,
  );
}
