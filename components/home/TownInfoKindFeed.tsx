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
  type MachiKindTab,
} from "@/lib/machi/feed";
import { MachiFeedCard } from "@/components/machi/MachiFeedCard";
import { FeedLoadError } from "@/components/home/FeedLoadError";

type Props = {
  kind: "store" | "volunteer" | "kitchen" | "game";
  searchQuery: string;
};

export function TownInfoKindFeed({ kind, searchQuery }: Props) {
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
        fetchJsonArray<StoreRecord>("/api/stores?limit=50").then((result) => {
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

  const items = useMemo(() => {
    if (kind === "game") {
      const q = searchQuery.trim().toLowerCase();
      return games
        .map(gameToMachiItem)
        .filter((item) => {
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
        if (!q) return true;
        const hay = `${item.title} ${item.areaLabel} ${item.tags.join(" ")}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return filterMachiFeed(feed, {
      chip: "all",
      category: "",
      area: "",
      query: searchQuery,
      kindTab,
    });
  }, [kind, stores, volunteers, games, searchQuery, kindTab]);

  const title =
    kind === "store"
      ? "お店"
      : kind === "volunteer"
        ? "ボランティア・出店者募集"
        : kind === "game"
          ? "ゲーム"
          : "キッチンカー";

  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex items-end justify-between">
        <h2 className="text-[15px] font-semibold text-[#1e2818]">{title}</h2>
        <span className="text-[12px] text-[#8a9088]">
          {loading ? "読み込み中…" : `${items.length}件`}
        </span>
      </div>
      {kind === "game" ? (
        // QR を読めないときは、会場で聞いた参加コードを入れて参加できる。
        <Link
          href="/play/code"
          className="flex items-center justify-between rounded-[14px] border border-[#cfe3d6] bg-[#f4faf6] px-4 py-3 text-[13px] font-semibold text-[#1f7a4a]"
        >
          <span>参加コードを持っている方はこちら</span>
          <span aria-hidden>→</span>
        </Link>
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
