"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { BarChart3, Gift, Printer, RefreshCw, Search, Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";

/**
 * 当日の受付：選んでいるイベントのゲーム（公開中のもの）を出す。
 * 遊んでいる人・クリアした人・引き換え待ちの数と、当日よく使う「引き換え」「QRポスター」「くわしく」への入口。
 * ゲームがないイベントでは何も出さない。数字は30秒ごとに読み直す。
 */

type GameRow = {
  id: string;
  eventId: string | null;
  type: string;
  typeLabel: string;
  name: string;
  status: string;
};

type CouponPlayer = { id: string; nickname: string; usedAt: string | null; code?: string | null };

type GameDay = {
  game: GameRow;
  participants: number | null;
  completed: number | null;
  /** クーポン・景品の引き換えがあるゲームだけ。ないときは null */
  players: CouponPlayer[] | null;
};

/** 引き換え（クーポン・景品）が出せる種類 */
const REDEEM_TYPES = new Set(["stamp", "coupon", "quiz", "mystery", "photo", "checkin"]);
const REFRESH_MS = 30_000;

async function loadGameDay(game: GameRow): Promise<GameDay> {
  const [analytics, coupon] = await Promise.all([
    fetchWithTimeout(`/api/organizer/games/${game.id}/analytics`, { cache: "no-store" }, 10000)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null) as Promise<{ kpi?: { participants?: number; completed?: number } } | null>,
    REDEEM_TYPES.has(game.type)
      ? (fetchWithTimeout(`/api/organizer/games/${game.id}/coupon-uses`, { cache: "no-store" }, 10000)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null) as Promise<{ enabled?: boolean; ready?: boolean; players?: CouponPlayer[] } | null>)
      : Promise.resolve(null),
  ]);
  return {
    game,
    participants: typeof analytics?.kpi?.participants === "number" ? analytics.kpi.participants : null,
    completed: typeof analytics?.kpi?.completed === "number" ? analytics.kpi.completed : null,
    players: coupon?.enabled && coupon.ready !== false && Array.isArray(coupon.players) ? coupon.players : null,
  };
}

export function DayGamesCard({ eventId, variant }: { eventId: string; variant: "mobile" | "pc" }) {
  const [rows, setRows] = useState<GameDay[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [redeemId, setRedeemId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setRefreshing(true);
    try {
      const res = await fetchWithTimeout("/api/organizer/games", { cache: "no-store" }, 10000);
      const json = (await res.json().catch(() => ({}))) as { games?: GameRow[] };
      const games = (json.games ?? []).filter((g) => g.eventId === eventId && g.status === "published");
      setRows(await Promise.all(games.map(loadGameDay)));
    } catch {
      setRows((cur) => cur ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [eventId]);

  useEffect(() => {
    setRows(null);
    void load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => window.clearInterval(t);
  }, [load]);

  const redeeming = rows?.find((r) => r.game.id === redeemId) ?? null;

  const updatePlayer = (gameId: string, player: CouponPlayer) =>
    setRows((cur) =>
      cur?.map((r) =>
        r.game.id === gameId && r.players ? { ...r, players: r.players.map((p) => (p.id === player.id ? player : p)) } : r,
      ) ?? cur,
    );

  if (!rows || rows.length === 0) return null;

  const pc = variant === "pc";

  return (
    <section
      aria-labelledby="day-games-h"
      className={cn(
        "rounded-[16px] border border-[#e6dcbc] bg-gradient-to-br from-[#fffdf6] to-[#fbf4e0]",
        pc ? "shrink-0 px-3 py-2" : "p-3",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#173f2c] text-[#ecdcab]">
          <Trophy className="h-3.5 w-3.5" aria-hidden />
        </span>
        <h2 id="day-games-h" className={cn("font-bold text-[#163828]", pc ? "text-[13px]" : "text-[14px]")}>
          このイベントのゲーム
          <span className="ml-1.5 text-[12px] font-semibold text-[#8a7a55]">{rows.length}</span>
        </h2>
        <button
          type="button"
          onClick={() => void load()}
          disabled={refreshing}
          aria-label="数字を読み直す"
          className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-[#6b7a70] active:bg-black/5 disabled:opacity-50"
        >
          <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} aria-hidden />
        </button>
      </div>

      <ul className={cn("mt-1.5", pc ? "flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:thin]" : "space-y-2")}>
        {rows.map(({ game, participants, completed, players }) => {
          const waiting = players ? players.filter((p) => !p.usedAt).length : null;
          return (
            <li
              key={game.id}
              className={cn(
                "rounded-[12px] border border-[#ece3c8] bg-white",
                pc ? "flex min-w-[420px] flex-1 items-center gap-3 px-3 py-2" : "px-3 py-2.5",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5">
                  <span className="shrink-0 rounded-full bg-[#f6ebc8] px-2 py-0.5 text-[10.5px] font-bold text-[#7a5f1c]">{game.typeLabel}</span>
                  <span className="truncate text-[13.5px] font-bold text-[#163828]">{game.name}</span>
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-[#566358]">
                  <span>
                    遊んだ人 <b className="text-[14px] tabular-nums text-[#163828]">{participants ?? "—"}</b>
                  </span>
                  <span>
                    クリア <b className="text-[14px] tabular-nums text-[#163828]">{completed ?? "—"}</b>
                  </span>
                  {waiting !== null ? (
                    <span>
                      引き換え待ち{" "}
                      <b className={cn("text-[14px] tabular-nums", waiting > 0 ? "text-[#c45c12]" : "text-[#163828]")}>{waiting}</b>
                    </span>
                  ) : null}
                </p>
              </div>
              <div className={cn("flex gap-1.5", pc ? "shrink-0" : "mt-2")}>
                {players ? (
                  <button
                    type="button"
                    onClick={() => setRedeemId(game.id)}
                    className={cn(
                      "flex min-h-[40px] items-center justify-center gap-1 rounded-[10px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] whitespace-nowrap px-2.5 text-[12.5px] font-bold text-[#f6ebc8]",
                      !pc && "flex-1",
                    )}
                  >
                    <Gift className="h-4 w-4" aria-hidden />
                    引き換え
                  </button>
                ) : null}
                <Link
                  href={`/organizer/games/${game.id}/print`}
                  className={cn(
                    "flex min-h-[40px] items-center justify-center gap-1 rounded-[10px] border border-[#dbe5dd] bg-white whitespace-nowrap px-2.5 text-[12.5px] font-bold text-[#173f2c]",
                    !pc && "flex-1",
                  )}
                >
                  <Printer className="h-4 w-4" aria-hidden />
                  QRポスター
                </Link>
                <Link
                  href={`/organizer/games/${game.id}/analytics`}
                  className={cn(
                    "flex min-h-[40px] items-center justify-center gap-1 rounded-[10px] border border-[#dbe5dd] bg-white whitespace-nowrap px-2.5 text-[12.5px] font-bold text-[#173f2c]",
                    !pc && "flex-1",
                  )}
                >
                  <BarChart3 className="h-4 w-4" aria-hidden />
                  くわしく
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {redeeming && redeeming.players ? (
        <RedeemSheet
          gameId={redeeming.game.id}
          gameName={redeeming.game.name}
          players={redeeming.players}
          onSaved={(p) => updatePlayer(redeeming.game.id, p)}
          onClose={() => setRedeemId(null)}
        />
      ) : null}
    </section>
  );
}

/** 引き換え：コードか名前で探して「渡した」にする。未使用を上に出す */
function RedeemSheet({
  gameId,
  gameName,
  players,
  onSaved,
  onClose,
}: {
  gameId: string;
  gameName: string;
  players: CouponPlayer[];
  onSaved: (p: CouponPlayer) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = useMemo(() => {
    const k = q.trim().toLowerCase().replace(/\s/g, "");
    const hit = k
      ? players.filter((p) => (p.code ?? "").toLowerCase().replace(/\s/g, "").includes(k) || p.nickname.toLowerCase().includes(k))
      : players;
    return [...hit].sort((a, b) => Number(Boolean(a.usedAt)) - Number(Boolean(b.usedAt)));
  }, [players, q]);
  const waiting = players.filter((p) => !p.usedAt).length;

  async function markUsed(p: CouponPlayer) {
    if (!window.confirm(`${p.nickname}さんに渡しましたか？「引き換え済み」にします。`)) return;
    setSavingId(p.id);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/games/${gameId}/coupon-uses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: p.id }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; player?: CouponPlayer };
      if (!res.ok || !json.player) throw new Error(json.error ?? "引き換え済みにできませんでした");
      onSaved(json.player);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingId(null);
    }
  }

  // 下のメニューや画面の重なりより上に出すため、body の直下に置く
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 min-[1100px]:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="redeem-h"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full flex-col rounded-t-[22px] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-xl min-[1100px]:max-w-[520px] min-[1100px]:rounded-[22px]"
      >
        <div className="flex items-start gap-2 border-b border-[#eef1ec] px-4 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h3 id="redeem-h" className="text-[16px] font-bold text-[#163828]">
              引き換え
            </h3>
            <p className="truncate text-[12px] text-[#566358]">
              {gameName}・待ち {waiting}人 / クリア {players.length}人
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="閉じる" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3f5f2] text-[#344a3c]">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="px-4 pt-3">
          <label className="flex h-11 items-center gap-2 rounded-[12px] border border-[#dbe5dd] bg-[#fafcf9] px-3">
            <Search className="h-4 w-4 text-[#8a968c]" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="コードか名前で探す"
              inputMode="search"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#a3ada6]"
            />
          </label>
          {error ? <p className="mt-2 text-[12.5px] text-[#b91c1c]">{error}</p> : null}
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-[#eef1ec] overflow-y-auto px-4 py-2">
          {list.length === 0 ? (
            <li className="py-6 text-center text-[13px] text-[#8a968c]">{players.length === 0 ? "まだクリアした人はいません" : "見つかりません"}</li>
          ) : (
            list.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-[#163828]">{p.nickname}さん</p>
                  {p.code ? <p className="font-mono text-[13px] tracking-[0.12em] text-[#566358]">{p.code}</p> : null}
                </div>
                {p.usedAt ? (
                  <span className="shrink-0 rounded-full bg-[#eef1ec] px-2.5 py-1 text-[12px] font-bold text-[#6b776f]">引き換え済み</span>
                ) : (
                  <button
                    type="button"
                    disabled={savingId === p.id}
                    onClick={() => void markUsed(p)}
                    className="min-h-[40px] shrink-0 rounded-[10px] bg-[#173f2c] px-3.5 text-[13px] font-bold text-[#f6ebc8] disabled:opacity-60"
                  >
                    {savingId === p.id ? "記録中…" : "渡した"}
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
