"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Eye, EyeOff, Flag, Loader2, Plus, Star, Trophy } from "lucide-react";
import { DeskStats } from "@/components/organizer/games/DeskStats";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { VOTE_BODY_MAX, VOTE_PHASES, type VotePhase } from "@/lib/organizer/vote";
import type { VoteAdminIdea, VoteAdminState } from "@/lib/organizer/vote-play";
import { MascotLoading } from "@/components/common/MascotLoading";

type Filter = "all" | "candidate" | "hidden";

/** 投票ゲームの管理：届いた案から候補を選び、段階（案を集める → 投票 → 結果）を切りかえる */
export function OrganizerVoteDesk({ gameId, gameType }: { gameId: string; gameType: string }) {
  const [state, setState] = useState<VoteAdminState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [candidate, setCandidate] = useState("");

  const request = useCallback(
    async (method: "GET" | "PATCH" | "POST", body?: unknown, busyKey: string | null = null) => {
      setBusy(busyKey);
      setError(null);
      try {
        const res = await fetchWithTimeout(
          `/api/organizer/games/${gameId}/vote`,
          {
            method,
            cache: "no-store",
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
          },
          10000,
        );
        const json = (await res.json().catch(() => ({}))) as VoteAdminState & { error?: string };
        if (!res.ok) throw new Error(json.error || "保存できませんでした");
        setState(json);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "保存できませんでした");
        return false;
      } finally {
        setBusy(null);
      }
    },
    [gameId],
  );

  useEffect(() => {
    if (gameType !== "vote" || !gameId) return;
    void request("GET");
  }, [gameId, gameType, request]);

  if (gameType !== "vote") return null;
  if (!state) {
    return (
      <section className="org-game-editor__panel">
        <h2>投票の管理</h2>
        {error ? <p className="org-game-editor__note">{error}</p> : <MascotLoading variant="inline" />}
      </section>
    );
  }

  const phase = state.settings.phase;
  const candidates = state.ideas.filter((idea) => idea.isCandidate && !idea.hidden);
  const shown = state.ideas.filter((idea) =>
    filter === "candidate" ? idea.isCandidate : filter === "hidden" ? idea.hidden : true,
  );

  async function changePhase(next: VotePhase) {
    const label = VOTE_PHASES.find((p) => p.id === next)?.label ?? next;
    if (!window.confirm(`「${label}」に切りかえますか？参加者の画面もすぐ変わります。`)) return;
    await request("POST", { action: "phase", phase: next }, `phase-${next}`);
  }

  async function addCandidate(e: React.FormEvent) {
    e.preventDefault();
    if (!candidate.trim()) return;
    if (await request("POST", { action: "candidate", body: candidate }, "candidate")) setCandidate("");
  }

  function patch(idea: VoteAdminIdea, change: { hidden?: boolean; isCandidate?: boolean }) {
    void request("PATCH", { ideaId: idea.id, ...change }, idea.id);
  }

  const visibleIdeas = state.ideas.filter((i) => !i.hidden);
  const hiddenCount = state.ideas.length - visibleIdeas.length;
  const phaseIndex = Math.max(0, VOTE_PHASES.findIndex((p) => p.id === phase));
  const needMore = Math.max(0, 2 - candidates.length);

  return (
    <section className="org-game-editor__panel">
      <div className="org-game-editor__panel-head">
        <div>
          <h2>投票の管理</h2>
        </div>
      </div>

      <DeskStats
        stats={[
          { label: "届いた案", value: visibleIdeas.length, unit: "件" },
          { label: "候補", value: candidates.length, unit: "件" },
          { label: "投票した人", value: state.voterCount, unit: "人" },
        ]}
      />

      {/* 段階：細い線で今どこかを見せる。押すと前の段階にも戻せる */}
      <ol className="mb-3 flex items-start" aria-label="段階">
        {VOTE_PHASES.map((p, index) => {
          const active = index === phaseIndex;
          const done = index < phaseIndex;
          return (
            <li key={p.id} className="relative flex flex-1 flex-col items-center text-center">
              {index > 0 ? (
                <span
                  aria-hidden
                  className={`absolute right-1/2 top-[13px] h-[3px] w-full rounded-full ${index <= phaseIndex ? "bg-[#2e8a5a]" : "bg-[#e3e8e2]"}`}
                />
              ) : null}
              <button
                type="button"
                onClick={() => (active ? undefined : void changePhase(p.id))}
                disabled={busy !== null || active}
                aria-current={active ? "step" : undefined}
                className="relative z-[1] flex flex-col items-center gap-1 disabled:cursor-default"
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[12px] font-bold ${
                    active
                      ? "border-[#2e8a5a] bg-[#2e8a5a] text-white shadow-[0_0_0_4px_rgba(46,138,90,0.15)]"
                      : done
                        ? "border-[#2e8a5a] bg-white text-[#2e8a5a]"
                        : "border-[#dfe5de] bg-white text-[#9aa39b]"
                  }`}
                >
                  {busy === `phase-${p.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : done ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : index + 1}
                </span>
                <span className={`text-[12px] font-bold ${active ? "text-[#1e3828]" : "text-[#8a978f]"}`}>{p.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* 次にすること：ボタンは1つだけ */}
      <div className="mb-4 rounded-[16px] border border-[#dcebe1] bg-[#f6faf7] px-3.5 py-3">
        <p className="text-[12px] text-[#4a5a50]">{VOTE_PHASES[phaseIndex]?.description}</p>
        {phase === "collect" ? (
          needMore > 0 ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[#8a6510]">
              <Star className="h-4 w-4 fill-[#c9a227] text-[#c9a227]" aria-hidden />
              届いた案の ☆ を押して、あと{needMore}つ候補を選ぶと投票をはじめられます
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void changePhase("vote")}
              disabled={busy !== null}
              className="ge-btn ge-btn--primary mt-2 w-full"
            >
              <ArrowRight className="h-4 w-4" aria-hidden />
              候補{candidates.length}件で投票をはじめる
            </button>
          )
        ) : phase === "vote" ? (
          <button
            type="button"
            onClick={() => void changePhase("result")}
            disabled={busy !== null}
            className="ge-btn ge-btn--primary mt-2 w-full"
          >
            <Trophy className="h-4 w-4" aria-hidden />
            結果を発表する
          </button>
        ) : (
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[#2d7a4f]">
            <Check className="h-4 w-4" aria-hidden />
            結果を発表しています。参加者の画面に1位が出ています
          </p>
        )}
      </div>

      {/* 票の数：横の棒で順位を見せる（1位は金） */}
      {phase !== "collect" && state.results.length > 0 ? (
        <div className="mb-4 rounded-[16px] border border-[#ecdcae] bg-[#fffcf3] px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#8a6510]">
            <Trophy className="h-4 w-4" aria-hidden />
            {phase === "result" ? "結果" : "いまの票"}
            {phase === "result" ? null : <span className="text-[11px] font-semibold text-[#a8956a]">参加者には結果発表まで見えません</span>}
          </p>
          <ol className="mt-2 space-y-1.5">
            {state.results.map((row) => {
              const top = Math.max(1, ...state.results.map((r) => r.votes));
              return (
                <li key={row.ideaId} className="text-[13px]">
                  <div className="flex items-baseline gap-2">
                    <span className={`w-8 shrink-0 font-bold ${row.rank === 1 ? "text-[#a3812f]" : "text-[#8a978f]"}`}>{row.rank}位</span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-[#1e3828]">{row.body}</span>
                    <span className="shrink-0 font-bold tabular-nums text-[#4a5a50]">{row.votes}票</span>
                  </div>
                  <div className="ml-10 mt-1 h-[6px] overflow-hidden rounded-full bg-[#f1ead6]">
                    <div
                      className={`h-full rounded-full ${row.rank === 1 ? "bg-gradient-to-r from-[#c9a54e] to-[#e3c97f]" : "bg-[#9cc9ad]"}`}
                      style={{ width: `${Math.round((row.votes / top) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}

      <div className="mb-2 flex gap-1.5" role="tablist">
        {(
          [
            ["all", "すべて", state.ideas.length],
            ["candidate", "候補", candidates.length],
            ["hidden", "隠した案", hiddenCount],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`min-h-[34px] rounded-full px-3 text-[12.5px] font-semibold ${
              filter === id ? "bg-[#2e8a5a] text-white" : "bg-[#f1f4f0] text-[#4a5a50]"
            }`}
          >
            {label}
            <span className={`ml-1 tabular-nums ${filter === id ? "text-white/80" : "text-[#8a978f]"}`}>{count}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? <p className="org-game-editor__empty">まだありません。</p> : null}
      <ul className="space-y-1.5">
        {shown.map((idea) => (
          <li
            key={idea.id}
            className={`flex items-center gap-2.5 rounded-[14px] border px-2.5 py-2 ${
              idea.hidden ? "border-[#f0d8d8] bg-[#fdf6f6] opacity-80" : "border-[#e8ece6] bg-white"
            }`}
          >
            <button
              type="button"
              onClick={() => patch(idea, { isCandidate: !idea.isCandidate })}
              disabled={busy !== null || idea.hidden}
              aria-label={idea.isCandidate ? "候補から外す" : "候補にする"}
              aria-pressed={idea.isCandidate}
              className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[12px] border text-[9.5px] font-bold disabled:opacity-40 ${
                idea.isCandidate ? "border-[#e6cf86] bg-[#fff6dc] text-[#a3812f]" : "border-[#e3e8e2] bg-white text-[#9aa39b]"
              }`}
            >
              {busy === idea.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Star className={`h-4 w-4 ${idea.isCandidate ? "fill-current" : ""}`} aria-hidden />}
              {idea.isCandidate ? "候補" : "選ぶ"}
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[#1e3828]">{idea.body}</p>
              {idea.note ? <p className="mt-0.5 text-[12px] text-[#6a7a70]">{idea.note}</p> : null}
              <p className="mt-0.5 text-[11px] text-[#8a978f]">
                {idea.fromOrganizer ? "主催者が追加" : idea.nickname ?? "参加者"}
                {phase !== "collect" && idea.isCandidate ? `・${idea.votes}票` : ""}
                {idea.reportCount > 0 ? (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-[#b91c1c]">
                    <Flag className="h-3 w-3" aria-hidden />
                    通報{idea.reportCount}
                  </span>
                ) : null}
              </p>
            </div>
            <button
              type="button"
              onClick={() => patch(idea, { hidden: !idea.hidden })}
              disabled={busy !== null}
              aria-label={idea.hidden ? "表示に戻す" : "隠す"}
              className="inline-flex h-8 shrink-0 items-center gap-1 self-center rounded-full px-2.5 text-[11.5px] font-bold text-[#8a978f] hover:bg-[#f3f3f1]"
            >
              {idea.hidden ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
              {idea.hidden ? "戻す" : "隠す"}
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={addCandidate} className="mt-2.5 flex gap-2">
        <input
          value={candidate}
          onChange={(e) => setCandidate(e.target.value.slice(0, VOTE_BODY_MAX))}
          placeholder="主催者から候補を足す"
          className="min-w-0 flex-1 rounded-[12px] border border-[#d8e4dc] bg-white px-3 py-2 text-[16px] outline-none focus:border-[#2e8a5a]"
        />
        <button type="submit" disabled={!candidate.trim() || busy !== null} className="ge-btn">
          <Plus className="h-4 w-4" aria-hidden />
          足す
        </button>
      </form>


      {error ? <p className="org-game-editor__note">{error}</p> : null}
    </section>
  );
}
