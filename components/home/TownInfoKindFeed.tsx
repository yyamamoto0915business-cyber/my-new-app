"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchJsonArray } from "@/lib/fetch-json-array";
import type { StoreRecord } from "@/lib/stores/types";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import type { PublicOrganizerGame } from "@/lib/organizer/public-games";
import {
  buildMachiFeed,
  filterMachiFeed,
  gameToMachiItem,
  spreadSameBrand,
  type MachiKindTab,
} from "@/lib/machi/feed";
import { MachiFeedCard } from "@/components/machi/MachiFeedCard";
import { FeedLoadError } from "@/components/home/FeedLoadError";

type Props = {
  kind: "store" | "volunteer" | "kitchen" | "game";
  searchQuery: string;
  /** 上の絞りこみで選んだ都道府県（空ならすべて） */
  area?: string;
  /** 上の絞りこみの期間（お店・教室にはあてはまらないので、選ばれていたらそう伝える） */
  timeRange?: string;
};

export function TownInfoKindFeed({ kind, searchQuery, area = "", timeRange = "all" }: Props) {
  /** お店・教室のカテゴリ（体験・教室・カフェなど）。空ならすべて */
  const [storeCategory, setStoreCategory] = useState("");
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerRoleWithEvent[]>([]);
  const [games, setGames] = useState<PublicOrganizerGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);

    const tasks: Promise<boolean>[] = [];

    if (kind === "store" || kind === "kitchen") {
      tasks.push(
        fetchJsonArray<StoreRecord>("/api/stores?limit=300").then((result) => {
          if (cancelled) return result.ok;
          if (result.ok) setStores(result.data);
          return result.ok;
        }),
      );
    }
    if (kind === "volunteer") {
      tasks.push(
        fetchJsonArray<VolunteerRoleWithEvent>("/api/volunteer/roles").then(
          (result) => {
            if (cancelled) return result.ok;
            if (result.ok) setVolunteers(result.data);
            return result.ok;
          },
        ),
      );
    }
    if (kind === "game") {
      tasks.push(
        fetchJsonArray<PublicOrganizerGame>("/api/games?limit=50").then((result) => {
          if (cancelled) return result.ok;
          if (result.ok) setGames(result.data);
          return result.ok;
        }),
      );
    }

    void Promise.all(tasks).then((oks) => {
      if (cancelled) return;
      setError(oks.some((ok) => !ok));
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [kind, reloadKey]);

  const retry = useCallback(() => {
    setReloadKey((n) => n + 1);
  }, []);

  const kindTab: MachiKindTab =
    kind === "store" ? "store" : kind === "volunteer" ? "volunteer" : "all";

  const baseItems = useMemo(() => {
    if (kind === "game") {
      const q = searchQuery.trim().toLowerCase();
      return games
        .map(gameToMachiItem)
        .filter((item) => {
          if (area && !item.areaLabel.includes(area)) return false;
          if (!q) return true;
          const hay = `${item.title} ${item.areaLabel} ${item.tags.join(" ")}`.toLowerCase();
          return hay.includes(q);
        });
    }
    const feed = buildMachiFeed(stores, volunteers);
    if (kind === "kitchen") {
      const q = searchQuery.trim().toLowerCase();
      return feed.filter((item) => {
        if (item.kind !== "kitchen_car") return false;
        if (area && !item.areaLabel.includes(area)) return false;
        if (!q) return true;
        const hay = `${item.title} ${item.areaLabel} ${item.tags.join(" ")}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return filterMachiFeed(feed, {
      chip: "all",
      category: "",
      area,
      query: searchQuery,
      kindTab,
    });
  }, [kind, stores, volunteers, games, searchQuery, kindTab, area]);

  /** いま出ているお店のカテゴリ（多い順）。2つ以上あるときだけ札を出す */
  const storeCategories = useMemo(() => {
    if (kind !== "store") return [];
    const counts = new Map<string, number>();
    for (const item of baseItems) counts.set(item.kindLabel, (counts.get(item.kindLabel) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [kind, baseItems]);

  const activeStoreCategory = storeCategories.some(([c]) => c === storeCategory) ? storeCategory : "";
  const items = useMemo(
    () =>
      kind === "store"
        ? spreadSameBrand(activeStoreCategory ? baseItems.filter((i) => i.kindLabel === activeStoreCategory) : baseItems)
        : baseItems,
    [kind, baseItems, activeStoreCategory],
  );

  const title =
    kind === "store"
      ? "お店・教室"
      : kind === "volunteer"
        ? "ボランティア・出店者募集"
        : kind === "game"
          ? "ゲーム"
          : "キッチンカー";

  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[15px] font-semibold text-[#1e2818]">{title}</h2>
          <span className="text-[12px] text-[#8a9088]">
            {loading ? "読み込み中…" : `${items.length}件`}
          </span>
        </div>
        {kind === "game" ? (
          // QR を読めないときは、会場で聞いた参加コードを入れて参加できる（手で入れる入口はここだけ）。
          <Link
            href="/play/code"
            className="-my-2 inline-flex items-center py-2 text-[12.5px] font-semibold text-[#1f7a4a] underline-offset-2 hover:underline"
          >
            参加コードで入る<span aria-hidden className="ml-0.5">›</span>
          </Link>
        ) : null}
      </div>
      {kind === "store" && !loading && storeCategories.length >= 2 ? (
        // カテゴリで絞りこむ札（横にすべらせる）
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label="カテゴリで絞りこむ">
          {[["", baseItems.length] as [string, number], ...storeCategories].map(([cat, count]) => {
            const on = activeStoreCategory === cat;
            return (
              <button
                key={cat || "all"}
                type="button"
                onClick={() => setStoreCategory(cat)}
                aria-pressed={on}
                className={
                  on
                    ? "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#173f2c] px-3 text-[12.5px] font-bold text-[#f6ebc8]"
                    : "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#dfe5dd] bg-white px-3 text-[12.5px] font-semibold text-[#2f4a3b]"
                }
              >
                {cat || "すべて"}
                <span className={on ? "text-[11px] text-[#f6ebc8]/80" : "text-[11px] text-[#8a9088]"}>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      {kind === "store" && timeRange !== "all" ? (
        <p className="text-[11.5px] text-[#8a9088]">お店・教室はいつでも行けるので、期間では絞りこまずに出しています。</p>
      ) : null}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[4/5] animate-pulse rounded-[14px] bg-[#e8eee8]"
            />
          ))}
        </div>
      ) : error && items.length === 0 ? (
        <FeedLoadError
          message={`${title}を読み込めませんでした`}
          onRetry={retry}
        />
      ) : items.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-[#ddd6cc] bg-white px-4 py-10 text-center text-[13px] text-[#8a9088]">
          条件に合う{title}はまだありません
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 min-[900px]:gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <MachiFeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
