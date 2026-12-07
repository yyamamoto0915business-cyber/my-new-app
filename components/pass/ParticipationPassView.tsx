"use client";

import { useEffect, useMemo, useState } from "react";
import {
  filterPassesByTab,
  getNextPass,
  getOtherPasses,
  type PassTabId,
  type ParticipationPass,
} from "@/lib/participation-pass";
import type { EventOnlineAccessResponse } from "@/lib/event-online";
import { PassListCard } from "@/components/pass/PassListCard";
import { PassDetailPanel } from "@/components/pass/PassDetailPanel";
import { PassDetailDrawer } from "@/components/pass/PassDetailDrawer";
import { ParticipationPassTabs } from "@/components/pass/ParticipationPassTabs";
import { ParticipationPassEmptyState } from "@/components/pass/ParticipationPassEmptyState";
import { ParticipationPassEmptyDetail } from "@/components/pass/ParticipationPassEmptyDetail";
import { PassCheckinActions } from "@/components/pass/PassCheckinActions";

type Props = {
  passes: ParticipationPass[];
  /** パスID → デモ用オンライン参加情報（プレビュー時） */
  demoAccessByPassId?: Record<string, EventOnlineAccessResponse | null>;
  /** プレビューバナー文言 */
  previewBanner?: string | null;
  /** 申し込んだ直後など、先に開いておくイベント。 */
  focusEventId?: string | null;
};

export function ParticipationPassView({
  passes,
  demoAccessByPassId,
  previewBanner,
  focusEventId = null,
}: Props) {
  const [activeTab, setActiveTab] = useState<PassTabId>("upcoming");
  const focusPass = focusEventId ? passes.find((p) => p.eventId === focusEventId) ?? null : null;
  const [selectedPassId, setSelectedPassId] = useState<string | null>(
    () => focusPass?.id ?? getNextPass(passes, new Date())?.id ?? passes[0]?.id ?? null
  );
  const [isPassDetailOpen, setIsPassDetailOpen] = useState(false);

  // 申し込んだイベントのパスは、スマホでもすぐ開いて見せる。
  useEffect(() => {
    if (!focusPass) return;
    if (window.matchMedia("(max-width: 1099px)").matches) setIsPassDetailOpen(true);
    // 最初の一度だけ。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isEmpty = passes.length === 0;

  const tabPasses = useMemo(
    () => filterPassesByTab(passes, activeTab),
    [passes, activeTab]
  );

  const nextPass = useMemo(
    () =>
      activeTab === "upcoming" ? getNextPass(tabPasses, new Date()) : null,
    [activeTab, tabPasses]
  );

  const otherPasses = useMemo(
    () =>
      activeTab === "upcoming"
        ? getOtherPasses(tabPasses, nextPass?.id ?? null)
        : tabPasses,
    [activeTab, tabPasses, nextPass]
  );

  const selectedPass =
    passes.find((p) => p.id === selectedPassId) ?? nextPass ?? passes[0] ?? null;

  const selectedDemoAccess =
    selectedPass && demoAccessByPassId
      ? demoAccessByPassId[selectedPass.id]
      : undefined;

  const selectPass = (id: string) => {
    setSelectedPassId(id);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1099px)").matches) {
      setIsPassDetailOpen(true);
    }
  };

  const openPass = (id: string) => {
    setSelectedPassId(id);
    setIsPassDetailOpen(true);
  };

  const closeDetail = () => {
    setIsPassDetailOpen(false);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-[1200px] flex-col px-4 pb-3 pt-0 min-[1100px]:px-7 min-[1100px]:pb-3 min-[1100px]:pt-1">
      {previewBanner ? (
        <div className="mb-2 shrink-0 rounded-[10px] border border-[#c8dece] bg-[#eef8e8] px-3 py-2 text-[12px] font-medium text-[#2d5a38]">
          {previewBanner}
          <span className="ml-2 font-normal text-[#5a665c]">
            切替:{" "}
            <a className="underline underline-offset-2" href="/pass?preview=online-waiting">
              オンライン・表示前
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/pass?preview=online-visible">
              オンライン・表示中
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/pass?preview=hybrid-visible">
              ハイブリッド
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/pass">
              解除
            </a>
          </span>
        </div>
      ) : null}

      {/* モバイル用：見出し＋タブ */}
      <header className="mb-1.5 shrink-0 min-[1100px]:hidden">
        <h1 className="text-[18px] font-semibold tracking-tight text-[#1a2818]">
          参加パス
        </h1>
        <p className="mt-0.5 text-[12px] leading-snug text-[#5a665c]">
          申し込み済み・取得済みのイベント参加パスを確認できます
        </p>
      </header>

      {/* 会場での受付（もとのチェックイン画面）。スマホで使うものなので PC では出さない */}
      <PassCheckinActions className="mb-3 shrink-0 min-[1100px]:hidden" />

      <ParticipationPassTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        className="mb-2.5 min-[1100px]:hidden"
      />

      {isEmpty ? (
        <>
          {/* PC空状態：見出しを上に、カード同士を同じ高さで並べる */}
          <div className="hidden min-[1100px]:flex min-[1100px]:min-h-0 min-[1100px]:flex-1 min-[1100px]:flex-col">
            <div className="shrink-0">
              <h1 className="text-[22px] font-semibold tracking-tight text-[#1a2818]">
                参加パス
              </h1>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[#5a665c]">
                申し込み済み・取得済みのイベント参加パスを確認できます
              </p>
              <ParticipationPassTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
                className="mt-2.5"
              />
            </div>

            <div className="mt-3 grid min-h-0 flex-1 grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)] items-stretch gap-7">
              <ParticipationPassEmptyState activeTab={activeTab} variant="pc" />
              <ParticipationPassEmptyDetail />
            </div>
          </div>

          <div className="min-[1100px]:hidden">
            <ParticipationPassEmptyState activeTab={activeTab} variant="mobile" />
          </div>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 min-[1100px]:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)] min-[1100px]:items-start min-[1100px]:gap-7">
          <section aria-label="参加パス一覧" className="min-w-0 space-y-3">
            <div className="hidden min-[1100px]:block">
              <h1 className="text-[22px] font-semibold tracking-tight text-[#1a2818]">
                参加パス
              </h1>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[#5a665c]">
                申し込み済み・取得済みのイベント参加パスを確認できます
              </p>
              <ParticipationPassTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
                className="mt-2.5"
              />
            </div>

            {activeTab === "upcoming" && nextPass && (
              <div>
                <h2 className="mb-1.5 text-[12.5px] font-semibold text-[#3a4840]">
                  次の参加予定
                </h2>
                <PassListCard
                  pass={nextPass}
                  size="featured"
                  selected={selectedPassId === nextPass.id}
                  onSelect={() => selectPass(nextPass.id)}
                  onOpenPass={() => openPass(nextPass.id)}
                />
              </div>
            )}

            {otherPasses.length > 0 && (
              <div>
                <h2 className="mb-1.5 text-[12.5px] font-semibold text-[#3a4840]">
                  {activeTab === "upcoming"
                    ? "その他の参加予定"
                    : activeTab === "today"
                      ? "本日の参加パス"
                      : "過去の参加パス"}
                </h2>
                <div className="space-y-2">
                  {otherPasses.map((pass) => (
                    <PassListCard
                      key={pass.id}
                      pass={pass}
                      size="compact"
                      selected={selectedPassId === pass.id}
                      onSelect={() => selectPass(pass.id)}
                      onOpenPass={() => openPass(pass.id)}
                    />
                  ))}
                </div>
              </div>
            )}

            {tabPasses.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#d8e2d8] bg-white/60 px-6 py-10 text-center">
                <p className="text-[14px] font-medium text-[#3a4840]">
                  {activeTab === "today"
                    ? "本日開催の参加パスはありません"
                    : activeTab === "history"
                      ? "参加履歴はまだありません"
                      : "これからの参加予定はありません"}
                </p>
                <p className="mt-2 text-[12.5px] text-[#6a7468]">
                  別のタブに参加パスがあるかもしれません
                </p>
              </div>
            )}
          </section>

          <aside
            aria-label="選択中の参加パス"
            className="hidden min-h-0 min-w-0 min-[1100px]:flex min-[1100px]:flex-col"
          >
            <PassDetailPanel
              pass={selectedPass}
              onClose={closeDetail}
              demoAccess={selectedDemoAccess}
            />
          </aside>
        </div>
      )}

      <PassDetailDrawer
        open={isPassDetailOpen}
        pass={selectedPass}
        onClose={closeDetail}
        demoAccess={selectedDemoAccess}
      />
    </div>
  );
}
