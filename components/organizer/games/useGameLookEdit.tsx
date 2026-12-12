"use client";

import { useCallback, useRef, useState } from "react";
import { GameImageField } from "@/components/organizer/games/GameImageField";
import { GameVideoField } from "@/components/organizer/games/GameVideoField";
import type { GameLookEdit } from "@/components/organizer/games/GamePhonePreview";
import { DEFAULT_GAME_LOOK, type GameLook } from "@/lib/organizer/game-look";

/** これより短い間に続けて変えたものは、元に戻すとき1回分にまとめる（ドラッグ・スライダー）。 */
const LOOK_HISTORY_GROUP_MS = 600;
/** 元に戻せる回数。 */
const LOOK_HISTORY_MAX = 60;

/** 参加画面のアイコンと背景。作成画面で持ち、プレビューの上で変える。保存では body.look に入れる。 */
export function useGameLookEdit(): {
  look: GameLook;
  lookEdit: GameLookEdit;
  /** 下書きを開き直したときに、保存した見た目をそのまま入れる。 */
  setLook: (look: GameLook) => void;
} {
  const [look, setLookState] = useState<GameLook>(DEFAULT_GAME_LOOK);
  // 元に戻す・やり直しのための履歴。続けて変えたもの（ドラッグ中・スライダー）は1回分にまとめる。
  const current = useRef<GameLook>(DEFAULT_GAME_LOOK);
  const past = useRef<GameLook[]>([]);
  const future = useRef<GameLook[]>([]);
  const lastAt = useRef(0);
  /** 元に戻せる回数・やり直せる回数（ボタンを押せるかどうかに使う）。 */
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });
  const sync = useCallback(() => setCounts({ undo: past.current.length, redo: future.current.length }), []);
  const change = useCallback((fn: (prev: GameLook) => GameLook) => {
    const prev = current.current;
    const next = fn(prev);
    if (next === prev) return;
    const now = Date.now();
    if (now - lastAt.current > LOOK_HISTORY_GROUP_MS) {
      past.current = [...past.current.slice(-(LOOK_HISTORY_MAX - 1)), prev];
      future.current = [];
      sync();
    }
    lastAt.current = now;
    current.current = next;
    setLookState(next);
  }, [sync]);
  const jump = useCallback((from: { current: GameLook[] }, to: { current: GameLook[] }) => {
    const target = from.current[from.current.length - 1];
    if (!target) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, current.current];
    lastAt.current = 0;
    current.current = target;
    setLookState(target);
    sync();
  }, [sync]);
  /** 下書きを開き直したとき：履歴は消して、そのまま入れる。 */
  const setLook = useCallback((next: GameLook) => {
    past.current = [];
    future.current = [];
    lastAt.current = 0;
    current.current = next;
    setLookState(next);
    sync();
  }, [sync]);
  return {
    look,
    setLook,
    lookEdit: {
      value: look,
      onChange: (next) => change(() => next),
      update: change,
      history: {
        undo: () => jump(past, future),
        redo: () => jump(future, past),
        canUndo: counts.undo > 0,
        canRedo: counts.redo > 0,
      },
      bgImageField: (
        <GameImageField
          label="背景の写真"
          url={look.bgImageUrl}
          onChange={(bgImageUrl) => change((prev) => ({ ...prev, bgImageUrl }))}
        />
      ),
      videoField: (onUploaded) => (
        <GameVideoField
          label="動画をアップロード"
          url=""
          onChange={(url) => {
            if (url) onUploaded(url);
          }}
        />
      ),
      uploadField: (onUploaded) => (
        <GameImageField
          label="写真をアップロード"
          url=""
          onChange={(url) => {
            if (url) onUploaded(url);
          }}
        />
      ),
    },
  };
}
