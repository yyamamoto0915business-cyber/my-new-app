"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  ExternalLink,
  EyeOff,
  GripVertical,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RotateCcw,
  QrCode,
  PenLine,
  Printer,
  Trash2,
  Users,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OrganizerWorkspacePageHeader } from "@/components/organizer/OrganizerWorkspacePageHeader";
import { GameQrCard } from "@/components/organizer/games/GameQrCard";
import { OrganizerCouponUses } from "@/components/organizer/games/OrganizerCouponUses";
import { OrganizerMissionPhotos } from "@/components/organizer/games/OrganizerMissionPhotos";
import { OrganizerMissionTexts } from "@/components/organizer/games/OrganizerMissionTexts";
import { OrganizerVoteDesk } from "@/components/organizer/games/OrganizerVoteDesk";
import { OrganizerLotteryDesk } from "@/components/organizer/games/OrganizerLotteryDesk";
import { OrganizerSurveyDesk } from "@/components/organizer/games/OrganizerSurveyDesk";
import { OrganizerTournamentDesk } from "@/components/organizer/games/OrganizerTournamentDesk";
import { GameJoinCodePanel } from "@/components/organizer/games/GameJoinCodePanel";
import { gameTypeCover } from "@/components/organizer/games/GameCardSetup";
import {
  MAX_ORGANIZER_GAME_SPOTS,
  ORGANIZER_GAME_SPOT_KIND_LABEL,
  type OrganizerGameSpotKind,
} from "@/lib/organizer/game-tokens";
import type { OrganizerGame, OrganizerGameSpot } from "@/lib/organizer/games";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { MascotLoading } from "@/components/common/MascotLoading";

/** 作成画面を開き直して、保存した内容を直せるゲーム（スタンプラリーは別の入口）。 */
const DRAFT_EDIT_TYPES = new Set<string>(["quiz", "mystery", "mission", "photo", "checkin", "coupon", "vote", "lottery", "survey", "tournament"]);

/** 期間を「5/1(木)〜5/31(土)」のように見せる。 */
function formatPeriod(startsAt: string | null, endsAt: string | null): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short", timeZone: "Asia/Tokyo" });
  if (startsAt && endsAt) return `${fmt(startsAt)} 〜 ${fmt(endsAt)}`;
  if (startsAt) return `${fmt(startsAt)} から`;
  if (endsAt) return `${fmt(endsAt)} まで`;
  return "期間の指定なし";
}

/** 一番上の状態のカード、公開前の QR の場所、参加している人の欄。 */
const EDITOR_CSS = `
.ge-hero { position: relative; overflow: hidden; display: grid; gap: 0.95rem; border-radius: 1.25rem; border: 1px solid #eadcb9; background: linear-gradient(135deg, #fffdf6 0%, #fff6e2 100%); padding: 1rem; box-shadow: 0 10px 28px -18px rgba(120, 90, 20, 0.45); }
.ge-hero.is-live { border-color: #c4e2cf; background: linear-gradient(135deg, #fbfffc 0%, #e9f6ee 100%); box-shadow: 0 10px 28px -18px rgba(30, 100, 60, 0.45); }
.ge-hero__top { display: flex; align-items: center; gap: 0.9rem; }
.ge-hero__cover { flex: none; width: 92px; height: 92px; border-radius: 1rem; object-fit: cover; background: #f1ead6; box-shadow: 0 6px 16px -8px rgba(0, 0, 0, 0.35); }
.ge-hero__info { min-width: 0; display: grid; gap: 0.3rem; padding-right: 1.75rem; }
.ge-hero__badge { justify-self: start; display: inline-flex; align-items: center; gap: 0.4rem; border-radius: 999px; background: #fff; border: 1px solid #e6d3a6; padding: 0.2rem 0.7rem 0.2rem 0.55rem; font-size: 0.75rem; font-weight: 800; color: #8a6418; }
.ge-hero__badge i { width: 0.5rem; height: 0.5rem; border-radius: 999px; background: #c9972f; }
.ge-hero.is-live .ge-hero__badge { border-color: #bfe0cb; color: #1f6b43; }
.ge-hero.is-live .ge-hero__badge i { background: #2d9a5c; box-shadow: 0 0 0 0 rgba(45, 154, 92, 0.5); animation: ge-pulse 1.8s ease-out infinite; }
@keyframes ge-pulse { 0% { box-shadow: 0 0 0 0 rgba(45, 154, 92, 0.5); } 100% { box-shadow: 0 0 0 8px rgba(45, 154, 92, 0); } }
.ge-hero__lead { margin: 0; font-size: 0.95rem; font-weight: 700; color: #2b3a2e; }
.ge-hero__period { display: inline-flex; align-items: center; gap: 0.3rem; margin: 0; font-size: 0.78rem; color: #6a7568; }
.ge-steps { display: flex; align-items: center; margin: 0; padding: 0; list-style: none; }
.ge-steps li { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 0.3rem; position: relative; font-size: 0.72rem; font-weight: 700; color: #9aa39b; }
.ge-steps li + li::before { content: ""; position: absolute; top: 0.7rem; right: 50%; width: 100%; height: 2px; background: #e8dfc9; z-index: 0; }
.ge-steps li.is-done + li::before { background: #c9972f; }
.ge-steps span { position: relative; z-index: 1; display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 999px; background: #fff; border: 2px solid #e2d8bf; font-size: 0.7rem; }
.ge-steps li.is-done { color: #8a6418; }
.ge-steps li.is-done span { background: #c9972f; border-color: #c9972f; color: #fff; }
.ge-steps li.is-now { color: #2b3a2e; }
.ge-steps li.is-now span { border-color: #2d7a4f; color: #2d7a4f; box-shadow: 0 0 0 4px rgba(45, 122, 79, 0.12); }
.ge-hero__actions { display: grid; grid-template-columns: 1fr 1fr; gap: 0.55rem; }
.ge-hero__actions > :only-child { grid-column: 1 / -1; }
.ge-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 48px; border-radius: 0.9rem; border: 1px solid #d6e3da; background: #fff; padding: 0.5rem 0.9rem; font-size: 0.9rem; font-weight: 700; color: #1a4d32; text-decoration: none; transition: transform 0.12s ease, box-shadow 0.12s ease; }
.ge-btn:active { transform: scale(0.98); }
.ge-btn:disabled { opacity: 0.6; }
.ge-btn--primary { border-color: transparent; background: linear-gradient(180deg, #34895a 0%, #276b45 100%); color: #fff; box-shadow: 0 6px 14px -6px rgba(39, 107, 69, 0.7); }
.ge-hero__tools { display: flex; flex-wrap: wrap; gap: 0.35rem 1.1rem; border-top: 1px solid rgba(0, 0, 0, 0.06); padding-top: 0.75rem; }
.ge-hero__tools a, .ge-hero__tools button { display: inline-flex; align-items: center; gap: 0.3rem; border: 0; background: none; padding: 0.2rem 0; font-size: 0.8rem; font-weight: 700; color: #3d6b50; text-decoration: none; }
.ge-hero__tools button { color: #8a3b3b; }
.ge-locked { display: flex; align-items: center; gap: 0.85rem; border-radius: 1.1rem; border: 1.5px dashed #d6e3da; background: rgba(255, 255, 255, 0.7); padding: 0.95rem 1rem; }
.ge-locked__icon { position: relative; flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 0.9rem; background: #eef4f0; color: #8aa293; }
.ge-locked__lock { position: absolute; right: -0.3rem; bottom: -0.3rem; box-sizing: content-box; padding: 0.2rem; border-radius: 999px; background: #fff; color: #6a7568; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15); }
.ge-locked h2 { margin: 0; font-size: 0.9rem; font-weight: 700; color: #3d4a3f; }
.ge-locked p { margin: 0.2rem 0 0; font-size: 0.75rem; line-height: 1.55; color: #7a857b; }
.ge-players { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-top: 0.6rem; }
.ge-players__count { display: inline-flex; align-items: baseline; gap: 0.25rem; color: #1a4d32; }
.ge-players__count svg { align-self: center; }
.ge-players__count b { font-size: 1.6rem; font-variant-numeric: tabular-nums; }
.ge-players__count span { font-size: 0.8rem; font-weight: 700; }
.ge-players p { flex: 1 1 14rem; margin: 0; font-size: 0.75rem; line-height: 1.6; color: #6a7568; }
.ge-hero__name { margin: 0.15rem 0 0; font-family: "Shippori Mincho", "Noto Serif JP", serif; font-size: 1.12rem; font-weight: 600; line-height: 1.35; letter-spacing: 0.03em; color: #173f2c; }
.ge-hero__name small { display: block; margin-bottom: 0.1rem; font-family: inherit; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; color: #a3812f; }
.ge-qr-toggle { display: flex; width: 100%; align-items: center; justify-content: center; gap: 0.4rem; min-height: 44px; margin-top: 0.6rem; border-radius: 0.85rem; border: 1px solid #e1d6b4; background: #fff; font-size: 0.86rem; font-weight: 800; color: #173f2c; }
@media (max-width: 899px) {
  .ge-hero { gap: 0.75rem; padding: 0.9rem; }
  .ge-hero__cover { width: 72px; height: 72px; border-radius: 0.85rem; }
  .ge-hero__info { min-width: 0; }
}
@media (min-width: 640px) {
  .ge-hero { padding: 1.25rem; }
  .ge-hero__cover { width: 112px; height: 112px; }
  .ge-hero__actions { display: flex; }
  .ge-hero__actions .ge-btn { min-width: 10rem; }
}
/* 中の枠（参加の案内・投票の管理など）：イベントの管理と同じ、生成りの縁と明朝の見出し */
.ge-layout .org-game-editor__panel { border-radius: 1.35rem; border-color: #e6e1d2; padding: 1.1rem 1.05rem 1.15rem; box-shadow: 0 6px 20px rgba(22, 56, 40, 0.06); }
.ge-layout .org-game-editor__panel h2 { font-family: var(--font-serif-display), "Shippori Mincho", serif; font-size: 1.1rem; font-weight: 600; letter-spacing: 0.04em; color: #173f2c; }
.ge-layout .org-game-editor__panel-head { margin-bottom: 0.7rem; }
.ge-side { display: none; }
/* PC だけ：右に操作の欄を固定して、左は状態と中身に集中させる */
@media (min-width: 1100px) {
  .ge-layout { display: grid; grid-template-columns: minmax(0, 1fr) 17.5rem; gap: 1.25rem; align-items: start; }
  .ge-hero { grid-template-columns: auto minmax(0, 1fr); column-gap: 1.35rem; row-gap: 0.9rem; align-items: center; padding: 1.4rem 1.5rem; }
  .ge-hero__top { display: contents; }
  .ge-hero__cover { width: 120px; height: 120px; }
  .ge-hero:not(.is-live) .ge-hero__cover { grid-row: span 2; }
  .ge-hero__lead { font-size: 1.05rem; }
  .ge-steps { grid-column: 2; max-width: 26rem; }
  .ge-hero__actions, .ge-hero__tools { display: none; }
  .ge-side { position: sticky; top: 5.5rem; display: grid; gap: 0.9rem; }
  .ge-side__card { border-radius: 1.1rem; border: 1px solid #e3ebe5; background: #fff; padding: 1.1rem; box-shadow: 0 8px 22px -18px rgba(30, 60, 40, 0.35); }
  .ge-side__eyebrow { margin: 0; font-size: 0.7rem; font-weight: 800; letter-spacing: 0.08em; color: #8a6418; }
  .ge-side__eyebrow.is-live { color: #1f6b43; }
  .ge-side__card h2 { margin: 0.25rem 0 0; font-size: 1rem; font-weight: 800; color: #2b3a2e; }
  .ge-side__card > p:not(.ge-side__eyebrow) { margin: 0.3rem 0 0; font-size: 0.78rem; line-height: 1.6; color: #6a7568; }
  .ge-side__actions { display: grid; gap: 0.5rem; margin-top: 0.95rem; }
  .ge-side__tools { display: grid; padding: 0.4rem; }
  .ge-side__tool { display: flex; align-items: center; gap: 0.7rem; width: 100%; border: 0; border-radius: 0.8rem; background: none; padding: 0.6rem 0.65rem; text-align: left; text-decoration: none; color: #2b3a2e; cursor: pointer; transition: background 0.12s ease; }
  .ge-side__tool:hover { background: #f3f7f4; }
  .ge-side__tool:disabled { opacity: 0.6; cursor: default; }
  .ge-side__tool-icon { flex: none; display: grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: 0.7rem; background: #eef4f0; color: #2d7a4f; }
  .ge-side__tool-text { flex: 1; min-width: 0; }
  .ge-side__tool b { display: block; font-size: 0.85rem; }
  .ge-side__tool small { display: block; font-size: 0.72rem; color: #7a857b; }
  .ge-side__tool > svg { flex: none; color: #b3bdb5; }
  .ge-side__tool--danger { color: #8a3b3b; }
  .ge-side__tool--danger:hover { background: #fbf2f2; }
  .ge-side__tool--danger .ge-side__tool-icon { background: #fbeeee; color: #a14646; }
  .ge-btn { cursor: pointer; }
  .ge-btn:hover { box-shadow: 0 6px 14px -8px rgba(30, 80, 50, 0.45); }
  .ge-btn--primary:hover { filter: brightness(1.05); }
}
`;

export function OrganizerGameEditor() {
  const params = useParams();
  const gameId = typeof params?.id === "string" ? params.id : "";
  const [game, setGame] = useState<OrganizerGame | null>(null);
  const [spots, setSpots] = useState<OrganizerGameSpot[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerCount, setPlayerCount] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);
  /** まちの情報のカードに出す画像（主催者が選んだもの）。なければ種類の絵。 */
  const [cardImage, setCardImage] = useState("");
  /** 上に出す絵。カード・スタート画面などで設定した画像、なければ対象イベントの画像。 */
  const [coverImage, setCoverImage] = useState("");
  /** 申し込んだ人（申し込んだ人だけのゲームのとき）。それ以外は null。 */
  const [entries, setEntries] = useState<{ name: string; appliedAt: string }[] | null>(null);

  const load = useCallback(async () => {
    if (!gameId) return;
    const res = await fetchWithTimeout(`/api/organizer/games/${gameId}`, { cache: "no-store" }, 8000);
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      game?: OrganizerGame;
      spots?: OrganizerGameSpot[];
      playerCount?: number;
      settings?: { cardImage?: unknown };
      coverImage?: unknown;
      entries?: { name: string; appliedAt: string }[] | null;
    };
    if (!res.ok) {
      throw new Error(json.error || "読み込みに失敗しました");
    }
    setGame(json.game as OrganizerGame);
    setSpots((json.spots ?? []) as OrganizerGameSpot[]);
    setPlayerCount(json.playerCount ?? 0);
    setCardImage(typeof json.settings?.cardImage === "string" ? json.settings.cardImage : "");
    setCoverImage(typeof json.coverImage === "string" ? json.coverImage : "");
    setEntries(Array.isArray(json.entries) ? json.entries : null);
  }, [gameId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "読み込みに失敗しました");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function changeStatus(status: "published" | "draft") {
    if (!game || game.status === status) return;
    if (
      status === "draft" &&
      !window.confirm("非公開にすると、参加用QRと参加コードから入れなくなります。参加中の人の記録は残ります。よろしいですか？")
    ) {
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as { error?: string; game?: OrganizerGame };
      if (!res.ok || !json.game) {
        setError(json.error ?? (status === "published" ? "公開できませんでした" : "非公開にできませんでした"));
        return;
      }
      setGame(json.game);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setPublishing(false);
    }
  }

  async function addSpot() {
    setAdding(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/spots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "追加に失敗しました");
        return;
      }
      setSpots((prev) => [...prev, json.spot as OrganizerGameSpot]);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setAdding(false);
    }
  }

  async function patchSpot(
    spotId: string,
    body: { name?: string; kind?: OrganizerGameSpotKind }
  ) {
    setSavingId(spotId);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/spots/${spotId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "更新に失敗しました");
        return;
      }
      const next = json.spot as OrganizerGameSpot;
      setSpots((prev) => prev.map((s) => (s.id === next.id ? next : s)));
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setSavingId(null);
    }
  }

  async function removeSpot(spotId: string) {
    if (!window.confirm("このスポットを削除しますか？")) return;
    setSavingId(spotId);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/spots/${spotId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "削除に失敗しました");
        return;
      }
      setSpots((prev) => prev.filter((s) => s.id !== spotId));
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setSavingId(null);
    }
  }

  async function moveSpot(index: number, direction: -1 | 1) {
    await reorderSpots(index, index + direction);
  }

  async function reorderSpots(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= spots.length || to >= spots.length) return;
    const order = spots.map((s) => s.id);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    const previous = spots;
    setSpots((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/spots`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSpots(previous);
        setError(json.error ?? "並び替えに失敗しました");
        return;
      }
      setSpots((json.spots ?? []) as OrganizerGameSpot[]);
    } catch {
      setSpots(previous);
      setError("通信エラーが発生しました");
    }
  }

  async function resetPlay() {
    if (
      !window.confirm(
        "参加している全員の端末と合言葉を無効にします。同じニックネームで入り直すと、記録は残ります。よろしいですか？"
      )
    ) {
      return;
    }
    setResetting(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/play-reset`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "リセットに失敗しました");
        return;
      }
      setNotice("合言葉をリセットしました");
      window.setTimeout(() => setNotice(null), 2600);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setResetting(false);
    }
  }

  if (loading) {
    return (
      <MascotLoading label="ゲームを読み込んでいます…" />
    );
  }

  if (!game) {
    return (
      <div className="space-y-3">
        <p className="text-[13px] text-[#566358]">{error ?? "ゲームが見つかりません"}</p>
        <Link href="/organizer/listings?kind=game" className="text-[13px] font-semibold text-[#2D7A4F]">
          掲載管理に戻る
        </Link>
      </div>
    );
  }

  const canAdd = spots.length < MAX_ORGANIZER_GAME_SPOTS;
  const live = game.status === "published";
  const periodLabel = formatPeriod(game.startsAt, game.endsAt);
  const editHref =
    game.type === "stamp"
      ? `/organizer/games/new?edit=${game.id}`
      : DRAFT_EDIT_TYPES.has(game.type)
        ? `/organizer/games/new?type=${game.type}&edit=${game.id}`
        : null;

  const primaryAction = live ? (
    <a href={game.joinPath} target="_blank" rel="noreferrer" className="ge-btn ge-btn--primary">
      <ExternalLink className="h-4 w-4" aria-hidden />
      参加画面を開く
    </a>
  ) : (
    <button type="button" className="ge-btn ge-btn--primary" disabled={publishing} onClick={() => void changeStatus("published")}>
      {publishing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {publishing ? "公開しています…" : "公開する"}
    </button>
  );
  const editAction = editHref ? (
    <Link href={editHref} className="ge-btn">
      <PenLine className="h-4 w-4" aria-hidden />
      {game.type === "stamp" ? "画面と特典を直す" : "内容を直す"}
    </Link>
  ) : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 min-[1100px]:max-w-none">
      {/* スマホはゲームの一覧が掲載管理にあるので、そこへ戻る */}
      <Link
        href="/organizer/listings?kind=game"
        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2D7A4F] hover:underline"
      >
        <ArrowLeft className="size-3.5" strokeWidth={2.4} aria-hidden />
        掲載管理に戻る
      </Link>

      {/* スマホは名前を下のカードの中に出すので、大きな見出しは PC だけ */}
      <div className="max-[899px]:hidden">
        <OrganizerWorkspacePageHeader
          title={game.name}
          subtitle={game.eventTitle ? `${game.typeLabel}・${game.eventTitle}` : game.typeLabel}
        />
      </div>

      <style>{EDITOR_CSS}</style>
      {error ? <p className="org-store-intro__error">{error}</p> : null}

      <div className="ge-layout">
      <div className="min-w-0 space-y-4">

      <section className={`ge-hero${live ? " is-live" : ""}`}>
        {/* 強い操作（非公開・合言葉のリセット）は「…」の中にまとめ、押し間違えを防ぐ */}
        {live || playerCount > 0 ? (
          <div className="absolute right-2 top-2 z-[1]">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label="そのほかの操作"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[#5f6d64] hover:bg-white/70 active:bg-white/70"
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden />
                  </button>
                }
              />
              <DropdownMenuContent align="end" className="z-[70] w-64" sideOffset={6}>
                {playerCount > 0 ? (
                  <DropdownMenuItem
                    onClick={() => void resetPlay()}
                    disabled={resetting}
                    className="min-h-12 cursor-pointer items-start gap-2 px-3 py-2.5"
                  >
                    <RotateCcw className="mt-0.5 h-4 w-4" />
                    <span>
                      <span className="block font-bold">{resetting ? "リセットしています…" : "合言葉をリセット"}</span>
                      <span className="block text-[11.5px] text-[#7a857b]">合言葉を忘れた人が入り直せるように</span>
                    </span>
                  </DropdownMenuItem>
                ) : null}
                {live ? (
                  <DropdownMenuItem
                    onClick={() => void changeStatus("draft")}
                    disabled={publishing}
                    variant="destructive"
                    className="min-h-12 cursor-pointer items-start gap-2 px-3 py-2.5"
                  >
                    <EyeOff className="mt-0.5 h-4 w-4" />
                    <span>
                      <span className="block font-bold">非公開に戻す</span>
                      <span className="block text-[11.5px] opacity-80">QRと参加コードから入れなくなります</span>
                    </span>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
        <div className="ge-hero__top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ge-hero__cover" src={cardImage || coverImage || gameTypeCover(game.type)} alt="" />
          <div className="ge-hero__info">
            <span className="ge-hero__badge">
              <i aria-hidden />
              {live ? "公開中" : "下書き"}
            </span>
            <p className="ge-hero__name min-[900px]:hidden">
              <small>{game.eventTitle ? `${game.typeLabel}・${game.eventTitle}` : game.typeLabel}</small>
              {game.name}
            </p>
            <p className="ge-hero__lead max-[899px]:hidden">
              {live ? "参加者が遊べる状態です。" : "まだ参加者には見えません。"}
            </p>
            <p className="ge-hero__period">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {periodLabel}
            </p>
          </div>
        </div>

        {live ? null : (
          <ol className="ge-steps" aria-label="公開までの流れ">
            <li className="is-done">
              <span>
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
              </span>
              作成
            </li>
            <li className="is-now">
              <span>2</span>
              内容を確かめる
            </li>
            <li>
              <span>3</span>
              公開
            </li>
          </ol>
        )}

        <div className="ge-hero__actions">
          {primaryAction}
          {editAction}
        </div>

      </section>

      {/* 数字：参加している人（と申し込んだ人）。押すとデータの画面へ */}
      {live || playerCount > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/organizer/games/${game.id}/analytics`}
            className="rounded-[16px] border border-[#e6e1d2] bg-white px-3.5 py-2.5 active:bg-[#fafcf9] min-[900px]:hover:border-[#cfdcd2]"
          >
            <span className="flex items-center gap-1 text-[11px] font-bold text-[#9a8550]">
              <Users className="h-3.5 w-3.5" aria-hidden />
              参加している人
            </span>
            <span className="mt-0.5 flex items-baseline gap-0.5 text-[#163828]">
              <b className="text-[24px] leading-none tabular-nums" style={{ fontFamily: "var(--font-serif-display), 'Shippori Mincho', serif" }}>
                {playerCount}
              </b>
              <span className="text-[11px] font-semibold text-[#7b877f]">人</span>
            </span>
          </Link>
          <Link
            href={`/organizer/games/${game.id}/analytics`}
            className="flex items-center gap-2.5 rounded-[16px] border border-[#e6e1d2] bg-white px-3.5 py-2.5 active:bg-[#fafcf9] min-[900px]:hover:border-[#cfdcd2]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#eef4f0] text-[#2d7a4f]" aria-hidden>
              <BarChart3 className="h-[18px] w-[18px]" />
            </span>
            <b className="min-w-0 flex-1 whitespace-nowrap text-[13.5px] text-[#163828]">データを見る</b>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#b9c4bc]" aria-hidden />
          </Link>
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-[12px] bg-[#e6f4ea] px-3 py-2 text-center text-[12.5px] font-bold text-[#1f6a42]">
          {notice}
        </p>
      ) : null}

      {live ? (
        <section className="org-game-editor__panel">
          <h2>参加の案内</h2>
          <p className="max-[899px]:hidden">会場の入口やチラシにQRを貼ります。QRを読めない人には、参加コードを伝えてください。</p>
          <div className="mt-2.5">
            <GameJoinCodePanel gameId={game.id} published={live} />
          </div>
          {/* QR の入口はここだけ：表示・保存（スマホはたたむ）と印刷 */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 min-[900px]:hidden">
            <button
              type="button"
              onClick={() => setQrOpen((v) => !v)}
              aria-expanded={qrOpen}
              className="ge-btn"
            >
              <QrCode className="h-4 w-4" aria-hidden />
              {qrOpen ? "QRを閉じる" : "QRを表示"}
            </button>
            <Link href={`/organizer/games/${game.id}/print`} className="ge-btn">
              <Printer className="h-4 w-4" aria-hidden />
              QRを印刷
            </Link>
          </div>
          <div className={qrOpen ? "mt-2.5" : "mt-2.5 max-[899px]:hidden"}>
            <GameQrCard
              title="参加用QR"
              caption="ニックネームと合言葉で参加・再開できます。"
              path={game.joinPath}
              filename={`game-join-${game.id}.png`}
            />
          </div>
          {/* .ge-btn は display を持つので、隠すのは外の箱で */}
          <div className="mt-2.5 max-[899px]:hidden">
            <Link href={`/organizer/games/${game.id}/print`} className="ge-btn w-full">
              <Printer className="h-4 w-4" aria-hidden />
              会場に貼るQRを印刷する
            </Link>
          </div>
        </section>
      ) : (
        <section className="ge-locked">
          <span className="ge-locked__icon">
            <QrCode className="h-6 w-6" aria-hidden />
            <Lock className="ge-locked__lock h-3.5 w-3.5" aria-hidden />
          </span>
          <div>
            <h2>参加用QRと参加コード</h2>
            <p>公開すると、ここに出ます。会場に貼るQRと、口頭で伝える6文字のコードです。</p>
          </div>
        </section>
      )}

      {entries ? (
        <section className="org-game-editor__panel">
          <h2>申し込んだ人</h2>
          <div className="ge-players">
            <div className="ge-players__count">
              <Users className="h-5 w-5" aria-hidden />
              <b>{entries.length}</b>
              <span>人</span>
            </div>
            <p>申し込んだ人には参加パスが届き、そこからゲームを始められます。</p>
          </div>
          {entries.length > 0 ? (
            <ul style={{ margin: "0.6rem 0 0", padding: 0, listStyle: "none", display: "grid", gap: "0.3rem" }}>
              {entries.slice(0, 50).map((entry, index) => (
                <li
                  key={`${entry.appliedAt}-${index}`}
                  style={{ display: "flex", justifyContent: "space-between", gap: "0.6rem", padding: "0.45rem 0.7rem", borderRadius: "0.6rem", background: "#f5f9f6", fontSize: "0.82rem" }}
                >
                  <span style={{ fontWeight: 700, color: "#1a2214" }}>{entry.name}</span>
                  <span style={{ color: "#6a7568", fontVariantNumeric: "tabular-nums" }}>
                    {new Date(entry.appliedAt).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ margin: "0.5rem 0 0", fontSize: "0.8rem", color: "#6a7568" }}>まだ申し込みはありません。</p>
          )}
        </section>
      ) : null}

      <OrganizerCouponUses gameId={game.id} gameType={game.type} />
      <OrganizerMissionPhotos gameId={game.id} gameType={game.type} />
      <OrganizerMissionTexts gameId={game.id} gameType={game.type} />
      <OrganizerVoteDesk gameId={game.id} gameType={game.type} />
      <OrganizerLotteryDesk gameId={game.id} gameType={game.type} />
      <OrganizerSurveyDesk gameId={game.id} gameType={game.type} />
      <OrganizerTournamentDesk gameId={game.id} gameType={game.type} />

      {game.type === "stamp" ? (
      <section className="org-game-editor__panel">
        <div className="org-game-editor__panel-head">
          <div>
            <h2>スポット設定</h2>
            <p className="org-game-editor__note">ドラッグしても、上下ボタンでも並べ替えられます。</p>
            <p>巡る場所を追加します。スタンプかゴールを選べます。</p>
          </div>
          <button
            type="button"
            className="org-games__create org-games__create--compact"
            onClick={() => void addSpot()}
            disabled={!canAdd || adding}
          >
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
            スポットを追加
          </button>
        </div>

        {spots.length === 0 ? (
          <div className="org-game-editor__empty">
            <p>まだスポットがありません。会場や商店街の場所を追加しましょう。</p>
          </div>
        ) : (
          <ol className="org-game-spots">
            {spots.map((spot, index) => (
              <li
              key={spot.id}
              className="org-game-spot"
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex != null) void reorderSpots(dragIndex, index);
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
            >
                <div className="org-game-spot__row">
                  <div className="org-game-spot__index">{index + 1}</div>
                  <div className="org-game-spot__fields">
                    <label>
                      <span>スポット名</span>
                      <input
                        type="text"
                        defaultValue={spot.name}
                        maxLength={40}
                        disabled={savingId === spot.id}
                        onBlur={(e) => {
                          const name = e.target.value.trim();
                          if (!name || name === spot.name) return;
                          void patchSpot(spot.id, { name });
                        }}
                      />
                    </label>
                    <label>
                      <span>種別</span>
                      <select
                        value={spot.kind}
                        disabled={savingId === spot.id}
                        onChange={(e) =>
                          void patchSpot(spot.id, {
                            kind: e.target.value as OrganizerGameSpotKind,
                          })
                        }
                      >
                        {Object.entries(ORGANIZER_GAME_SPOT_KIND_LABEL).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="org-game-spot__tools">
                    <span aria-hidden>
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <button
                      type="button"
                      aria-label="上へ"
                      disabled={index === 0}
                      onClick={() => void moveSpot(index, -1)}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="下へ"
                      disabled={index === spots.length - 1}
                      onClick={() => void moveSpot(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="削除"
                      onClick={() => void removeSpot(spot.id)}
                      disabled={savingId === spot.id}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>
                <GameQrCard
                  title={`${index + 1}. ${spot.name}`}
                  caption={ORGANIZER_GAME_SPOT_KIND_LABEL[spot.kind]}
                  path={spot.path}
                  filename={`game-spot-${spot.id}.png`}
                  size={108}
                />
              </li>
            ))}
          </ol>
        )}
        {!canAdd ? <p className="org-game-editor__note">スポットは{MAX_ORGANIZER_GAME_SPOTS}件までです。</p> : null}
      </section>
      ) : null}
      </div>

      <aside className="ge-side" aria-label="このゲームの操作">
        <div className="ge-side__card">
          <p className={`ge-side__eyebrow${live ? " is-live" : ""}`}>次にすること</p>
          <h2>{live ? "参加者に届ける" : "内容を確かめて公開する"}</h2>
          <p>
            {live
              ? "QRを会場に貼るか、参加コードを伝えてください。"
              : "公開すると、参加用QRと参加コードが出ます。"}
          </p>
          <div className="ge-side__actions">
            {primaryAction}
            {editAction}
          </div>
        </div>

      </aside>
      </div>

    </div>
  );
}
