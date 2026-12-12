"use client";

import { useGameBasicsCarry } from "@/components/organizer/games/GamePlayStyleSwitch";
import { POINTS_NEED_EVENT_HINT, POINTS_NEED_EVENT_MESSAGE } from "@/lib/organizer/points-need-event";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ticket,
  Camera,
  CircleHelp,
  Copy,
  Flag,
  ChevronDown,
  ChevronUp,
  Gift,
  KeyRound,
  MapPin,
  Pencil,
  PenLine,
  Plus,
  Rocket,
  Sparkles,
  Stamp,
  Trash2,
  GripVertical,
  Trophy,
  Users,
  MessageSquareText,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import type { OrganizerGameEventOption } from "@/lib/organizer/games";
import {
  MISSION_KINDS,
  createMissionItem,
  MISSION_PLACE_KINDS,
  missionKindLabel,
  missionRewardLabel,
  sampleMissions,
  MISSION_STARTERS,
  type MissionStarter,
  type MissionItem,
  type MissionKindId,
  type MissionReward,
} from "@/lib/organizer/mission";
import { MissionTestPlay } from "@/components/organizer/games/MissionTestPlay";
import { GamePhonePreview } from "@/components/organizer/games/GamePhonePreview";
import type { MissionPreviewEdit } from "@/components/play/PlayMission";
import { ArrivalFields } from "@/components/organizer/games/ArrivalFields";
import { type GameAudienceChoice } from "@/components/organizer/games/AudienceField";
import { type GameParticipationChoice } from "@/components/organizer/games/ParticipationField";
import {
  EMPTY_GAME_PASS_DRAFT,
  GamePassPreview,
  GamePassStep,
  type GamePlayLimitChoice,
  gamePassBody,
  gamePassDraftFromSettings,
  type GamePassDraft,
} from "@/components/organizer/games/GamePassStep";
import { gameTypeCover } from "@/components/organizer/games/GameCardSetup";
import { useGameLookEdit } from "@/components/organizer/games/useGameLookEdit";
import { GameCreateShell, type GameCreateStep } from "@/components/organizer/games/GameCreateShell";
import { GameCardSetup, gameCardItem } from "@/components/organizer/games/GameCardSetup";
import { GamePublishSuccess } from "@/components/organizer/games/GamePublishSuccess";
import { GameDraftLoading } from "@/components/organizer/games/GameDraftLoading";
import { useGameDraft } from "@/components/organizer/games/useGameDraft";
import { readGameLook } from "@/lib/organizer/game-look";
import { sanitizeMissionSettings } from "@/lib/organizer/mission";
import { MissionAddSheet } from "@/components/organizer/games/MissionAddSheet";

/** 欄ははじめ空にし、例は薄い灰色の見本として出す（前は例の文が入っていて、消してから書く手間があった） */
const EXAMPLE_DESCRIPTION = "まちなかを巡って、スポットを発見したり、写真を撮ったり、クイズに挑戦しながら、このまちの魅力を再発見できるミッションゲームです。";


const KIND_ICONS: Record<MissionKindId, LucideIcon> = {
  visit: MapPin,
  photo: Camera,
  keyword: KeyRound,
  checkin: Flag,
  quiz: CircleHelp,
  friends: Users,
  text: MessageSquareText,
  survey: ListChecks,
};

const REWARD_OPTIONS: { id: "coupon" | "points" | "stamp"; label: string; blurb: string }[] = [
  { id: "coupon", label: "クリア特典", blurb: "クリア時に特典をプレゼント" },
  { id: "points", label: "ポイント付与", blurb: "クリア時にポイントを付与" },
  { id: "stamp", label: "スタンプラリー", blurb: "スタンプを集める達成にします" },
];

/**
 * 画面に並べる順番（参加パスは基本情報のすぐあと）。中身は STEPS の番号で持つ。
 * 「ミッション形式」（1）は出さない：ミッションを足すときに形式を選ぶので、先にまとめて選ぶ手順は要らない。
 */
const ORDER = [0, 4, 2, 3, 5];

const STEPS: GameCreateStep[] = [
  { label: "基本情報", short: "基本", icon: PenLine },
  { label: "ミッション形式", short: "形式", icon: Sparkles },
  { label: "ミッション", icon: Flag },
  { label: "達成条件・特典", short: "特典", icon: Gift },
  { label: "参加パス", icon: Ticket },
  { label: "確認・公開", short: "公開", icon: Rocket },
];

/** 日本時間の今日から days 日あとの日付（YYYY-MM-DD）。 */
function jstDate(days = 0, from?: string): string {
  const base = from ? new Date(`${from}T00:00:00+09:00`) : new Date();
  const value = new Date(base.getTime() + days * 86400000);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(value);
}

/** よく使う開催期間。開始日から数える。 */
const PERIOD_PRESETS = [
  { label: "1日", days: 0 },
  { label: "1週間", days: 6 },
  { label: "1か月", days: 29 },
  { label: "3か月", days: 89 },
];

/** 開いたカードの中の編集欄を、スマホでも縦に長くならないよう詰める。 */
/** PC のミッションの手順（左に一覧・右に編集欄）。 */
const BUILDER_CSS = `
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
.mb__text { display: grid; gap: 0.15rem; min-width: 0; flex: 1; }
.mb__text b { font-size: 0.9rem; color: #1a2214; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mb__text small { font-size: 0.72rem; color: #6a7568; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mb__text em { justify-self: start; white-space: nowrap; font-style: normal; font-size: 0.68rem; font-weight: 800; color: #b45309; background: #fff4dc; border-radius: 999px; padding: 0.05rem 0.45rem; }
.mb__tools { display: none; gap: 0.1rem; flex: none; }
.mb__row:hover .mb__tools, .mb__row.is-selected .mb__tools, .mb__row:focus-within .mb__tools { display: inline-flex; }
.mb__tools button { display: inline-flex; align-items: center; justify-content: center; width: 1.8rem; height: 1.8rem; border-radius: 0.5rem; border: 0; background: none; color: #5d6b62; cursor: pointer; }
.mb__tools button:hover:not(:disabled) { background: #eef5f0; color: #173f2c; }
.mb__tools button.is-danger:hover { background: #fdecea; color: #c0392b; }
.mb__tools button:disabled { opacity: .3; cursor: default; }
.mb__editor { position: sticky; top: calc(var(--mg-pc-top-nav-h, 52px) + 5.5rem); padding: 0.9rem 1rem 1rem; border: 1.5px solid #cfe3d6; border-radius: 1rem; background: #fbfefc; }
.mb__editor-head { display: flex; align-items: center; gap: 0.45rem; margin: 0 0 0.6rem; font-size: 0.85rem; font-weight: 800; color: #173f2c; }
.mb__editor-head span { display: inline-flex; align-items: center; justify-content: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: #2d7a4f; color: #fff; font-size: 0.72rem; }
.mb__editor .org-mission__editor { margin: 0; padding: 0; border: 0; background: none; gap: 0.6rem; }
.mb__editor .org-mission__editor h3, .mb__editor .org-mission__editor-done { display: none; }
.mb__editor .org-mission__editor-row { grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr)) !important; }
.mb__editor-head small { margin-left: auto; font-size: 0.7rem; font-weight: 700; color: #b45309; background: #fff4dc; border-radius: 999px; padding: 0.1rem 0.55rem; }
.mb__editor-head small.is-on { color: #1f7a4a; background: #e7f4ec; }
.mb__editor label.is-linked input { border-color: #c9a227; background: #fff8e1; box-shadow: 0 0 0 3px rgba(201, 162, 39, 0.22); }
.mb__editor label.is-linked { color: #8a6a0c; }
.mb__tip { margin: 0 0 0.2rem; font-size: 0.72rem; color: #5f6f64; line-height: 1.5; }
`;

const OPEN_CARD_CSS = `
.mission-open .org-mission__editor { margin: 0; padding: 0; border: 0; background: none; gap: 0.45rem; }
.mission-open .org-mission__editor h3 { display: none; }
.mission-open .org-mission__editor label { gap: 0.15rem; font-size: 0.8rem; }
.mission-open .org-mission__editor input:not([type="radio"]),
.mission-open .org-mission__editor select,
.mission-open .org-mission__editor textarea { min-height: 2.4rem; padding-top: 0.3rem; padding-bottom: 0.3rem; }
.mission-open .org-mission__editor-row { grid-template-columns: 1.3fr 1fr 0.8fr !important; gap: 0.4rem; }
.mission-open .quiz-checkpoint { gap: 0.45rem; padding: 0.55rem; }
.mission-open .quiz-checkpoint__arrivals button { padding: 0.4rem 0.5rem; }
.mission-open .quiz-checkpoint__arrivals em { display: none; }
`;

/** カードに出す「まだ足りないもの」。なければ null。 */
function missionTodo(mission: MissionItem): string | null {
  if (!mission.name.trim()) return "名前が未入力";
  if ((mission.kind === "visit" || mission.kind === "checkin") && mission.arrival === "gps" && (mission.lat == null || mission.lng == null)) {
    return "場所が未設定";
  }
  if ((mission.kind === "visit" || mission.kind === "checkin") && mission.arrival === "keyword" && !mission.keyword.trim()) {
    return "合言葉が未入力";
  }
  if (mission.kind === "quiz" && (!mission.question.trim() || mission.choices.filter((choice) => choice.trim()).length < 2)) {
    return "問題が未入力";
  }
  if (mission.kind === "text" && !mission.question.trim()) return "お題が未入力";
  if (mission.kind === "survey" && (!mission.question.trim() || mission.choices.filter((choice) => choice.trim()).length < 2)) {
    return "質問が未入力";
  }
  return null;
}

function toIsoFromDate(date: string): string | null {
  if (!date) return null;
  const value = new Date(`${date}T00:00:00+09:00`);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString();
}

export function OrganizerMissionCreateForm() {
  const { look, lookEdit, setLook } = useGameLookEdit();
  const router = useRouter();
  const [name, setName] = useState("");
  const [eventId, setEventId] = useState("");
  /** まちの情報のカードに出す画像（空なら、対象イベントの画像 → 種類の絵）。 */
  const [cardImage, setCardImage] = useState("");
  /** 参加できる人。イベント参加者・参加パス保有者に絞るときは、対象イベントが必要。 */
  const [audience, setAudience] = useState<GameAudienceChoice>("anyone");
  const [participation, setParticipation] = useState<GameParticipationChoice>("onsite");
  // 新しく作るゲームは、登録なしで遊べる「何度でも」から始める。保存済みのゲームは読み込んだ値になる。
  const [playLimit, setPlayLimit] = useState<GamePlayLimitChoice>("repeat");
  const [passDraft, setPassDraft] = useState<GamePassDraft>(EMPTY_GAME_PASS_DRAFT);
  /** プレビューで参加パスを見ているか。参加パスの手順に来たら開く。 */
  const [passPreview, setPassPreview] = useState(false);
  const [description, setDescription] = useState("");
  useGameBasicsCarry(name, description, setName, setDescription);
  // はじめは今日から1か月（過去の日付から始めない）。
  const [startDate, setStartDate] = useState(() => jstDate());
  const [endDate, setEndDate] = useState(() => jstDate(29));
  const [events, setEvents] = useState<OrganizerGameEventOption[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [formats, setFormats] = useState<MissionKindId[]>(MISSION_KINDS.map((kind) => kind.id));
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  // まっさらから組み立てる入口なので、ミッションも空から始める（例は「例を入れる」で入る）
  const [missions, setMissions] = useState<MissionItem[]>([]);
  const [starterId, setStarterId] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  /** PC（900px 以上）：ミッションは「左に一覧・右に編集欄」で作る。 */
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  /** つまんで動かしているミッション（並べかえ用）。 */
  const [dragKey, setDragKey] = useState<string | null>(null);
  /** いま打っている欄と、どちら側（左の入力欄・右のスマホ画面）で打っているか。反対側の同じ欄に印を付ける。 */
  const [link, setLink] = useState<{ field: "name" | "condition"; from: "form" | "phone" } | null>(null);
  const [clearCount, setClearCount] = useState(3);
  const [couponOn, setCouponOn] = useState(true);
  const [pointsOn, setPointsOn] = useState(false);
  const [stampOn, setStampOn] = useState(false);
  const [prizePlace, setPrizePlace] = useState("");
  // 「参加パス購入者のみ」は、参加できる人の設定から決める。
  const passOnly = audience === "pass";
  const [rankingOn, setRankingOn] = useState(true);
  const [hintsOn, setHintsOn] = useState(true);
  const [step, setStep] = useState(ORDER[0]);
  useEffect(() => {
    setPassPreview(step === 4);
  }, [step]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const draft = useGameDraft((saved) => {
    setName(saved.name);
    setDescription(saved.description);
    setEventId(saved.eventId);
    if (saved.startDate) setStartDate(saved.startDate);
    if (saved.endDate) setEndDate(saved.endDate);
    setCardImage(typeof saved.settings.cardImage === "string" ? saved.settings.cardImage : "");
    const savedAudience = saved.settings.audience;
    setAudience(savedAudience === "entry" || savedAudience === "event" || savedAudience === "pass" ? savedAudience : "anyone");
    setParticipation(saved.settings.participation === "remote" ? "remote" : "onsite");
    setPlayLimit(saved.settings.playLimit === "repeat" ? "repeat" : "once");
    setPassDraft(gamePassDraftFromSettings(saved.settings.pass));
    if (saved.settings.look) setLook(readGameLook(saved.settings.look));
    const mission = sanitizeMissionSettings(saved.settings.mission);
    if (!mission) return;
    setFormats(mission.formats);
    if (mission.missions.length > 0) setMissions(mission.missions.map((item) => ({ ...item, key: crypto.randomUUID() })));
    setClearCount(mission.clearCount);
    setCouponOn(mission.rewards.coupon);
    setPointsOn(mission.rewards.points);
    setStampOn(mission.rewards.stamp);
    setPrizePlace(mission.prizePlace);
    setRankingOn(mission.publish.ranking);
    setHintsOn(mission.publish.hints);
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithTimeout("/api/organizer/games?events=1&games=0", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || cancelled) return;
        setEvents((json.events ?? []) as OrganizerGameEventOption[]);
      } catch {
        if (!cancelled) setEvents([]);
      } finally {
        if (!cancelled) setLoadingEvents(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const eventHint = useMemo(() => {
    if (loadingEvents) return "イベントを読み込み中です";
    if (events.length === 0) return "先にイベントを掲載すると、対象を選べます";
    return null;
  }, [loadingEvents, events.length]);

  const editingFound = missions.find((mission) => mission.key === editingKey) ?? null;
  /** PC のミッションの手順は右に編集欄をいつも出すので、何も選んでいなければ先頭を選んでおく。 */
  const builder = wide && step === 2;
  const editing = builder ? (editingFound ?? missions[0] ?? null) : editingFound;
  /** プレビューに出るのは「公開・名前あり」のミッションだけ。選んだものがその中の何番目か（出ないなら undefined）。 */
  const previewMissions = missions.filter((item) => item.published);
  const previewFocusIndex = editing ? previewMissions.findIndex((item) => item.key === editing.key) : -1;
  const previewFocus = step === 2 && previewFocusIndex >= 0 ? previewFocusIndex : undefined;
  /** スマホ画面の上で、開いているミッションの名前・達成条件をそのまま書き換える。 */
  const previewMissionEdit: MissionPreviewEdit | undefined =
    previewFocus != null && editing
      ? {
          name: editing.name,
          condition: editing.condition,
          onName: (value) => updateMission(editing.key, { name: value.slice(0, 40) }),
          onCondition: (value) => updateMission(editing.key, { condition: value.slice(0, 80) }),
          linked: link?.from === "form" ? link.field : null,
          onField: (field) => setLink(field ? { field, from: "phone" } : null),
          onOpen: (index) => {
            const next = previewMissions[index];
            if (next) setEditingKey(next.key);
          },
        }
      : undefined;
  /** 左の入力欄：スマホ画面の上で同じ欄を打っているときに印を付ける。 */
  const linkedFromPhone = (field: "name" | "condition") => (link?.from === "phone" && link.field === field ? "is-linked" : undefined);
  const linkFromForm = (field: "name" | "condition") => ({
    onFocus: () => setLink({ field, from: "form" }),
    onBlur: () => setLink(null),
  });
  const periodError =
    !startDate || !endDate ? "開催期間の開始日と終了日を入れてください" : endDate < startDate ? "終了日は開始日より後にしてください" : null;
  const periodDays =
    startDate && endDate && !periodError
      ? Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1
      : 0;
  const clearOptions = Math.max(missions.length, clearCount, 1);

  function applyStarter(starter: MissionStarter) {
    if (
      (missions.length > 0 || name.trim() || description.trim()) &&
      !window.confirm(`「${starter.label}」の見本に入れかえますか？いま入っているゲーム名・説明・ミッションは見本の内容になります。`)
    ) {
      return;
    }
    setName(starter.name);
    setDescription(starter.description);
    setMissions(starter.missions());
    setClearCount(starter.clearCount);
    setCouponOn(starter.rewards.coupon);
    setPointsOn(starter.rewards.points);
    setStampOn(starter.rewards.stamp);
    setStarterId(starter.id);
  }

  /** 「部品を足す」で選んだ種類のミッションを足す（画面案 ③）。選んだ種類はミッション形式にも入れる */
  function addMission(kind: MissionKindId) {
    const next = createMissionItem(kind);
    setFormats((current) => (current.includes(kind) ? current : [...current, kind]));
    setMissions((current) => [...current, next]);
    setEditingKey(next.key);
    setAddSheetOpen(false);
  }

  function duplicateMission(key: string) {
    const source = missions.find((mission) => mission.key === key);
    if (!source) return;
    const copy: MissionItem = { ...source, key: crypto.randomUUID() };
    const index = missions.findIndex((mission) => mission.key === key);
    setMissions((current) => {
      const next = [...current];
      next.splice(index + 1, 0, copy);
      return next;
    });
  }

  function moveMission(key: string, delta: number) {
    setMissions((current) => {
      const index = current.findIndex((mission) => mission.key === key);
      const to = index + delta;
      if (index < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item!);
      return next;
    });
  }

  /** つまんで動かしたミッションを、落とした所（to の前）へ。 */
  function dropMission(from: string, to: string) {
    if (from === to) return;
    setMissions((current) => {
      const moving = current.find((item) => item.key === from);
      if (!moving) return current;
      const rest = current.filter((item) => item.key !== from);
      const at = rest.findIndex((item) => item.key === to);
      const fromIndex = current.findIndex((item) => item.key === from);
      const toIndex = current.findIndex((item) => item.key === to);
      rest.splice(fromIndex < toIndex ? at + 1 : at, 0, moving);
      return rest;
    });
  }

  function removeMission(key: string) {
    setMissions((current) => current.filter((mission) => mission.key !== key));
    if (editingKey === key) setEditingKey(null);
  }

  function updateMission(key: string, patch: Partial<MissionItem>) {
    setMissions((current) =>
      current.map((mission) => (mission.key === key ? { ...mission, ...patch } : mission))
    );
  }

  /** 保存で送る設定。プレビューも同じものから描く。 */
  const settingsBody = {
    formats,
    missions: missions.map(({ key: _key, ...mission }) => mission),
    clearCount,
    rewards: { coupon: couponOn, points: pointsOn, stamp: stampOn },
    prizePlace,
    publish: { passOnly, ranking: rankingOn, hints: hintsOn },
  };
  /** プレビュー用。名前がまだ空のミッションも、仮の名前で出す（入れる前から画面が見えるように）。 */
  const previewSettings = {
    ...settingsBody,
    missions: settingsBody.missions.map((mission) =>
      mission.name.trim() ? mission : { ...mission, name: "（ミッション名）" },
    ),
  };

  async function save(status: "draft" | "published") {
    if (!name.trim()) {
      setError("ゲーム名を入力してください");
      return;
    }
    if (periodError) {
      setError(periodError);
      setStep(0);
      return;
    }
    if (
      status === "published" &&
      (pointsOn || missions.some((mission) => mission.reward === "points")) &&
      !eventId
    ) {
      setError(POINTS_NEED_EVENT_MESSAGE);
      setStep(0);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await draft.saveGame(
        {
          name: name.trim(),
          type: "mission",
          eventId: eventId || null,
          cardImage,
          audience,
          participation,
          playLimit,
          pass: gamePassBody(passDraft),
          description: description.trim(),
          startsAt: toIsoFromDate(startDate),
          endsAt: toIsoFromDate(endDate),
          mission: settingsBody,
          look,
        },
        status,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (status === "published") {
        setPublished(true);
        return;
      }
      router.push(`/organizer/games/${result.id}`);
    } finally {
      setSaving(false);
    }
  }

  if (draft.loading || draft.loadError) return <GameDraftLoading error={draft.loadError} />;

  if (published) {
    return (
      <div className="org-mission">
        <GamePublishSuccess
          typeLabel="ミッション"
          card={gameCardItem({
            type: "mission",
            typeLabel: "ミッション",
            name,
            startDate: startDate,
            event: events.find((item) => item.id === eventId) ?? null,
            cardImage,
          })}
        />
      </div>
    );
  }

  /** 開いているミッションの編集欄（一覧のそのカードの下に出す）。 */
  const editorNode = editing ? (
              <div className="org-mission__editor">
                <h3>ミッションを編集</h3>
                <label className={linkedFromPhone("name")}>
                  ミッション名
                  <input
                    {...linkFromForm("name")}
                    value={editing.name}
                    maxLength={40}
                    onChange={(e) => updateMission(editing.key, { name: e.target.value })}
                  />
                </label>
                <div className="org-mission__editor-row">
                  <label>
                    種類
                    <select
                      value={editing.kind}
                      onChange={(e) => updateMission(editing.key, { kind: e.target.value as MissionKindId })}
                    >
                      {MISSION_KINDS.map(
                        (kind) => (
                          <option key={kind.id} value={kind.id}>
                            {kind.label}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                  <label>
                    報酬
                    <select
                      value={editing.reward}
                      onChange={(e) => {
                        const reward = e.target.value as MissionReward;
                        updateMission(editing.key, {
                          reward,
                          amount: reward === "points" ? Math.max(editing.amount, 10) : 1,
                        });
                      }}
                    >
                      <option value="stamp">スタンプ</option>
                      <option value="points">ポイント</option>
                    </select>
                  </label>
                  <label>
                    {editing.reward === "points" ? "ポイント" : "個数"}
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={editing.amount}
                      onChange={(e) =>
                        updateMission(editing.key, {
                          amount: Math.min(9999, Math.max(1, Number(e.target.value) || 1)),
                        })
                      }
                    />
                  </label>
                </div>
                <label className={linkedFromPhone("condition")}>
                  達成条件
                  <input
                    {...linkFromForm("condition")}
                    value={editing.condition}
                    maxLength={80}
                    onChange={(e) => updateMission(editing.key, { condition: e.target.value })}
                  />
                </label>
                {editing.kind === "friends" ? (
                  <p style={{ margin: 0, padding: "0.6rem 0.7rem", borderRadius: "0.7rem", background: "#f8fcf9", border: "1px dashed #cfe3d6", fontSize: "0.75rem", color: "#3c4a40", lineHeight: 1.6 }}>
                    参加者は、友だちとふたりで決めた同じ合言葉を、それぞれの画面で入れます。10分以内にふたりが入れると、ふたりとも達成になります。合言葉は参加者が自由に決めるので、ここで設定するものはありません。
                  </p>
                ) : null}
                {editing.kind === "photo" ? (
                  <p style={{ margin: 0, padding: "0.6rem 0.7rem", borderRadius: "0.7rem", background: "#f8fcf9", border: "1px dashed #cfe3d6", fontSize: "0.75rem", color: "#3c4a40", lineHeight: 1.6 }}>
                    参加者が写真を撮って送ると達成になります。届いた写真は、公開後のゲーム管理画面の「届いた写真」で見られます。
                  </p>
                ) : null}
                {editing.kind === "text" ? (
                  <>
                    <label>
                      お題
                      <textarea
                        value={editing.question}
                        maxLength={120}
                        rows={2}
                        placeholder="例：このまちで好きな場所と、その理由を教えてください"
                        onChange={(e) => updateMission(editing.key, { question: e.target.value })}
                      />
                    </label>
                    <p style={{ margin: 0, padding: "0.6rem 0.7rem", borderRadius: "0.7rem", background: "#f8fcf9", border: "1px dashed #cfe3d6", fontSize: "0.75rem", color: "#3c4a40", lineHeight: 1.6 }}>
                      参加者がお題に答えて送ると達成になります（400文字まで）。届いた文字は、公開後のゲーム管理画面の「届いた答え」で見られ、CSV で保存できます。
                    </p>
                  </>
                ) : null}
                {editing.kind === "survey" ? (
                  <MissionQuizFields
                    poll
                    question={editing.question}
                    choices={editing.choices}
                    correctIndex={0}
                    onChange={(patch) => updateMission(editing.key, patch)}
                  />
                ) : null}
                {editing.kind === "survey" ? (
                  <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={editing.showResults}
                      onChange={(e) => updateMission(editing.key, { showResults: e.target.checked })}
                      style={{ width: "1.1rem", minWidth: "1.1rem", height: "1.1rem", marginTop: "0.1rem" }}
                    />
                    <span>
                      答えたら、みんなの結果を見せる
                      <small style={{ display: "block", fontWeight: 400, color: "#6a7568" }}>
                        答えたあとに、選択肢ごとの割合（%）が出ます。人数は出しません。
                      </small>
                    </span>
                  </label>
                ) : null}
                {editing.kind === "quiz" ? (
                  <MissionQuizFields
                    question={editing.question}
                    choices={editing.choices}
                    correctIndex={editing.correctIndex}
                    onChange={(patch) => updateMission(editing.key, patch)}
                  />
                ) : null}
                {MISSION_PLACE_KINDS.includes(editing.kind) ? (
                  <>
                    <label>
                      場所の名前
                      <input
                        value={editing.place}
                        maxLength={40}
                        placeholder="例：中央広場"
                        onChange={(e) => updateMission(editing.key, { place: e.target.value })}
                      />
                    </label>
                    <ArrivalFields
                      value={editing}
                      itemLabel="ミッション"
                      onChange={(patch) => updateMission(editing.key, patch)}
                    />
                  </>
                ) : null}
                <button type="button" className="org-mission__editor-done" onClick={() => setEditingKey(null)}>
                  編集を閉じる
                </button>
              </div>
            ) : null;

  return (
    <GameCreateShell
      title="ミッション作成"
      steps={ORDER.map((index) => STEPS[index])}
      step={ORDER.indexOf(step)}
      onStep={(next) => setStep(ORDER[next] ?? 0)}
      saving={saving}
      error={error}
      onTry={() => setTesting(true)}
      onDraft={() => void save("draft")}
      onPublish={() => void save("published")}
      preview={
        <GamePhonePreview
            kind="mission"
            typeLabel="ミッション"
            name={name}
            description={description}
            settings={previewSettings}
            focus={previewFocus}
            edit={{ onName: setName, onDescription: setDescription, mission: previewMissionEdit }}
            look={lookEdit}
            stepView={step === 0 || step === 4 ? "start" : step === STEPS.length - 1 ? "clear" : "play"}
            pass={{
              active: passPreview,
              onChange: setPassPreview,
              node: (
                <GamePassPreview
                image={cardImage}
                fallbackImage={gameTypeCover("mission")}
                name={name}
                typeLabel="ミッション"
                startAt={startDate ? `${startDate}T00:00:00+09:00` : null}
                  endAt={endDate ? `${endDate}T23:59:00+09:00` : null}
                participation={participation}
                entry={audience === "entry"}
                note={passDraft.note}
              />
              ),
            }}
          />
      }
    >
      {step === 0 ? (
          <section className="org-mission__card" aria-labelledby="mission-basic">
            <div className="org-mission__card-title">
              <span>{ORDER.indexOf(0) + 1}</span>
              <div>
                <h2 id="mission-basic">基本情報</h2>
                <p>ゲーム名と期間を決めます。</p>
              </div>
            </div>
            {/* 見本からまるごと始める：ミッション・特典まで入った状態から、自分のまちに合わせて直す */}
            <div className="org-mission__starters">
              <p>
                <b>見本からまるごと始める</b>
                <small>ミッションと特典まで入ります。あとは自分のまちに合わせて直すだけ。</small>
              </p>
              <div className="org-mission__starter-row">
                {MISSION_STARTERS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    className={starterId === starter.id ? "is-on" : undefined}
                    onClick={() => applyStarter(starter)}
                  >
                    <strong>{starter.label}</strong>
                    <span>{starter.blurb}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="org-mission__grid">
              <label className="org-mission__field org-mission__field--wide">
                <span>
                  ゲーム名 <em>必須</em>
                </span>
                <input
                  placeholder="例：春のまち発見ミッション" value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={50}
                  required
                />
                <small>
                  {name.length}/50
                </small>
              </label>
              <fieldset className="org-mission__field">
                <legend>
                  開催期間 <em>必須</em>
                </legend>
                <div className="org-mission__dates">
                  <input
                    type="date"
                    aria-label="開始日"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                  <span aria-hidden>〜</span>
                  <input
                    type="date"
                    aria-label="終了日"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.45rem" }}>
                  {PERIOD_PRESETS.map((preset) => {
                    const on = startDate && endDate === jstDate(preset.days, startDate);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setEndDate(jstDate(preset.days, startDate || jstDate()))}
                        style={{
                          minHeight: "2rem",
                          padding: "0 0.75rem",
                          border: `1.5px solid ${on ? "#1f7a4a" : "#dfe7e1"}`,
                          borderRadius: 999,
                          background: on ? "#eef7f1" : "#fff",
                          color: on ? "#1f7a4a" : "#3c4a40",
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate(jstDate());
                      if (endDate && endDate < jstDate()) setEndDate(jstDate(29));
                    }}
                    style={{ minHeight: "2rem", padding: "0 0.75rem", border: 0, background: "none", color: "#1f7a4a", fontSize: "0.75rem", fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}
                  >
                    今日から
                  </button>
                </div>
                <small style={{ color: periodError ? "#c0392b" : undefined }}>
                  {periodError ?? `${periodDays}日間`}
                </small>
              </fieldset>
              <details className="org-mission__more org-mission__field--wide" open={Boolean(eventId || description)}>
                <summary>
                  <b>くわしく決める</b>
                  <span>対象イベント・説明文（任意）</span>
                </summary>
                <div className="org-mission__more-body">
              <label className="org-mission__field org-mission__field--wide">
                <span>対象イベント（任意）</span>
                <select
                  value={eventId}
                  disabled={loadingEvents}
                  onChange={(e) => {
                    setEventId(e.target.value);
                    // イベントの日があれば、開催期間をその日に合わせる（あとで変えられる）。
                    const picked = events.find((event) => event.id === e.target.value);
                    const day = picked?.date?.slice(0, 10);
                    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
                      setStartDate(day);
                      setEndDate(day);
                    }
                  }}
                >
                  <option value="">あとで選ぶ</option>
                  {events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                      {event.date ? `（${event.date}）` : ""}
                    </option>
                  ))}
                </select>
                <small>{eventHint ?? "選ぶと、イベントのページから参加でき、期間もイベントに合わせます。"}</small>
              </label>
              <label className="org-mission__field org-mission__field--wide">
                <span>説明文</span>
                <textarea
                  placeholder={`例：${EXAMPLE_DESCRIPTION}`} value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={300}
                  rows={3}
                />
                <small>{description.length}/300</small>
              </label>
                </div>
              </details>
            </div>
          </section>
      ) : null}
      {step === 2 && builder ? (
        <section className="org-mission__card mb" aria-labelledby="mission-list">
          <style>{BUILDER_CSS}</style>
          <div className="mb__head">
            <h2 id="mission-list">
              ミッション<small>{missions.length}こ</small>
            </h2>
            <p>左で選んで、右で中身を書きます。行をつまんで動かすと順番が変わります。</p>
          </div>
          <div className="mb__kinds" role="group" aria-label="ミッションを足す">
            <span>足す</span>
            {MISSION_KINDS.map((kind) => {
              const Icon = KIND_ICONS[kind.id];
              return (
                <button key={kind.id} type="button" className={`is-${kind.id}`} onClick={() => addMission(kind.id)}>
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {kind.label}
                </button>
              );
            })}
          </div>
          {missions.length === 0 ? (
            <div className="org-mission__empty">
              <p>まだミッションがありません。上の「足す」から選ぶか、見本を入れて始めましょう。</p>
              <button type="button" className="mb__sample" onClick={() => setMissions(sampleMissions())}>
                見本のミッションを入れて始める
              </button>
            </div>
          ) : (
            <div className="mb__split">
              <ol className="mb__list">
                {missions.map((mission, index) => {
                  const Icon = KIND_ICONS[mission.kind];
                  const selected = editing?.key === mission.key;
                  const todo = missionTodo(mission);
                  return (
                    <li
                      key={mission.key}
                      draggable
                      onDragStart={(e) => {
                        setDragKey(mission.key);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        if (dragKey) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragKey) dropMission(dragKey, mission.key);
                        setDragKey(null);
                      }}
                      onDragEnd={() => setDragKey(null)}
                      className={cn("mb__row", selected && "is-selected", dragKey === mission.key && "is-dragging", !mission.published && "is-off")}
                    >
                      <span className="mb__grip" aria-hidden title="つまんで動かす">
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <button type="button" className="mb__pick" aria-pressed={selected} onClick={() => setEditingKey(mission.key)}>
                        <span className="mb__num">{index + 1}</span>
                        <span className={cn("org-mission__kind", "mb__kind", `is-${mission.kind}`)} title={missionKindLabel(mission.kind)}>
                          <Icon className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        <span className="mb__text">
                          <b>{mission.name.trim() || "名前を入れてください"}</b>
                          <small>
                            {missionKindLabel(mission.kind)}・{missionRewardLabel(mission)}
                            {mission.published ? null : "・非公開"}
                          </small>
                          {todo ? <em>{todo}</em> : null}
                        </span>
                      </button>
                      <span className="mb__tools">
                        <button type="button" title="複製" aria-label="複製" onClick={() => duplicateMission(mission.key)}>
                          <Copy className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button type="button" title="削除" aria-label="削除" className="is-danger" onClick={() => removeMission(mission.key)}>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mission.published}
                        aria-label={`${mission.name || "ミッション"}を公開`}
                        title={mission.published ? "公開中（押すと非公開）" : "非公開（押すと公開）"}
                        className={cn("org-mission__switch", mission.published && "is-on")}
                        onClick={() => updateMission(mission.key, { published: !mission.published })}
                      >
                        <span />
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="mb__editor">
                {editing ? (
                  <>
                    <p className="mb__editor-head">
                      <span>{missions.findIndex((item) => item.key === editing.key) + 1}</span>
                      ミッションの中身
                      {!editing.published ? (
                        <small>非公開のためプレビューに出ません</small>
                      ) : (
                        <small className="is-on">プレビューに表示中</small>
                      )}
                    </p>
                    {editing.published ? (
                      <p className="mb__tip">名前と達成条件は、右のスマホの画面の文字を押して、そのまま書きかえることもできます。</p>
                    ) : null}
                    {editorNode}
                  </>
                ) : null}
              </div>
            </div>
          )}
        </section>
      ) : null}
      {step === 2 && !builder ? (
          <section className="org-mission__card" aria-labelledby="mission-list">
            <div className="org-mission__card-head">
              <div className="org-mission__card-title">
                <span>{ORDER.indexOf(2) + 1}</span>
                <div>
                  <h2 id="mission-list">ミッション一覧</h2>
                  <p>ミッションを追加して、達成条件や報酬を設定します。</p>
                </div>
              </div>
            </div>
            {/* 何をしてもらう？：押すとミッションが1つ足され、書く欄が開く（前は「部品を足す」から一覧を開いていた） */}
            <p className="org-mission__kinds-title">何をしてもらう？（押すと足せます）</p>
            <ul className="org-mission__kinds">
              {MISSION_KINDS.map((kind) => {
                const Icon = KIND_ICONS[kind.id];
                return (
                  <li key={kind.id}>
                    <button type="button" className={`is-${kind.id}`} onClick={() => addMission(kind.id)}>
                      <span aria-hidden>
                        <Icon className="h-4 w-4" />
                      </span>
                      {kind.label}
                    </button>
                  </li>
                );
              })}
            </ul>
            {missions.length === 0 ? (
              <div className="org-mission__empty">
              <p>まだミッションがありません。上のボタンから足すか、見本を入れて始めましょう。</p>
              <button
                type="button"
                onClick={() => setMissions(sampleMissions())}
                style={{ marginTop: "0.6rem", minHeight: "2.5rem", padding: "0 1rem", borderRadius: 999, border: "1px solid #e1d6b4", background: "#fffdf7", color: "#173f2c", fontWeight: 700, fontSize: "0.85rem", cursor: "pointer" }}
              >
                見本のミッションを入れて始める
              </button>
            </div>
            ) : (
              <>
              <style>{OPEN_CARD_CSS}</style>
              <ol style={{ display: "grid", gap: "0.6rem", margin: "0.8rem 0 0", padding: 0, listStyle: "none" }}>
                {missions.map((mission, index) => {
                  const Icon = KIND_ICONS[mission.kind];
                  const open = editingKey === mission.key;
                  const todo = missionTodo(mission);
                  return (
                    <li
                      key={mission.key}
                      className={open ? "mission-open" : undefined}
                      style={{
                        border: `1.5px solid ${open ? "#9fd3b2" : "#e4ece6"}`,
                        borderRadius: "1rem",
                        background: mission.published ? "#fff" : "#f6f7f6",
                        overflow: "hidden",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "flex-start", gap: "0.7rem", padding: open ? "0.6rem 0.85rem" : "0.8rem 0.85rem" }}>
                        <span
                          aria-hidden
                          style={{
                            display: "inline-flex",
                            flex: "none",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "1.8rem",
                            height: "1.8rem",
                            borderRadius: "50%",
                            background: "#e7f4ec",
                            color: "#1f7a4a",
                            fontWeight: 900,
                            fontSize: "0.8rem",
                          }}
                        >
                          {index + 1}
                        </span>
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setEditingKey(open ? null : mission.key)}
                          style={{ display: "grid", gap: "0.3rem", flex: 1, minWidth: 0, padding: 0, border: 0, background: "none", textAlign: "left", cursor: "pointer" }}
                        >
                          <b style={{ fontSize: "0.95rem", color: mission.published ? "#1a2214" : "#8a968e" }}>
                            {mission.name.trim() || "名前を入れてください"}
                          </b>
                          <span style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", alignItems: "center" }}>
                            <span className={cn("org-mission__kind", `is-${mission.kind}`)}>
                              <Icon className="h-3.5 w-3.5" aria-hidden />
                              {missionKindLabel(mission.kind)}
                            </span>
                            <span style={{ fontSize: "0.72rem", color: "#5d6b62", fontWeight: 700 }}>{missionRewardLabel(mission)}</span>
                            {todo ? (
                              <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#b45309", background: "#fff4dc", borderRadius: 999, padding: "0.1rem 0.5rem" }}>
                                {todo}
                              </span>
                            ) : null}
                            {mission.published ? null : (
                              <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#6a7568", background: "#eceeec", borderRadius: 999, padding: "0.1rem 0.5rem" }}>
                                非公開
                              </span>
                            )}
                          </span>
                          {mission.condition.trim() && !open ? (
                            <small style={{ fontSize: "0.75rem", color: "#6a7568", lineHeight: 1.5 }}>{mission.condition}</small>
                          ) : null}
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={mission.published}
                          aria-label={`${mission.name || "ミッション"}を公開`}
                          title={mission.published ? "公開中（押すと非公開）" : "非公開（押すと公開）"}
                          className={cn("org-mission__switch", mission.published && "is-on")}
                          onClick={() => updateMission(mission.key, { published: !mission.published })}
                          style={{ flex: "none" }}
                        >
                          <span />
                        </button>
                      </div>
                      {/* 開いているあいだは操作ボタンを隠して、編集欄をすぐ下に出す（閉じるは編集欄の下・名前を押す）。 */}
                      {open ? null : (
                      <div style={{ display: "flex", gap: "0.25rem", padding: "0 0.85rem 0.6rem 3.35rem", flexWrap: "wrap" }}>
                        {[
                          { label: open ? "閉じる" : "編集", icon: Pencil, onClick: () => setEditingKey(open ? null : mission.key) },
                          { label: "上へ", icon: ChevronUp, onClick: () => moveMission(mission.key, -1), disabled: index === 0 },
                          { label: "下へ", icon: ChevronDown, onClick: () => moveMission(mission.key, 1), disabled: index === missions.length - 1 },
                          { label: "複製", icon: Copy, onClick: () => duplicateMission(mission.key) },
                          { label: "削除", icon: Trash2, onClick: () => removeMission(mission.key) },
                        ].map((tool) => (
                          <button
                            key={tool.label}
                            type="button"
                            disabled={tool.disabled}
                            onClick={tool.onClick}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.2rem",
                              minHeight: "1.9rem",
                              padding: "0 0.6rem",
                              border: "1px solid #e2ebe5",
                              borderRadius: 999,
                              background: "#fff",
                              color: tool.label === "削除" ? "#c0392b" : "#3c4a40",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              opacity: tool.disabled ? 0.4 : 1,
                              cursor: tool.disabled ? "default" : "pointer",
                            }}
                          >
                            <tool.icon className="h-3.5 w-3.5" aria-hidden />
                            {tool.label}
                          </button>
                        ))}
                      </div>
                      )}
                      {open ? (
                        <div style={{ padding: "0 0.85rem 0.85rem", borderTop: "1px dashed #cfe3d6", paddingTop: "0.7rem" }}>{editorNode}</div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="org-mission__add" style={{ marginTop: "0.7rem" }} onClick={() => setAddSheetOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                部品を足す
              </button>
              </>
            )}
          </section>
      ) : null}
      {step === 3 ? (
            <section className="org-mission__card" aria-labelledby="mission-rewards">
              <div className="org-mission__card-title">
                <span>{ORDER.indexOf(3) + 1}</span>
                <div>
                  <h2 id="mission-rewards">達成条件・特典</h2>
                  <p>クリア条件と、参加者への特典を設定します。</p>
                </div>
              </div>
              <label className="org-mission__field">
                <span>クリア条件</span>
                <select value={clearCount} onChange={(e) => setClearCount(Number(e.target.value))}>
                  {Array.from({ length: clearOptions }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>
                      {count}つ以上達成でクリア
                    </option>
                  ))}
                </select>
              </label>
              <p className="org-mission__label">達成特典</p>
              <ul className="org-mission__rewards">
                {REWARD_OPTIONS.map((option) => {
                  const on = option.id === "coupon" ? couponOn : option.id === "points" ? pointsOn : stampOn;
                  const toggle =
                    option.id === "coupon"
                      ? () => setCouponOn((value) => !value)
                      : option.id === "points"
                        ? () => setPointsOn((value) => !value)
                        : () => setStampOn((value) => !value);
                  const Icon = option.id === "stamp" ? Stamp : option.id === "points" ? Trophy : Gift;
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        className={cn("org-mission__reward", on && "is-on", option.id === "coupon" && on && "is-coupon")}
                        aria-pressed={on}
                        onClick={toggle}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        <span>
                          <strong>{option.label}</strong>
                          <em>{option.blurb}</em>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {(pointsOn || missions.some((mission) => mission.reward === "points")) && !eventId ? (
                  <p style={{ margin: "0.4rem 0 0", fontSize: "0.74rem", fontWeight: 700, lineHeight: 1.5, color: "#b0582a" }}>
                    {POINTS_NEED_EVENT_HINT}
                  </p>
                ) : null}
              <label className="org-mission__field">
                <span>景品引換場所</span>
                <input
                  value={prizePlace}
                  maxLength={40}
                  onChange={(e) => setPrizePlace(e.target.value)}
                  placeholder="例：中央観光案内所"
                />
              </label>
            </section>
      ) : null}
      {step === 4 ? (
        <section className="org-mission__card" aria-labelledby="mission-pass">
          <div className="org-mission__card-title">
            <span>{ORDER.indexOf(4) + 1}</span>
            <div>
              <h2 id="mission-pass">参加パス</h2>
              <p>だれが、何回遊べるかを決めます。</p>
            </div>
          </div>
          <GamePassStep
            audience={audience}
            onAudience={setAudience}
            eventChosen={Boolean(eventId)}
            participation={participation}
            onParticipation={setParticipation}
            playLimit={playLimit}
            onPlayLimit={setPlayLimit}
            pass={passDraft}
            onPass={setPassDraft}
            image={cardImage}
            onImage={setCardImage}
            gameId={draft.editId}
          />
        </section>
      ) : null}

      {step === 5 ? (
            <section className="org-mission__card" aria-labelledby="mission-publish">
              <div className="org-mission__card-title">
                <span>{ORDER.indexOf(5) + 1}</span>
                <div>
                  <h2 id="mission-publish">公開設定</h2>
                  <p>参加の範囲や表示内容を選びます。</p>
                </div>
              </div>
              <ul className="org-mission__publish">
                <li>
                  <div>
                    <strong>ランキングを表示</strong>
                    <span>クリアした人に順位を見せます（達成数が多い順、同じ数なら早くクリアした人が上）</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rankingOn}
                    aria-label="ランキングを表示"
                    className={cn("org-mission__switch", rankingOn && "is-on")}
                    onClick={() => setRankingOn((value) => !value)}
                  >
                    <span />
                  </button>
                </li>
                <li>
                  <div>
                    <strong>ヒントを表示</strong>
                    <span>達成の手がかりを参加画面に出します</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hintsOn}
                    aria-label="ヒントを表示"
                    className={cn("org-mission__switch", hintsOn && "is-on")}
                    onClick={() => setHintsOn((value) => !value)}
                  >
                    <span />
                  </button>
                </li>
              </ul>
              <GameCardSetup
                type="mission"
                typeLabel="ミッション"
                name={name}
                startDate={startDate}
                event={events.find((item) => item.id === eventId) ?? null}
                cardImage={cardImage}
                onCardImage={setCardImage}
              />
            </section>
      ) : null}
      {testing ? (
        <MissionTestPlay
          name={name}
          description={description}
          missions={missions}
          clearCount={clearCount}
          hintsOn={hintsOn}
          rewards={{ coupon: couponOn, points: pointsOn, stamp: stampOn }}
          prizePlace={prizePlace}
          onClose={() => setTesting(false)}
        />
      ) : null}
      <MissionAddSheet open={addSheetOpen} onClose={() => setAddSheetOpen(false)} onPick={addMission} />
    </GameCreateShell>
  );
}

/** 「クイズに答える」の問題文・選択肢・正解。正解した人だけ達成になる。poll のときは「アンケート」（正解なし・選べば達成）。 */
function MissionQuizFields({
  question,
  choices,
  correctIndex,
  onChange,
  poll = false,
}: {
  question: string;
  choices: string[];
  correctIndex: number;
  poll?: boolean;
  onChange: (patch: { question?: string; choices?: string[]; correctIndex?: number }) => void;
}) {
  const list = choices.length >= 2 ? choices : [...choices, "", ""].slice(0, 2);
  const filled = list.filter((choice) => choice.trim()).length;
  return (
    <div style={{ display: "grid", gap: "0.5rem", padding: "0.7rem", border: "1px dashed #cfe3d6", borderRadius: "0.8rem", background: "#f8fcf9" }}>
      <label style={{ display: "grid", gap: "0.25rem" }}>
        {poll ? "聞くこと" : "問題文"}
        <textarea
          value={question}
          maxLength={120}
          rows={2}
          placeholder={poll ? "例：いちばん楽しかったお店は？" : "例：中央広場の時計台は、何年にできた？"}
          onChange={(event) => onChange({ question: event.target.value })}
        />
      </label>
      <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#3c4a40" }}>{poll ? "選択肢" : "選択肢（正解の ● を押す）"}</span>
      {list.map((choice, index) => (
        <div key={index} style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          {poll ? null : (
            <input
              type="radio"
              name="mission-quiz-correct"
              checked={correctIndex === index}
              aria-label={`選択肢${index + 1}を正解にする`}
              onChange={() => onChange({ correctIndex: index })}
            />
          )}
          <input
            value={choice}
            maxLength={40}
            placeholder={`選択肢 ${index + 1}`}
            style={{ flex: 1 }}
            onChange={(event) => onChange({ choices: list.map((item, i) => (i === index ? event.target.value : item)) })}
          />
          {list.length > 2 ? (
            <button
              type="button"
              aria-label={`選択肢${index + 1}を消す`}
              onClick={() =>
                onChange({
                  choices: list.filter((_, i) => i !== index),
                  correctIndex: correctIndex === index ? 0 : correctIndex > index ? correctIndex - 1 : correctIndex,
                })
              }
              style={{ border: 0, background: "none", color: "#8a968e", fontSize: "1rem", cursor: "pointer" }}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
      {list.length < 4 ? (
        <button
          type="button"
          onClick={() => onChange({ choices: [...list, ""] })}
          style={{ justifySelf: "start", border: 0, background: "none", color: "#1f7a4a", fontSize: "0.78rem", fontWeight: 800, cursor: "pointer" }}
        >
          ＋ 選択肢を足す
        </button>
      ) : null}
      {poll ? (
        <small style={{ color: !question.trim() || filled < 2 ? "#c0392b" : "#6a7568" }}>
          {!question.trim() || filled < 2
            ? "聞くことと、2つ以上の選択肢を入れてください。"
            : "どれかを選んで答えると達成です。選ばれた数は、公開後のゲーム管理画面の「届いた答え」で見られます。"}
        </small>
      ) : (
      <small style={{ color: !question.trim() || filled < 2 || !list[correctIndex]?.trim() ? "#c0392b" : "#6a7568" }}>
        {!question.trim() || filled < 2 || !list[correctIndex]?.trim()
          ? "問題文・2つ以上の選択肢・正解を入れると、正解した人だけ達成になります（それまでは押すだけで達成）。"
          : "正解した人だけ達成になります。まちがえたら、もう一度答えられます。"}
      </small>
      )}
    </div>
  );
}
