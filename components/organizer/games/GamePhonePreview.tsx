"use client";

import { isLongGameDesc } from "@/lib/play/game-desc";
import { PreviewZoom, usePreviewZoom } from "@/components/organizer/games/PreviewZoom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDownToLine, ArrowUpToLine, Award, Bold, Copy, Eye, EyeOff, ImagePlus, Minus, MoreHorizontal, Palette, Plus, Redo2, RotateCcw, Shapes, Sparkles, Trash2, Type, Undo2, Video, X } from "lucide-react";
import { GAME_LOOK_CHARACTERS, GAME_LOOK_THEMES, applyGameLookTheme, lookHasCustomStyle, themeSwatch, type GameLookTheme } from "@/lib/organizer/game-look-themes";
import { PlayLocaleSwitch } from "@/components/play/PlayLocaleSwitch";
import { PlayCheckin } from "@/components/play/PlayCheckin";
import { PlayCoupon } from "@/components/play/PlayCoupon";
import { PlayMission } from "@/components/play/PlayMission";
import { PlayMystery } from "@/components/play/PlayMystery";
import { PlayPhoto } from "@/components/play/PlayPhoto";
import { PlayQuiz } from "@/components/play/PlayQuiz";
import { usePlayCopy } from "@/components/play/usePlayCopy";
import { QuizPreviewEditor, type QuizPreviewEdit } from "@/components/organizer/games/QuizPreviewEditor";
import type { MissionPreviewEdit } from "@/components/play/PlayMission";
import {
  GameLookEditPanel,
  GameLookImagePanel,
  GameLookBlockPanel,
  GameLookTextPanel,
  type GameLookSelection,
} from "@/components/organizer/games/GameLookEditPanel";
import { FloatingPanel } from "@/components/organizer/games/FloatingPanel";
import { StartImagePicker } from "@/components/organizer/games/StartImagePicker";
import { ShapeEditPanel, ShapePicker } from "@/components/organizer/games/ShapeTools";
import {
  START_IMAGE_MAX,
  START_VIDEO_MAX,
  START_SHAPE_DEFAULT_WIDTH,
  START_SHAPE_MAX,
  START_TEXT_MAX,
  type GameShapeKind,
  type GameStartImage,
  type GameStartShape,
  type StartOffset,
} from "@/lib/organizer/game-experience";
import {
  GameLookBackdrop,
  GameLookIconMark,
  GameStartHeader,
  gameLookClass,
  ClearLayer,
  GameSceneBand,
  PlayLookHead,
  gamePlayProgress,
  type GameStartHeaderEdit,
} from "@/components/play/GameLook";
import {
  DEFAULT_EXTRA_TEXT_COLOR,
  DEFAULT_GAME_LOOK,
  FINE_DEFAULT,
  fineIsDefault,
  lookForScreen,
  GAME_LOOK_TEXT_KEYS,
  GAME_LOOK_TEXT_LABEL,
  LOOK_HIDE_KEY,
  type GameLook,
  type GameLookExtraText,
  type GameLookTextStyle,
  type GameLookTextKey,
} from "@/lib/organizer/game-look";
import { publicCheckin, readStoredCheckin } from "@/lib/organizer/checkin-play";
import { sanitizeCheckinSettings } from "@/lib/organizer/checkin";
import { readStoredCoupon } from "@/lib/organizer/coupon-play";
import { sanitizeCouponSettings } from "@/lib/organizer/coupon";
import { publicMission, readStoredMission } from "@/lib/organizer/mission-play";
import { sanitizeMissionSettings } from "@/lib/organizer/mission";
import { publicMystery, readStoredMystery } from "@/lib/organizer/mystery-play";
import { sanitizeMysterySettings } from "@/lib/organizer/mystery";
import { readStoredPhoto } from "@/lib/organizer/photo-play";
import { sanitizePhotoSettings } from "@/lib/organizer/photo";
import { publicQuiz, publicQuizQuestion, readStoredQuiz } from "@/lib/organizer/quiz-play";
import type { PlayProgress } from "@/lib/organizer/play-types";
import { cn } from "@/lib/utils";
import "./wizard-preview.css";

/** iPhone 14/15 の画面（CSS ピクセル）と、枠の太さ。スタンプラリーのプレビューと同じ。 */
const SCREEN_W = 390;
const SCREEN_H = 844;
const BEZEL = 12;
const PHONE_W = SCREEN_W + BEZEL * 2;
const PHONE_H = SCREEN_H + BEZEL * 2;

export type GameLookEdit = {
  value: GameLook;
  onChange: (look: GameLook) => void;
  /** いまの値から作り直す（ドラッグ中など、続けて変えるとき）。 */
  update: (fn: (current: GameLook) => GameLook) => void;
  /** 元に戻す・やり直し。 */
  history?: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
  /** 背景の写真の選択欄。 */
  bgImageField: ReactNode;
  /** アイコンに使う写真のアップロード欄。 */
  uploadField: (onUploaded: (url: string) => void) => ReactNode;
  /** 挿入する動画のアップロード欄。 */
  videoField: (onUploaded: (url: string) => void) => ReactNode;
};

export type GamePreviewKind = "quiz" | "mission" | "photo" | "coupon" | "checkin" | "mystery";
export type GamePreviewView = "start" | "play" | "clear";

/**
 * プレビューで見せる画面。スタンプラリーと同じく、ゲームの特徴ごとに分ける。
 * screen は参加・プレイ中・クリアのどれの見た目か。open は1つを開いたところ、map は地図、correct は正解したところ。
 */
type PreviewTab = { id: string; label: string; screen: GamePreviewView; detail?: "open" | "map" | "correct" };

const START_TAB: PreviewTab = { id: "start", label: "スタート", screen: "start" };
const REWARD_TAB: PreviewTab = { id: "clear", label: "特典", screen: "clear" };

const TABS: Record<GamePreviewKind, PreviewTab[]> = {
  quiz: [
    START_TAB,
    { id: "play", label: "問題", screen: "play" },
    { id: "correct", label: "正解！", screen: "play", detail: "correct" },
    REWARD_TAB,
  ],
  mystery: [
    START_TAB,
    { id: "play", label: "謎の一覧", screen: "play" },
    { id: "map", label: "マップ", screen: "play", detail: "map" },
    { id: "open", label: "謎", screen: "play", detail: "open" },
    REWARD_TAB,
  ],
  mission: [
    START_TAB,
    { id: "play", label: "ミッション一覧", screen: "play" },
    { id: "open", label: "挑戦", screen: "play", detail: "open" },
    REWARD_TAB,
  ],
  photo: [
    START_TAB,
    { id: "play", label: "スポット", screen: "play" },
    { id: "open", label: "撮影", screen: "play", detail: "open" },
    REWARD_TAB,
  ],
  coupon: [
    START_TAB,
    { id: "play", label: "お店", screen: "play" },
    { id: "open", label: "特典", screen: "play", detail: "open" },
    REWARD_TAB,
  ],
  checkin: [
    START_TAB,
    { id: "play", label: "スポット", screen: "play" },
    { id: "open", label: "チェックイン", screen: "play", detail: "open" },
    REWARD_TAB,
  ],
};

/** 開いたところを見せる項目：選んでいる項目（なければ最初）。 */
function pickOpen<T extends { index: number }>(items: T[], focus?: number): number | undefined {
  if (items.length === 0) return undefined;
  return items[Math.min(Math.max(focus ?? 0, 0), items.length - 1)].index;
}

/**
 * 見本の進み具合。プレイ中は focus の手前まで（なければ半分）済み、クリアは全部済み。
 * プレイ中はクリアの数（needed）に届かないところまでにして、クリアの画面にならないようにする。
 */
function sampleDone(total: number, view: GamePreviewView, needed: number, focus?: number): number[] {
  if (view === "start") return [];
  if (view === "clear") return Array.from({ length: total }, (_, index) => index);
  const half = focus != null ? Math.min(Math.max(focus, 0), Math.max(total - 1, 0)) : Math.floor(total / 2);
  const upto = Math.min(half, Math.max(needed - 1, 0));
  return Array.from({ length: upto }, (_, index) => index);
}

/**
 * 好きな順に選べる一覧のゲーム（ミッション・フォト・チェックイン・特典）。
 * 済んだ項目は開けないので、プレイ中はどれも済んでいないことにして、すべての項目の画面を開いて直せるようにする。
 */
function listDone(total: number, view: GamePreviewView, needed: number, focus?: number): number[] {
  return view === "play" ? [] : sampleDone(total, view, needed, focus);
}

type Built = { total: number; meta: string; screen: (progress: PlayProgress | null) => ReactNode; progress: PlayProgress };

const noop = () => undefined;
const TOKEN = "organizer-preview";

/**
 * スタンプラリー以外のゲームの、参加者が実際に見る画面をスマホ枠の中に出す。
 * 保存するときと同じ設定から、参加画面と同じ部品で描く。
 */
/** 参加フォームの入力欄の見た目だけ（入力はできない）。CSS ファイルの反映待ちに左右されないよう、直接指定する。 */
const FAKE_FIELD: CSSProperties = {
  display: "grid",
  gap: "0.3rem",
  fontSize: "0.75rem",
  fontWeight: 700,
  color: "#1a4d32",
};
const FAKE_BOX: CSSProperties = {
  display: "block",
  boxSizing: "border-box",
  width: "100%",
  minHeight: 44,
  border: "1px solid #d5e2d8",
  borderRadius: "0.8rem",
  background: "#fbfdfb",
};
const FAKE_SHOW: CSSProperties = {
  position: "absolute",
  top: "50%",
  right: "0.85rem",
  transform: "translateY(-50%)",
  color: "#2d7a4f",
  fontSize: "0.78rem",
  fontWeight: 700,
};

export function GamePhonePreview({
  kind,
  typeLabel,
  name,
  description,
  settings,
  focus,
  stepView,
  edit,
  look: lookEdit,
  pass,
}: {
  /** 作成画面で「参加パス」のタブを足すとき。選ぶと、届く参加パスの見本を出す。 */
  pass?: { active: boolean; onChange: (active: boolean) => void; node: ReactNode };
  /** 渡すと、プレビューの上で直接書き換えられる（いまはクイズ）。 */
  edit?: {
    onName: (value: string) => void;
    onDescription: (value: string) => void;
    quiz?: QuizPreviewEdit;
    /** ミッション：開いたミッションの名前・達成条件を書き換える。 */
    mission?: MissionPreviewEdit;
  };
  /** 渡すと、プレビューの上で参加画面のアイコンと背景を変えられる。 */
  look?: GameLookEdit;
  kind: GamePreviewKind;
  typeLabel: string;
  name: string;
  description: string;
  /** 保存のときに送る、種類ごとの設定（例：クイズなら body.quiz）。 */
  settings: unknown;
  /** プレイ中に見せる問題・項目の番号。 */
  focus?: number;
  /** 作成中のステップに合わせて見せる画面。 */
  stepView?: GamePreviewView;
}) {
  const copy = usePlayCopy();
  const tabs = TABS[kind];
  const [tabId, setTabId] = useState<string>(stepView ?? "start");
  const tab = tabs.find((item) => item.id === tabId) ?? tabs[0];
  /** 見た目（アイコン・背景・足した部品）の画面。 */
  const view = tab.screen;
  useEffect(() => {
    if (stepView) setTabId(stepView);
  }, [stepView]);
  // 問題・項目を選び直したら、それを見せる（最初の表示では変えない）。クイズは問題の編集、ほかは開いたところ。
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (focus == null || focus === lastFocus.current) return;
    lastFocus.current = focus;
    setTabId(kind !== "quiz" && TABS[kind].some((item) => item.id === "open") ? "open" : "play");
  }, [focus, kind]);

  const built: Built | null = useMemo(() => {
    const base = (total: number, done: number[]): PlayProgress => ({
      nickname: "プレビュー",
      stampedCount: done.length,
      spotCount: total,
      completed: false,
      spots: [],
    });
    if (kind === "quiz") {
      const stored = readStoredQuiz({ quiz: settings });
      if (!stored) return null;
      const total = stored.questions.length;
      const done = sampleDone(total, view, stored.clearCount, focus);
      const completed = done.length >= stored.clearCount;
      // 正解したところは、チェックポイントの問題も着いたあとの中身で見せる。
      const correct = tab.detail === "correct" ? stored.questions.find((item) => !done.includes(item.index)) : undefined;
      const quiz = correct
        ? { ...publicQuiz(stored), questions: stored.questions.map((item) => publicQuizQuestion(item, true)) }
        : publicQuiz(stored);
      return {
        total,
        meta: copy.quizMeta(total, stored.clearCount),
        progress: {
          ...base(total, done),
          completed,
          rewardCode: completed && (stored.couponOn || stored.prizeOn) ? "MG-0000" : undefined,
          quizRank: completed && stored.rankingOn ? 1 : undefined,
          quiz: { needed: stored.clearCount, solved: done, rewards: stored.rewards },
        },
        screen: (progress) =>
          progress ? <PlayQuiz key={tab.id} token={TOKEN} quiz={quiz} progress={progress} onProgress={noop} previewCorrect={correct?.correctIndex} /> : null,
      };
    }
    if (kind === "mission") {
      const clean = sanitizeMissionSettings(settings);
      const stored = clean ? readStoredMission({ mission: clean }) : null;
      if (!clean || !stored) return null;
      const mission = publicMission(stored, clean.publish.hints);
      const total = stored.missions.length;
      const done = listDone(total, view, stored.clearCount, focus);
      const completed = done.length >= stored.clearCount;
      const points = stored.pointsOn
        ? stored.missions.filter((item) => done.includes(item.index)).reduce((sum, item) => sum + item.pointAmount, 0)
        : 0;
      return {
        total,
        meta: copy.missionMeta(total, stored.clearCount),
        progress: {
          ...base(total, done),
          completed,
          rewardPoints: completed && points > 0 ? points : undefined,
          mission: { needed: stored.clearCount, done, rewards: stored.rewards },
        },
        screen: (progress) =>
          progress ? <PlayMission key={`${tab.id}-${tab.detail === "open" ? pickOpen(stored.missions, focus) : ""}`} token={TOKEN} mission={mission} progress={progress} onProgress={noop} previewOpen={tab.detail === "open" ? pickOpen(stored.missions, focus) : undefined} previewEdit={edit?.mission} /> : null,
      };
    }
    if (kind === "photo") {
      const clean = sanitizePhotoSettings(settings);
      const photo = clean ? readStoredPhoto({ photo: clean }) : null;
      if (!photo) return null;
      const total = photo.spots.length;
      const done = listDone(total, view, photo.clearCount, focus);
      const completed = done.length >= photo.clearCount;
      return {
        total,
        meta: copy.photoMeta(total, photo.clearCount),
        progress: {
          ...base(total, done),
          completed,
          rewardPoints: completed && photo.pointAmount > 0 ? photo.pointAmount : undefined,
          rewardCode: done.length >= photo.clearCount && (photo.couponOn || photo.prizeOn) ? "MG-0000" : undefined,
          photo: { needed: photo.clearCount, done, rewards: photo.rewards },
        },
        screen: (progress) =>
          progress ? <PlayPhoto key={`${tab.id}-${tab.detail === "open" ? pickOpen(photo.spots, focus) : ""}`} token={TOKEN} photo={photo} progress={progress} onProgress={noop} previewOpen={tab.detail === "open" ? pickOpen(photo.spots, focus) : undefined} /> : null,
      };
    }
    if (kind === "coupon") {
      const clean = sanitizeCouponSettings(settings);
      const coupon = clean ? readStoredCoupon({ coupon: clean }) : null;
      if (!coupon) return null;
      const total = coupon.stores.length;
      const done = listDone(total, view, coupon.needed, focus);
      const completed = done.length >= coupon.needed;
      return {
        total,
        meta: copy.couponMeta(total, coupon.needed),
        progress: {
          ...base(total, done),
          completed,
          rewardCode: completed && coupon.autoGrant ? "MG-0000" : undefined,
          coupon: { needed: coupon.needed, done, autoGrant: coupon.autoGrant, noStack: coupon.noStack },
        },
        screen: (progress) =>
          progress ? <PlayCoupon key={`${tab.id}-${tab.detail === "open" ? pickOpen(coupon.stores, focus) : ""}`} token={TOKEN} coupon={coupon} progress={progress} onProgress={noop} previewOpen={tab.detail === "open" ? pickOpen(coupon.stores, focus) : undefined} /> : null,
      };
    }
    if (kind === "checkin") {
      const clean = sanitizeCheckinSettings(settings);
      const stored = clean ? readStoredCheckin({ checkin: clean }) : null;
      if (!stored) return null;
      const checkin = publicCheckin(stored);
      const total = stored.spots.length;
      const done = listDone(total, view, stored.needed, focus);
      const completed = done.length >= stored.needed;
      return {
        total,
        meta: copy.checkinMeta(total, stored.needed),
        progress: {
          ...base(total, done),
          completed,
          rewardPoints: completed && stored.pointAmount > 0 ? stored.pointAmount : undefined,
          rewardCode: completed && (stored.couponOn || stored.prizeOn) ? "MG-0000" : undefined,
          quizRank: completed && stored.rankingOn ? 1 : undefined,
          checkin: { needed: stored.needed, done, rewards: stored.rewards },
        },
        screen: (progress) =>
          progress ? <PlayCheckin key={`${tab.id}-${tab.detail === "open" ? pickOpen(stored.spots, focus) : ""}`} token={TOKEN} checkin={checkin} progress={progress} onProgress={noop} previewOpen={tab.detail === "open" ? pickOpen(stored.spots, focus) : undefined} /> : null,
      };
    }
    const clean = sanitizeMysterySettings(settings);
    const stored = clean ? readStoredMystery({ mystery: clean }) : null;
    if (!stored) return null;
    const mystery = publicMystery(stored);
    const total = stored.steps.length;
    const done = sampleDone(total, view, stored.needed, focus);
    // 開いたところは、まだ解いていない謎（選んでいる謎があれば、それ）。
    const openStep = tab.detail === "open" ? stored.steps.find((item) => !done.includes(item.index))?.index : undefined;
    return {
      total,
      meta: copy.mysteryMeta(total, stored.needed),
      progress: {
        ...base(total, done),
        completed: done.length >= stored.needed,
        rewardCode: done.length >= stored.needed && (stored.couponOn || stored.prizeOn) ? "MG-0000" : undefined,
        mystery: { needed: stored.needed, solved: done, rewards: stored.rewards },
      },
      screen: (progress) =>
        progress ? <PlayMystery
            key={tab.id}
            token={TOKEN}
            mystery={mystery}
            progress={progress}
            onProgress={noop}
            previewOpen={openStep}
            previewMap={tab.detail === "map"}
          /> : null,
    };
  }, [kind, settings, view, tab, focus, copy, edit?.mission]);

  // 実機（390×844）の大きさで描き、置き場所に収まるよう縮める。
  const stageRef = useRef<HTMLDivElement>(null);
  const { scale, zoomed, setZoom } = usePreviewZoom(stageRef, PHONE_W, PHONE_H);
  const title = name.trim() || typeLabel;

  const look = {
    ...(lookEdit?.value ?? DEFAULT_GAME_LOOK), extraTexts: lookEdit?.value?.extraTexts ?? [],
    screens: lookEdit?.value?.screens ?? {},
    blocks: lookEdit?.value?.blocks ?? {},
  };
  const lookNow = useRef(look);
  useLayoutEffect(() => {
    lookNow.current = look;
  });
  const [lookSel, setLookSel] = useState<GameLookSelection | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  /** 「挿入」で開く欄（図形か画像）。 */
  const [inserting, setInserting] = useState<"shape" | "image" | "video" | null>(null);
  /** テーマのシートを開いているか・テーマを当てる前の見た目（「元に戻す」用）・いま当てたテーマ */
  const [themeOpen, setThemeOpen] = useState(false);
  const [beforeTheme, setBeforeTheme] = useState<GameLook | null>(null);
  const [themeId, setThemeId] = useState<string | null>(null);
  /** テーマの棚で開いている種類（イベント・季節・ホラー・色と書体・キャラクター） */
  const [themeTab, setThemeTab] = useState<"event" | "season" | "horror" | "color" | "character">("event");
  /** ドラッグで動かす部品のうち、いま選んでいるもの（足した図形は shape:<id>）。 */
  const [activeMove, setActiveMove] = useState<string | null>(null);
  /** 選んだ部品のくわしい設定（パネル）を開いているか。選んだだけのときは小さな道具のバーを出す。 */
  const [detail, setDetail] = useState(false);
  /** 「隠した部品」の一覧（開いているときだけ。名前は開いたときに画面から読む）。 */
  const [hiddenList, setHiddenList] = useState<{ key: string; label: string }[] | null>(null);
  /** ドラッグ中に出す、そろえる線（.wizard-preview__fit の中の位置）。 */
  const [guides, setGuides] = useState<{ left: number; top: number; height: number }[]>([]);
  useEffect(() => {
    if (guides.length === 0) return;
    const clear = () => setGuides([]);
    window.addEventListener("pointerup", clear);
    window.addEventListener("pointercancel", clear);
    return () => {
      window.removeEventListener("pointerup", clear);
      window.removeEventListener("pointercancel", clear);
    };
  }, [guides.length]);
  /** 設定パネルを出す側。選んだものが画面の下半分にあるときは上に出して、隠れないようにする。 */
  const [panelPlace, setPanelPlace] = useState<"top" | "bottom">("bottom");
  useEffect(() => {
    if (!activeMove) return;
    const place = () => {
      const stage = stageRef.current;
      const target =
        stage?.querySelector(`[data-move="${activeMove}"]`) ?? (activeMove === "button" ? stage?.querySelector(".play-dock") : null);
      if (!target) {
        setPanelPlace("bottom");
        return;
      }
      const rect = target.getBoundingClientRect();
      setPanelPlace(rect.top + rect.height / 2 > window.innerHeight / 2 ? "top" : "bottom");
    };
    // 選択の枠が付いてから測る。ドラッグで動かしたあとも測り直す。
    const id = window.requestAnimationFrame(place);
    window.addEventListener("resize", place);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("resize", place);
    };
  }, [activeMove, look.offsets]);
  /** 選んでいる部品の画面上の要素（ポップアップを近くに出すため）。 */
  const getFabAnchor = (name: string) => stageRef.current?.querySelector(`[data-fab="${name}"]`) ?? null;
  const getMoveAnchor = () =>
    stageRef.current?.querySelector(`[data-move="${activeMove}"]`) ??
    (activeMove === "button" ? stageRef.current?.querySelector(".play-dock") : null) ??
    null;
  const selectLook = (next: GameLookSelection | null, move: string | null = null) => {
    setThemeOpen(false);
    setPickingIcon(false);
    setInserting(null);
    setLookSel(next);
    setActiveMove(move);
    setDetail(false);
  };
  // ドラッグ中は何度も呼ばれるので、いつも最新の値に足していく。
  const update = (fn: (current: GameLook) => GameLook) => lookEdit?.update(fn);
  const setOffset = (key: string, offset: StartOffset | null) =>
    update((current) => {
      const offsets = { ...current.offsets };
      if (offset) offsets[key] = offset;
      else delete offsets[key];
      return { ...current, offsets };
    });
  /**
   * ドラッグで動かすとき：画面の真ん中・左右の端に近づいたら吸いつけて、緑の線を出す。
   * 元の場所の近くまで戻したら、元の場所にぴったり戻す。
   */
  const dragOffset = (key: string, next: StartOffset | null) => {
    if (!next) {
      setOffset(key, null);
      return;
    }
    if (Math.abs(next.x) < 0.8 && Math.abs(next.y) < 0.8) {
      setGuides([]);
      setOffset(key, null);
      return;
    }
    const stage = stageRef.current;
    const fit = stage?.querySelector<HTMLElement>(".wizard-preview__fit");
    const el =
      stage?.querySelector<HTMLElement>(`[data-move="${key}"]`) ??
      (key === "button" ? stage?.querySelector<HTMLElement>(".play-dock") : null);
    const card = el?.closest<HTMLElement>(".play-game__card") ?? stage?.querySelector<HTMLElement>(".play-game__card");
    if (!el || !card || !fit) {
      setOffset(key, next);
      return;
    }
    const r = el.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const f = fit.getBoundingClientRect();
    const ratio = c.width / Math.max(1, card.offsetWidth);
    const pad = (parseFloat(getComputedStyle(card).paddingLeft) || 0) * ratio;
    // ドラッグ中は始めたときの関数が呼ばれ続けるので、いつも最新の位置を読む。
    const cur = lookNow.current.offsets[key] ?? { x: 0, y: 0 };
    const dx = ((next.x - cur.x) / 100) * c.width;
    const left = r.left + dx;
    const right = r.right + dx;
    const center = (left + right) / 2;
    const lines: { at: number; diff: number }[] = [
      { at: c.left + c.width / 2, diff: center - (c.left + c.width / 2) },
      { at: c.left + pad, diff: left - (c.left + pad) },
      { at: c.right - pad, diff: right - (c.right - pad) },
    ];
    const hit = lines.filter((line) => Math.abs(line.diff) < SNAP_PX).sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0];
    const x = hit ? next.x - (hit.diff / c.width) * 100 : next.x;
    setGuides(hit ? [{ left: hit.at - f.left, top: c.top - f.top, height: c.height }] : []);
    setOffset(key, { x: Math.round(x * 10) / 10, y: next.y });
  };
  /** 選んだ部品の文字の書式（大きさ・太字など）を少し変える。 */
  const patchFine = (key: string, patch: Partial<GameLookTextStyle>) => {
    if (key.startsWith("extra:")) {
      patchText(key.slice(6), patch);
      return;
    }
    const blank: GameLookTextStyle = { ...FINE_DEFAULT, color: "", bg: "" };
    if (/^p?blk:/.test(key)) {
      update((current) => {
        const blocks = { ...(current.blocks ?? {}) };
        const next: GameLookTextStyle = { ...(blocks[key] ?? blank), ...patch };
        if (next.color || next.bg || !fineIsDefault(next)) blocks[key] = next;
        else delete blocks[key];
        return { ...current, blocks };
      });
      return;
    }
    if ((GAME_LOOK_TEXT_KEYS as readonly string[]).includes(key)) {
      const textKey = key as GameLookTextKey;
      update((current) => {
        const texts = { ...current.texts };
        const next: GameLookTextStyle = { ...(texts[textKey] ?? blank), ...patch };
        if (next.color || next.bg || !fineIsDefault(next)) texts[textKey] = next;
        else delete texts[textKey];
        return { ...current, texts };
      });
    }
  };
  /** 選んだ部品のいまの文字の書式（大きさ・太字を道具のバーに出すため）。 */
  const fineOf = (key: string): GameLookTextStyle | null => {
    const blank: GameLookTextStyle = { ...FINE_DEFAULT, color: "", bg: "" };
    if (key.startsWith("extra:")) return look.extraTexts.find((item) => `extra:${item.id}` === key) ?? null;
    if (/^p?blk:/.test(key)) return look.blocks?.[key] ?? blank;
    if ((GAME_LOOK_TEXT_KEYS as readonly string[]).includes(key)) return look.texts[key as GameLookTextKey] ?? blank;
    return null;
  };
  /** 足したもの（文字・図形・画像）を複製して、少しずらして置く。 */
  function duplicateAdded(key: string) {
    const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    const prefix = kind === "extra" ? "t" : kind === "shape" ? "s" : kind === "img" ? "i" : null;
    if (!prefix) return;
    const copyId = `${prefix}${crypto.randomUUID().slice(0, 8)}`;
    const copyKey = `${kind}:${copyId}`;
    update((current) => {
      const base = current.offsets[key] ?? { x: 0, y: 0 };
      const offsets = { ...current.offsets, [copyKey]: { x: base.x + 4, y: base.y + 3 } };
      const screens = current.screens?.[key] ? { ...current.screens, [copyKey]: current.screens[key] } : current.screens;
      if (kind === "extra") {
        const item = (current.extraTexts ?? []).find((t) => t.id === id);
        if (!item || (current.extraTexts ?? []).length >= START_TEXT_MAX) return current;
        return { ...current, offsets, screens, extraTexts: [...(current.extraTexts ?? []), { ...item, id: copyId }] };
      }
      if (kind === "shape") {
        const item = current.shapes.find((t) => t.id === id);
        if (!item || current.shapes.length >= START_SHAPE_MAX) return current;
        return { ...current, offsets, screens, shapes: [...current.shapes, { ...item, id: copyId }] };
      }
      const item = current.images.find((t) => t.id === id);
      if (!item || current.images.length >= START_IMAGE_MAX) return current;
      if (item.video && current.images.filter((t) => t.video).length >= START_VIDEO_MAX) return current;
      return { ...current, offsets, screens, images: [...current.images, { ...item, id: copyId }] };
    });
    selectLook(null, copyKey);
  }
  /** 足したものを、いちばん前（後ろ）へ。重なったときに上に出るのは、あとに並んでいるもの。 */
  function layerAdded(key: string, front: boolean) {
    const id = key.slice(key.indexOf(":") + 1);
    const move = <T extends { id: string }>(list: T[]): T[] => {
      const item = list.find((t) => t.id === id);
      if (!item) return list;
      const rest = list.filter((t) => t.id !== id);
      return front ? [...rest, item] : [item, ...rest];
    };
    update((current) =>
      key.startsWith("extra:")
        ? { ...current, extraTexts: move(current.extraTexts ?? []) }
        : key.startsWith("shape:")
          ? { ...current, shapes: move(current.shapes) }
          : { ...current, images: move(current.images) },
    );
  }
  const patchShape = (id: string, patch: Partial<GameStartShape>) =>
    update((current) => ({
      ...current,
      shapes: current.shapes.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  /** 足したものを、いま見ている画面に出す（参加の画面は何も書かない）。 */
  const onThisScreen = (screens: GameLook["screens"], key: string): GameLook["screens"] =>
    view === "play" || view === "clear" ? { ...(screens ?? {}), [key]: view } : (screens ?? {});
  function addShape(kind: GameShapeKind) {
    if (look.shapes.length >= START_SHAPE_MAX) return;
    const id = `s${crypto.randomUUID().slice(0, 8)}`;
    update((current) => ({
      ...current,
      shapes: [
        ...current.shapes,
        {
          id,
          kind,
          color: kind === "button" ? "#1f7a4a" : "#ffffff",
          width: START_SHAPE_DEFAULT_WIDTH[kind],
          opacity: 100,
          label: kind === "button" ? "くわしく見る" : "",
          href: "",
        },
      ],
      screens: onThisScreen(current.screens, `shape:${id}`),
    }));
    selectLook(null, `shape:${id}`);
  }
  const patchText = (id: string, patch: Partial<GameLookExtraText>) =>
    update((current) => ({
      ...current,
      extraTexts: (current.extraTexts ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  function addText() {
    if (look.extraTexts.length >= START_TEXT_MAX) return;
    const id = `t${crypto.randomUUID().slice(0, 8)}`;
    // 空だと見えないので、はじめから文字を入れておく（そのまま打つと置き換わる）。
    update((current) => ({
      ...current,
      extraTexts: [...(current.extraTexts ?? []), { ...FINE_DEFAULT, id, text: "テキスト", color: DEFAULT_EXTRA_TEXT_COLOR, bg: "" }],
      screens: onThisScreen(current.screens, `extra:${id}`),
    }));
    selectLook(null, `extra:${id}`);
    // できた入力欄を画面の中に出して、すぐ打てるようにする。
    window.setTimeout(() => {
      const box = stageRef.current?.querySelector<HTMLTextAreaElement>(`[data-move="extra:${id}"] textarea`);
      if (!box) return;
      box.scrollIntoView({ block: "center", inline: "nearest" });
      box.focus({ preventScroll: true });
      box.select();
    }, 80);
  }
  const patchImage = (id: string, patch: Partial<GameStartImage>) =>
    update((current) => ({
      ...current,
      images: current.images.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  function addImage(url: string) {
    if (!url || look.images.length >= START_IMAGE_MAX) return;
    const id = `i${crypto.randomUUID().slice(0, 8)}`;
    update((current) => ({
      ...current,
      images: [...current.images, { id, url, size: "m", round: false }],
      screens: onThisScreen(current.screens, `img:${id}`),
    }));
    selectLook(null, `img:${id}`);
  }
  function addVideo(url: string) {
    if (!url || look.images.length >= START_IMAGE_MAX) return;
    if (look.images.filter((item) => item.video).length >= START_VIDEO_MAX) return;
    const id = `v${crypto.randomUUID().slice(0, 8)}`;
    update((current) => ({
      ...current,
      images: [...current.images, { id, url, size: "l", round: false, video: true }],
      screens: onThisScreen(current.screens, `img:${id}`),
    }));
    selectLook(null, `img:${id}`);
  }
  const selectedImage = activeMove?.startsWith("img:")
    ? (look.images.find((item) => `img:${item.id}` === activeMove) ?? null)
    : null;
  const selectedText = activeMove?.startsWith("extra:")
    ? (look.extraTexts.find((item) => `extra:${item.id}` === activeMove) ?? null)
    : null;
  const selectedShape = activeMove?.startsWith("shape:")
    ? (look.shapes.find((item) => `shape:${item.id}` === activeMove) ?? null)
    : null;
  function deleteAdded(key: string) {
    update((current) => {
      const offsets = { ...current.offsets };
      delete offsets[key];
      return {
        ...current,
        offsets,
        screens: Object.fromEntries(Object.entries(current.screens ?? {}).filter(([k]) => k !== key)),
        shapes: current.shapes.filter((item) => `shape:${item.id}` !== key),
        extraTexts: (current.extraTexts ?? []).filter((item) => `extra:${item.id}` !== key),
        images: current.images.filter((item) => `img:${item.id}` !== key),
      };
    });
    selectLook(null);
  }
  /** その部品を隠せるか（ボタン・入力欄など、ゲームに必要な部品は隠せない）。 */
  function canHide(key: string): boolean {
    if (!LOOK_HIDE_KEY.test(key)) return false;
    if (!/^p?blk:/.test(key)) return true;
    const el = stageRef.current?.querySelector<HTMLElement>(`[data-move="${key}"]`);
    return Boolean(el) && el?.dataset.keep !== "1";
  }
  function hidePart(key: string) {
    if (!canHide(key)) return;
    update((current) => ({ ...current, hidden: Array.from(new Set([...(current.hidden ?? []), key])) }));
    selectLook(null);
  }
  function showPart(key: string | null) {
    update((current) => ({ ...current, hidden: key ? (current.hidden ?? []).filter((k) => k !== key) : [] }));
    setHiddenList((list) => (key && list ? list.filter((item) => item.key !== key) : null));
  }
  /** 隠した部品の名前。文字の部品は決まった名前、画面の中身は書いてある文字から作る。 */
  function hiddenLabel(key: string): string {
    if (key === "icon") return "アイコン";
    if ((GAME_LOOK_TEXT_KEYS as readonly string[]).includes(key)) return GAME_LOOK_TEXT_LABEL[key as GameLookTextKey];
    const text = (stageRef.current?.querySelector(`[data-move="${key}"]`)?.textContent ?? "").replace(/\s+/g, " ").trim();
    const where = key.startsWith("blk:") ? "クリア画面" : "プレイ中の画面";
    return text ? `${where}：${text.length > 18 ? `${text.slice(0, 18)}…` : text}` : `${where}の部品`;
  }
  // キーボード：⌘Z で元に戻す・⌘⇧Z でやり直し・矢印で少しずつ動かす・Delete で消す・Esc で選ぶのをやめる。
  const keyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  const onKeyNow = (event: KeyboardEvent) => {
    if (!lookEdit) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (!stageRef.current?.isConnected || stageRef.current.offsetParent === null) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && (key === "z" || key === "y")) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) lookEdit.history?.redo();
      else lookEdit.history?.undo();
      return;
    }
    if (!activeMove || mod) return;
    const step = event.shiftKey ? 2.5 : 0.3;
    const delta: Record<string, [number, number]> = {
      arrowleft: [-step, 0],
      arrowright: [step, 0],
      arrowup: [0, -step],
      arrowdown: [0, step],
    };
    if (delta[key]) {
      event.preventDefault();
      const [dx, dy] = delta[key];
      const cur = look.offsets[activeMove] ?? { x: 0, y: 0 };
      setOffset(activeMove, { x: Math.round((cur.x + dx) * 10) / 10, y: Math.round((cur.y + dy) * 10) / 10 });
      return;
    }
    if ((key === "delete" || key === "backspace") && isAddedKey(activeMove)) {
      event.preventDefault();
      deleteAdded(activeMove);
      return;
    }
    // もともとある部品は、消さずに隠す（「隠した部品」から戻せる）。
    if ((key === "delete" || key === "backspace") && canHide(activeMove)) {
      event.preventDefault();
      hidePart(activeMove);
      return;
    }
    if (key === "escape") selectLook(null);
  };
  useLayoutEffect(() => {
    keyRef.current = onKeyNow;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const headerEdit: GameStartHeaderEdit | undefined = lookEdit
    ? {
        active: activeMove,
        onMove: dragOffset,
        onSelect: (key) =>
          key.startsWith("shape:") || key.startsWith("img:") || key.startsWith("extra:")
            ? selectLook(null, key)
            : selectLook(key === "icon" ? "icon" : "text", key),
        onResize: (key, width) =>
          key.startsWith("img:") ? patchImage(key.slice(4), { width }) : patchShape(key.slice(6), { width }),
        onShapeLabel: (id, label) => patchShape(id, { label }),
        onExtraText: (id, text) => patchText(id, { text }),
        onDelete: deleteAdded,
      }
    : undefined;
  const icon = lookEdit ? (
    <button
      type="button"
      className={cn("look-edit__icon is-editable", lookSel === "icon" && "is-on")}
      aria-label="アイコンを変える"
      onClick={() => selectLook("icon", "icon")}
    >
      <GameLookIconMark look={look} />
    </button>
  ) : (
    <GameLookIconMark look={look} />
  );
  const mainClass = cn("play-game", gameLookClass(look));

  return (
    <div className={cn("wizard-preview game-phone", edit && "is-editing", lookEdit && "has-look-edit")}>
      <div className="wizard-preview__views" role="tablist" aria-label="プレビューする画面">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={!pass?.active && tab.id === item.id}
            onClick={() => {
              pass?.onChange(false);
              selectLook(null);
              setTabId(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
        {pass ? (
          <button type="button" role="tab" aria-selected={pass.active} onClick={() => pass.onChange(true)}>
            参加パス
          </button>
        ) : null}
      </div>
      {pass?.active ? (
        <div className="wizard-preview__pass">{pass.node}</div>
      ) : (
        <>
      {edit && view !== "clear" ? (
        <p className="wizard-preview__edit-hint">
          {edit.mission && view === "play"
            ? "文字は押してそのまま書きかえ・ダブルクリックで色や大きさ"
            : "文字はタップして、そのまま書き換えられます"}
        </p>
      ) : lookEdit ? (
        <p className="wizard-preview__edit-hint">
          {view === "start"
            ? "上の帯・アイコン・背景はタップして変えられます"
            : view === "clear"
              ? "「おめでとう！」「クリア！」の言葉や色、真ん中の絵もタップで変えられます"
              : "部品はタップで選び、押したままドラッグで動かせます"}
        </p>
      ) : null}
      {lookEdit?.history ? (
        <div className="wizard-preview__history">
          <button type="button" onClick={lookEdit.history.undo} disabled={!lookEdit.history.canUndo} title="元に戻す（⌘Z）">
            <Undo2 aria-hidden />
            元に戻す
          </button>
          <button type="button" onClick={lookEdit.history.redo} disabled={!lookEdit.history.canRedo} title="やり直し（⌘⇧Z）">
            <Redo2 aria-hidden />
            やり直し
          </button>
          {(look.hidden ?? []).length > 0 ? (
            <div className="wizard-preview__hidden">
              <button
                type="button"
                aria-expanded={Boolean(hiddenList)}
                onClick={() =>
                  setHiddenList((open) => (open ? null : (look.hidden ?? []).map((key) => ({ key, label: hiddenLabel(key) }))))
                }
              >
                <EyeOff aria-hidden />
                隠した部品（{(look.hidden ?? []).length}）
              </button>
              {hiddenList ? (
                <div className="wizard-preview__hidden-list" role="dialog" aria-label="隠した部品">
                  <p>押すと、もとの場所に戻ります</p>
                  {hiddenList.map((item) => (
                    <button key={item.key} type="button" onClick={() => showPart(item.key)}>
                      <Eye aria-hidden />
                      <span>{item.label}</span>
                    </button>
                  ))}
                  {hiddenList.length > 1 ? (
                    <button type="button" className="is-all" onClick={() => showPart(null)}>
                      ぜんぶ戻す
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <PreviewZoom scale={scale} zoomed={zoomed} setZoom={setZoom} />
      <div ref={stageRef} className={cn("wizard-preview__stage", zoomed && "is-actual")}>
        <div className="wizard-preview__fit" style={{ width: PHONE_W * scale, height: PHONE_H * scale }}>
          {guides.map((guide, index) => (
            <span
              key={index}
              className="wizard-preview__guide"
              style={{ left: guide.left, top: guide.top, height: guide.height }}
              aria-hidden
            />
          ))}
          {lookEdit ? (
            <div className="wizard-preview__adds">
              {/* テーマ：押すだけで、背景の色と見出しの書体などをまとめて変える */}
              <button
                type="button"
                className="wizard-preview__add"
                data-fab="theme"
                onClick={() => {
                  selectLook(null);
                  setThemeOpen(true);
                }}
              >
                <Sparkles aria-hidden />
                テーマ
              </button>
              <button type="button" className="wizard-preview__add" data-fab="icon" onClick={() => selectLook("icon", "icon")}>
                <Award aria-hidden />
                アイコン
              </button>
              <button
                type="button"
                className="wizard-preview__add"
                data-fab="insert"
                disabled={look.shapes.length >= START_SHAPE_MAX && look.images.length >= START_IMAGE_MAX}
                onClick={() => {
                  selectLook(null);
                  setInserting(look.shapes.length >= START_SHAPE_MAX ? "image" : "shape");
                }}
              >
                <Plus aria-hidden />
                挿入
              </button>
              <button type="button" className="wizard-preview__add" data-fab="background" onClick={() => selectLook("background")}>
                <Palette aria-hidden />
                背景
              </button>
            </div>
          ) : null}
          <div
            className="wizard-preview__phone"
            style={{ width: PHONE_W, height: PHONE_H, padding: BEZEL, transform: `scale(${scale})` }}
          >
            <div className="wizard-preview__screen" style={{ ["--preview-scale" as string]: String(scale) }}>
              <div
                className="play-game-shell"
                onClick={(event) => {
                  // 何もないところ（背景・カードの余白）をタップしたら、背景を選ぶ。
                  const target = event.target as HTMLElement;
                  if (
                    lookEdit &&
                    target.matches(".play-look-bg, .play-game, .play-game__card, .play-look-head, .play-look-head > .rally-move")
                  ) {
                    selectLook("background");
                  }
                }}
              >
                <PlayLocaleSwitch />
                {tab.id === "play" && edit?.quiz ? (
                  <main className={cn(mainClass, "play-game--scene")}>
                    <GameLookBackdrop look={look} />
                    {built ? <GameSceneBand look={look} scene="play" progress={gamePlayProgress(built.progress)} /> : null}
                    <div className="play-game__card">
                      <PlayLookHead
                        look={look}
                        screen="play"
                        edit={headerEdit}
                        kicker={<p className="play-game__kicker">{copy.msg(typeLabel)}</p>}
                        title={<h1>{title}</h1>}
                        meta={<p className="play-game__meta">プレビュー</p>}
                      />
                      <QuizPreviewEditor edit={edit.quiz} />
                    </div>
                  </main>
                ) : view === "start" || !built ? (
                  <main className={cn(mainClass, "play-game--scene")}>
                    <GameLookBackdrop look={look} />
                    <GameSceneBand
                      look={look}
                      scene="start"
                      onSelectBand={lookEdit ? () => selectLook("band") : undefined}
                    />
                    <div className="play-game__card">
                      <GameStartHeader
                        look={lookForScreen(look, "start")}
                        edit={headerEdit}
                        parts={{
                          icon,
                          kicker: <p className="play-game__kicker">{typeLabel}</p>,
                          title: edit ? (
                            <h1>
                              <textarea
                                className="quiz-edit__text quiz-edit__title"
                                value={name}
                                placeholder={typeLabel}
                                aria-label="ゲーム名"
                                maxLength={80}
                                rows={1}
                                onChange={(event) => edit.onName(event.target.value)}
                              />
                            </h1>
                          ) : (
                            <h1>{title}</h1>
                          ),
                          desc: edit ? (
                            <p className="play-game__desc">
                              <textarea
                                className="quiz-edit__text"
                                value={description}
                                placeholder="説明文を入力"
                                aria-label="説明文"
                                maxLength={200}
                                rows={2}
                                onChange={(event) => edit.onDescription(event.target.value)}
                              />
                            </p>
                          ) : description.trim() ? (
                            <p className={`play-game__desc${isLongGameDesc(description) ? " play-game__desc--long" : ""}`}>{description.trim()}</p>
                          ) : null,
                          meta: <p className="play-game__meta">{built ? built.meta : copy.spotsPreparing}</p>,
                        }}
                        renderForm={({ fields, dock }) => (
                          // プレビューでは参加しないので、本物の入力欄は置かない（パスワードの候補などが出ないように）。
                          <div className="play-join">
                            {fields(
                              <>
                                <p className="play-join__lead">{copy.joinWithWords}</p>
                                <div style={FAKE_FIELD}>
                                  {copy.nickname}
                                  <span style={FAKE_BOX} aria-hidden />
                                </div>
                                <div style={FAKE_FIELD}>
                                  {copy.passphrase}
                                  <span style={{ position: "relative", display: "block" }}>
                                    <span style={FAKE_BOX} aria-hidden />
                                    <span style={FAKE_SHOW} aria-hidden>
                                      {copy.showSecret}
                                    </span>
                                  </span>
                                </div>
                              </>,
                            )}
                            <div className={dock.className} style={dock.style} onPointerDown={dock.onPointerDown}>
                              {/* 編集中は、ボタンを押したままドラッグで動かせる。 */}
                              <button
                                type="button"
                                className="play-dock__go is-editable"
                                onClick={() => lookEdit && selectLook("text", "button")}
                              >
                                {copy.join}
                              </button>
                            </div>
                          </div>
                        )}
                      />
                    </div>
                  </main>
                ) : (
                  <main className={cn(mainClass, "play-game--scene")}>
                    <GameLookBackdrop look={look} />
                    {view === "clear" ? (
                      <GameSceneBand
                        look={look}
                        scene="clear"
                        edit={
                          lookEdit
                            ? {
                                selected: activeMove,
                                onSelect: (key) => selectLook(key === "trophy" ? "clearIcon" : "text", key),
                                onWords: (key, value) =>
                                  update((current) => ({
                                    ...current,
                                    clearWords: { ...(current.clearWords ?? { congrats: "", title: "" }), [key]: value },
                                  })),
                              }
                            : undefined
                        }
                      />
                    ) : (
                      <GameSceneBand look={look} scene="play" progress={gamePlayProgress(built.progress)} />
                    )}
                    <div className="play-game__card">
                      <PlayLookHead
                        look={look}
                        screen={view === "clear" ? "clear" : "play"}
                        edit={headerEdit}
                        kicker={<p className="play-game__kicker">{copy.msg(typeLabel)}</p>}
                        title={<h1>{title}</h1>}
                        meta={<p className="play-game__meta">{built.progress.nickname}</p>}
                      />
                      <ClearLayer
                        look={look}
                        enabled
                        screen={view === "clear" ? "clear" : "play"}
                        edit={
                          lookEdit
                            ? { active: activeMove, onSelect: (key) => selectLook(null, key), onMove: dragOffset }
                            : undefined
                        }
                      >
                        {built.screen(built.progress)}
                      </ClearLayer>
                    </div>
                  </main>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {lookEdit && lookSel && !pickingIcon && (lookSel !== "text" || detail) ? (
        <FloatingPanel
          anchorKey={lookSel === "background" ? "background" : lookSel === "band" ? "band" : (activeMove ?? "")}
          getAnchor={
            lookSel === "background"
              ? () => getFabAnchor("background")
              : lookSel === "band"
                ? () => stageRef.current?.querySelector(".game-scene--start") ?? null
                : getMoveAnchor
          }
        >
          <GameLookEditPanel
            selection={lookSel}
            look={look}
            onLook={lookEdit.onChange}
            textKey={
              lookSel === "text" && (GAME_LOOK_TEXT_KEYS as readonly string[]).includes(activeMove ?? "")
                ? (activeMove as GameLookTextKey)
                : null
            }
            partLabel={activeMove === "form" ? "入力欄" : activeMove === "button" ? "参加ボタン" : undefined}
            moved={activeMove ? Boolean(look.offsets[activeMove]) : false}
            onResetPosition={() => activeMove && setOffset(activeMove, null)}
            onPickImage={() => setPickingIcon(true)}
            bgImageField={lookEdit.bgImageField}
            onClose={() => selectLook(null)}
          />
          </FloatingPanel>
      ) : null}
      {lookEdit && selectedShape && !inserting && detail ? (
        <div className="wizard-preview__toolbar" data-place={panelPlace}>
          <ShapeEditPanel
            key={selectedShape.id}
            shape={selectedShape}
            onChange={(patch) => patchShape(selectedShape.id, patch)}
            onDelete={() => {
              const key = `shape:${selectedShape.id}`;
              update((current) => {
                const offsets = { ...current.offsets };
                delete offsets[key];
                return { ...current, offsets, shapes: current.shapes.filter((item) => item.id !== selectedShape.id) };
              });
              selectLook(null);
            }}
            onClose={() => selectLook(null)}
          />
        </div>
      ) : null}
      {lookEdit && themeOpen ? (
        <FloatingPanel anchorKey="theme" getAnchor={() => getFabAnchor("theme")}>
          <div className="edit-panel theme-shelf" role="dialog" aria-label="テーマ">
            {/* 見出しは上に固定：元に戻す・決定がいつでも押せる */}
            <div className="theme-shelf__head">
              <b>テーマ</b>
              {beforeTheme ? (
                <button
                  type="button"
                  className="theme-shelf__undo"
                  onClick={() => {
                    lookEdit.onChange(beforeTheme);
                    setBeforeTheme(null);
                    setThemeId(null);
                  }}
                >
                  <Undo2 className="h-4 w-4" aria-hidden />
                  元に戻す
                </button>
              ) : null}
              {/* ほかの設定と同じく右上の×で閉じる（当てたテーマはそのまま） */}
              <button type="button" className="theme-shelf__close" onClick={() => setThemeOpen(false)} aria-label="閉じる">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="theme-shelf__tabs" role="tablist" aria-label="テーマの種類">
              {(
                [
                  ["event", "イベント"],
                  ["season", "季節"],
                  ["horror", "ホラー"],
                  ["color", "色と書体"],
                  ["character", "キャラクター"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={themeTab === key}
                  className={themeTab === key ? "is-on" : undefined}
                  onClick={() => setThemeTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {themeTab === "character" ? (
              <div className="theme-shelf__row">
              {GAME_LOOK_CHARACTERS.map((c) => {
                const on = (lookEdit.value.iconImageUrl || "") === c.url;
                return (
                  <button
                    key={c.url || "none"}
                    type="button"
                    aria-pressed={on}
                    onClick={() => lookEdit.onChange({ ...lookEdit.value, iconImageUrl: c.url })}
                    style={{ flexShrink: 0, width: "4.4rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.25rem", padding: "0.4rem 0.2rem", borderRadius: "0.9rem", border: on ? "2px solid #173f2c" : "1px solid #e6e2d6", background: "#fff", cursor: "pointer" }}
                  >
                    <span style={{ width: "2.8rem", height: "2.8rem", borderRadius: "999px", background: "#f4f1e8", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }} aria-hidden>
                      {c.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                      ) : (
                        <Award className="h-5 w-5" style={{ color: "#173f2c" }} />
                      )}
                    </span>
                    <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#173f2c", whiteSpace: "nowrap" }}>{c.label}</span>
                  </button>
                );
              })}
              </div>
            ) : (
              <div className="theme-shelf__row">
              {GAME_LOOK_THEMES.filter((theme) => theme.group === themeTab).map((theme: GameLookTheme) => {
                const on = themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      const current = lookEdit.value;
                      // 自分で変えた色や書体があるときは、変える前に確かめる（はじめて当てるときだけ）
                      if (!beforeTheme && lookHasCustomStyle(current) && !window.confirm("いまの色や文字の設定を、テーマの見た目に変えますか？")) return;
                      if (!beforeTheme) setBeforeTheme(current);
                      setThemeId(theme.id);
                      lookEdit.onChange(applyGameLookTheme(current, theme));
                    }}
                    aria-pressed={on}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "stretch",
                      flexShrink: 0,
                      width: "8.4rem",
                      overflow: "hidden",
                      padding: 0,
                      borderRadius: "0.9rem",
                      border: on ? "2px solid #173f2c" : "1px solid #e6e2d6",
                      background: "#fff",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        alignSelf: "stretch",
                        width: "100%",
                        height: "3rem",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        background: themeSwatch(theme),
                        color: theme.bgTheme && theme.bgTheme !== "cream" ? "#fff" : "#1f2a24",
                        fontSize: "1rem",
                        fontWeight: theme.title.bold ? 900 : 700,
                        fontFamily:
                          theme.title.font === "serif"
                            ? '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif'
                            : theme.title.font === "round"
                              ? '"Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif'
                              : '"Hiragino Sans", "Noto Sans JP", sans-serif',
                        letterSpacing: theme.title.spacing ? `${theme.title.spacing / 100}em` : undefined,
                        textShadow: theme.title.glow ? `0 0 10px ${theme.title.glow}` : undefined,
                      }}
                      aria-hidden
                    >
                      まちあるき
                    </span>
                    <span style={{ padding: "0.4rem 0.55rem 0.5rem" }}>
                      <span style={{ display: "block", fontSize: "0.85rem", fontWeight: 800, color: "#173f2c" }}>{theme.label}</span>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#7b877f" }}>{theme.note}</span>
                    </span>
                  </button>
                );
              })}
              </div>
            )}
            <p className="theme-shelf__hint">押すとすぐ上に反映されます。横にスワイプでほかも見られます。</p>
          </div>
        </FloatingPanel>
      ) : null}
      {lookEdit && inserting ? (
        <FloatingPanel anchorKey="insert" getAnchor={() => getFabAnchor("insert")}>
          <div className="look-insert" style={{ padding: "0 0.5rem 0.5rem" }}>
          <div className="look-insert__tabs" role="tablist" aria-label="挿入するもの">
            {(
              [
                ["shape", "図形", Shapes],
                ["image", "画像", ImagePlus],
                ["video", "動画", Video],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={inserting === id}
                className={cn(inserting === id && "is-on")}
                onClick={() => setInserting(id)}
              >
                <Icon aria-hidden />
                {label}
              </button>
            ))}
            <button type="button" onClick={addText} disabled={look.extraTexts.length >= START_TEXT_MAX}>
              <Type aria-hidden />
              テキスト
            </button>
          </div>
          {inserting === "shape" ? (
            <ShapePicker onPick={addShape} onClose={() => setInserting(null)} />
          ) : inserting === "video" ? (
            <div className="edit-panel" style={{ display: "grid", gap: "0.4rem" }}>
              {lookEdit.videoField(addVideo)}
              <p className="edit-panel__note edit-panel__note--show">
                {look.images.filter((item) => item.video).length >= START_VIDEO_MAX
                  ? `動画は${START_VIDEO_MAX}つまで入れられます`
                  : "MP4・WEBM・MOV、20MBまで。入れると、くり返し再生されます"}
              </p>
            </div>
          ) : (
            <StartImagePicker
              onPick={addImage}
              onClose={() => setInserting(null)}
              uploadField={lookEdit.uploadField(addImage)}
            />
          )}
          </div>
        </FloatingPanel>
      ) : null}
      {lookEdit && activeMove && /^p?blk:/.test(activeMove) && !inserting && detail ? (
        <FloatingPanel anchorKey={activeMove} getAnchor={getMoveAnchor}>
          <GameLookBlockPanel
            style={look.blocks?.[activeMove] ?? { ...FINE_DEFAULT, color: "", bg: "" }}
            moved={Boolean(look.offsets[activeMove])}
            onChange={(patch) =>
              update((current) => {
                const blocks = { ...(current.blocks ?? {}) };
                const base: GameLookTextStyle = blocks[activeMove] ?? { ...FINE_DEFAULT, color: "", bg: "" };
                const next: GameLookTextStyle = { ...base, ...patch };
                if (next.color || next.bg || !fineIsDefault(next)) blocks[activeMove] = next;
                else delete blocks[activeMove];
                return { ...current, blocks };
              })
            }
            onResetPosition={() => setOffset(activeMove, null)}
            onClose={() => selectLook(null)}
          />
        </FloatingPanel>
      ) : null}
      {lookEdit && selectedText && !inserting && detail ? (
        <FloatingPanel anchorKey={`extra:${selectedText.id}`} getAnchor={getMoveAnchor}>
          <GameLookTextPanel
            key={selectedText.id}
            item={selectedText}
            onChange={(patch) => patchText(selectedText.id, patch)}
            onDelete={() => deleteAdded(`extra:${selectedText.id}`)}
            onClose={() => selectLook(null)}
          />
        </FloatingPanel>
      ) : null}
      {lookEdit && selectedImage && !inserting && detail ? (
        <div className="wizard-preview__toolbar" data-place={panelPlace}>
          <GameLookImagePanel
            key={selectedImage.id}
            image={selectedImage}
            onChange={(patch) => patchImage(selectedImage.id, patch)}
            onDelete={() => {
              const key = `img:${selectedImage.id}`;
              update((current) => {
                const offsets = { ...current.offsets };
                delete offsets[key];
                return { ...current, offsets, images: current.images.filter((item) => item.id !== selectedImage.id) };
              });
              selectLook(null);
            }}
            onClose={() => selectLook(null)}
          />
        </div>
      ) : null}
      {lookEdit && activeMove && !detail && !inserting && !themeOpen && !pickingIcon && (lookSel === null || lookSel === "text") ? (
        <PartToolbar
          anchorKey={activeMove}
          getAnchor={getMoveAnchor}
          fine={fineOf(activeMove)}
          added={isAddedKey(activeMove)}
          moved={Boolean(look.offsets[activeMove])}
          onFine={(patch) => patchFine(activeMove, patch)}
          onDetail={() => setDetail(true)}
          onDuplicate={() => duplicateAdded(activeMove)}
          onLayer={(front) => layerAdded(activeMove, front)}
          onResetPosition={() => setOffset(activeMove, null)}
          onDelete={() => deleteAdded(activeMove)}
          hideable={LOOK_HIDE_KEY.test(activeMove)}
          onHide={() => hidePart(activeMove)}
          onClose={() => selectLook(null)}
        />
      ) : null}
      {lookEdit && pickingIcon ? (
        <div className="wizard-preview__toolbar" data-place="bottom">
          <StartImagePicker
            onPick={(url) => {
              lookEdit.onChange({ ...look, iconImageUrl: url });
              setPickingIcon(false);
            }}
            onClose={() => setPickingIcon(false)}
            uploadField={lookEdit.uploadField((url) => {
              lookEdit.onChange({ ...look, iconImageUrl: url });
              setPickingIcon(false);
            })}
          />
        </div>
      ) : null}
      {!built && !edit?.quiz ? <p className="wizard-preview__note">内容を入れると、ほかの画面も見られます。</p> : null}
        </>
      )}
    </div>
  );
}

/** ドラッグで吸いつく近さ（画面上の px）。 */
const SNAP_PX = 7;

/** 足したもの（文字・図形・画像）か。足したものは複製・重なりの順番・削除ができる。 */
function isAddedKey(key: string): boolean {
  return key.startsWith("extra:") || key.startsWith("shape:") || key.startsWith("img:");
}

/**
 * 選んだ部品のすぐ上に出す、小さな道具のバー。よく使う操作だけ並べ、細かい設定は「…」で開く。
 * 部品を動かしても付いてくるように、毎フレーム場所を測り直す。
 */
function PartToolbar({
  anchorKey,
  getAnchor,
  fine,
  added,
  moved,
  onFine,
  onDetail,
  onDuplicate,
  onLayer,
  onResetPosition,
  onDelete,
  hideable,
  onHide,
  onClose,
}: {
  anchorKey: string;
  getAnchor: () => Element | null;
  fine: GameLookTextStyle | null;
  added: boolean;
  moved: boolean;
  onFine: (patch: Partial<GameLookTextStyle>) => void;
  onDetail: () => void;
  onDuplicate: () => void;
  onLayer: (front: boolean) => void;
  onResetPosition: () => void;
  onDelete: () => void;
  /** もともとある部品で、隠せる種類か（ボタンなど必要な部品かは、画面の印 data-keep で見る）。 */
  hideable: boolean;
  onHide: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [required, setRequired] = useState(false);
  const requiredRef = useRef(false);
  const getRef = useRef(getAnchor);
  useLayoutEffect(() => {
    getRef.current = getAnchor;
  });
  useEffect(() => {
    let frame = 0;
    const place = () => {
      const box = ref.current;
      const anchor = getRef.current()?.getBoundingClientRect();
      const keep = (getRef.current() as HTMLElement | null)?.dataset?.keep === "1";
      if (keep !== requiredRef.current) {
        requiredRef.current = keep;
        setRequired(keep);
      }
      if (box && anchor) {
        const width = box.offsetWidth;
        const height = box.offsetHeight;
        let top = anchor.top - height - 10;
        if (top < 64) top = anchor.bottom + 10;
        const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - width / 2), window.innerWidth - width - 8);
        box.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        box.style.visibility = "visible";
      } else if (box) {
        box.style.visibility = "hidden";
      }
      frame = window.requestAnimationFrame(place);
    };
    frame = window.requestAnimationFrame(place);
    return () => window.cancelAnimationFrame(frame);
  }, [anchorKey]);
  const scale = fine?.scale ?? 100;
  return (
    <div ref={ref} className="part-bar" role="toolbar" aria-label="選んだ部品の操作" style={{ visibility: "hidden" }}>
      {fine ? (
        <>
          <button type="button" title="小さく" aria-label="小さく" disabled={scale <= 40} onClick={() => onFine({ scale: Math.max(40, scale - 10) })}>
            <Minus aria-hidden />
          </button>
          <span className="part-bar__value">{scale}%</span>
          <button type="button" title="大きく" aria-label="大きく" disabled={scale >= 300} onClick={() => onFine({ scale: Math.min(300, scale + 10) })}>
            <Plus aria-hidden />
          </button>
          <button
            type="button"
            title="太字"
            aria-label="太字"
            aria-pressed={fine.bold}
            className={cn(fine.bold && "is-on")}
            onClick={() => onFine({ bold: !fine.bold })}
          >
            <Bold aria-hidden />
          </button>
          <span className="part-bar__sep" aria-hidden />
        </>
      ) : null}
      <button type="button" className="part-bar__text" onClick={onDetail} title="色・書体・効果など">
        <Palette aria-hidden />
        色・設定
      </button>
      {added ? (
        <>
          <span className="part-bar__sep" aria-hidden />
          <button type="button" title="複製" aria-label="複製" onClick={onDuplicate}>
            <Copy aria-hidden />
          </button>
          <button type="button" title="いちばん前へ" aria-label="いちばん前へ" onClick={() => onLayer(true)}>
            <ArrowUpToLine aria-hidden />
          </button>
          <button type="button" title="いちばん後ろへ" aria-label="いちばん後ろへ" onClick={() => onLayer(false)}>
            <ArrowDownToLine aria-hidden />
          </button>
        </>
      ) : null}
      {moved ? (
        <button type="button" title="位置を元に戻す" aria-label="位置を元に戻す" onClick={onResetPosition}>
          <RotateCcw aria-hidden />
        </button>
      ) : null}
      {added ? (
        <button type="button" className="part-bar__danger" title="削除（Delete）" aria-label="削除" onClick={onDelete}>
          <Trash2 aria-hidden />
        </button>
      ) : null}
      {hideable ? (
        <button
          type="button"
          className="part-bar__text"
          disabled={required}
          title={required ? "ゲームに必要な部品なので隠せません" : "隠す（Delete）・上の「隠した部品」から戻せます"}
          onClick={onHide}
        >
          <EyeOff aria-hidden />
          隠す
        </button>
      ) : null}
      <span className="part-bar__sep" aria-hidden />
      <button type="button" title="くわしい設定" aria-label="くわしい設定" onClick={onDetail}>
        <MoreHorizontal aria-hidden />
      </button>
      <button type="button" title="閉じる（Esc）" aria-label="閉じる" onClick={onClose}>
        <X aria-hidden />
      </button>
    </div>
  );
}
