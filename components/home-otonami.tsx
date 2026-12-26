"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { fetchJsonArray } from "@/lib/fetch-json-array";
import type { Event } from "@/lib/db/types";
import { isSeasonalPickingEvent } from "@/lib/event-dates";
import type { CategoryKey } from "@/lib/categories";
import type { StoreRecord } from "@/lib/stores/types";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import { FeedLoadError } from "@/components/home/FeedLoadError";
import { getRegionPreference, setRegionPreference } from "@/lib/area-preference-storage";
import { useRegionPreference } from "@/hooks/use-region-preference";
import { getCategoryPrefs } from "@/lib/category-preference-storage";
import {
  searchEvents,
  filterEventsByRegion,
  getEventsByDateRange,
} from "@/lib/events";
import { getPrimaryCategory, inferCategoryKeys } from "@/lib/inferCategory";
import { MobileCompactSearch } from "@/components/home/mobile/MobileCompactSearch";
import { MobileDiscoverHub, MobileRegionPill } from "@/components/home/mobile/MobileDiscoverHub";
import { PcAreaSidebar } from "@/components/home/pc/PcAreaSidebar";
import {
  PcTownFilterBar,
  type TownTimeRange,
  type TownSortMode,
} from "@/components/home/pc/PcTownFilterBar";
import { PcRecommendedRow } from "@/components/home/pc/PcRecommendedRow";
import { MobileTownFilterBar } from "@/components/home/mobile/MobileTownFilterBar";
import { MobileRecommendedCarousel } from "@/components/home/mobile/MobileRecommendedCarousel";
import { MobileFeaturedBanner } from "@/components/home/mobile/MobileFeaturedBanner";
import { MobileNewArrivals } from "@/components/home/mobile/MobileNewArrivals";
import { MobileCouponStores } from "@/components/home/mobile/MobileCouponStores";
import { ListingStartCard } from "@/components/listing-start/ListingStartCard";
import type { FeaturedCoupon } from "@/lib/stores/coupon-shared";
import { TownInfoKindFeed } from "@/components/home/TownInfoKindFeed";
import { TownGallery } from "@/components/home/TownGallery";
import type { PublicOrganizerGame } from "@/lib/organizer/public-games";

const KIND_KEYS = new Set(["all", "event", "store", "volunteer", "kitchen", "game"]);

/** ホームの一覧の控え（このタブの中だけ・メモリだけ）。戻ってきたときにすぐ出すため */
const homeListCache: {
  events?: Event[];
  stores?: StoreRecord[];
  volunteers?: VolunteerRoleWithEvent[];
  games?: PublicOrganizerGame[];
} = {};

export function HomeOtonami() {
  const searchParams = useSearchParams();
  const prefecture = searchParams.get("prefecture") ?? "";
  const city = searchParams.get("city") ?? "";
  const kindParam = searchParams.get("kind") ?? "";
  const { label: savedRegionLabel, preference: savedRegion } = useRegionPreference();
  const effectiveArea = prefecture || city || savedRegionLabel || savedRegion.prefecture;

  // 前に読んだ一覧（お店のページから戻ったとき、読み直しを待たずにすぐ出す。裏で読み直す）
  const cached = homeListCache;
  const [rawEvents, setAllEvents] = useState<Event[]>(() => cached.events ?? []);
  // いちご狩りの季節などはお店（味覚狩り）で見せるので、イベントとしては数えない・並べない
  const allEvents = useMemo(() => rawEvents.filter((e) => !isSeasonalPickingEvent(e)), [rawEvents]);
  const [stores, setStores] = useState<StoreRecord[]>(() => cached.stores ?? []);
  const [volunteers, setVolunteers] = useState<VolunteerRoleWithEvent[]>(() => cached.volunteers ?? []);
  const [games, setGames] = useState<PublicOrganizerGame[]>(() => cached.games ?? []);
  const [eventsLoading, setEventsLoading] = useState(() => !cached.events);
  const [storesLoading, setStoresLoading] = useState(() => !cached.stores);
  const [volunteersLoading, setVolunteersLoading] = useState(() => !cached.volunteers);
  const [gamesLoading, setGamesLoading] = useState(() => !cached.games);
  const [eventsError, setEventsError] = useState(false);
  const [storesError, setStoresError] = useState(false);
  const [volunteersError, setVolunteersError] = useState(false);
  const [gamesError, setGamesError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [categoryPrefs, setCategoryPrefsState] = useState<CategoryKey[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeChip, setActiveChip] = useState(() =>
    KIND_KEYS.has(kindParam) ? kindParam : "all",
  );
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [timeRange, setTimeRange] = useState<TownTimeRange>("all");
  const [sortMode, setSortMode] = useState<TownSortMode>("recommended");
  const [showEnded, setShowEnded] = useState(false);

  useEffect(() => {
    if (KIND_KEYS.has(kindParam)) {
      setActiveChip(kindParam);
    }
  }, [kindParam]);

  useEffect(() => {
    setCategoryPrefsState(getCategoryPrefs());
  }, []);
  useEffect(() => {
    if (!prefecture) return;
    const current = getRegionPreference();
    setRegionPreference({
      prefecture,
      city: city || current.city,
      setAsHome: current.setAsHome,
    });
  }, [prefecture, city]);

  // ホームの「クーポンがあるお店」。読めなくてもほかの表示には関係ないので、失敗したら出さないだけ
  const [featuredCoupons, setFeaturedCoupons] = useState<FeaturedCoupon[]>([]);
  useEffect(() => {
    let cancelled = false;
    void fetchJsonArray<FeaturedCoupon>("/api/coupons/featured").then((result) => {
      if (!cancelled && result.ok) setFeaturedCoupons(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const couponStoreIds = useMemo(() => new Set(featuredCoupons.map((c) => c.store.id)), [featuredCoupons]);

  useEffect(() => {
    let cancelled = false;

    // 前に読んだ一覧があれば、それを出したまま裏で読み直す（読みこみ中の表示に戻さない）
    if (!homeListCache.events) setEventsLoading(true);
    if (!homeListCache.stores) setStoresLoading(true);
    if (!homeListCache.volunteers) setVolunteersLoading(true);
    if (!homeListCache.games) setGamesLoading(true);
    setEventsError(false);
    setStoresError(false);
    setVolunteersError(false);
    setGamesError(false);

    void fetchJsonArray<Event>("/api/events?limit=100").then((result) => {
      if (cancelled) return;
      if (result.ok) {
        homeListCache.events = result.data;
        setAllEvents(result.data);
        setEventsError(false);
      } else {
        setEventsError(true);
      }
      setEventsLoading(false);
    });

    void fetchJsonArray<StoreRecord>("/api/stores?limit=500").then((result) => {
      if (cancelled) return;
      if (result.ok) {
        homeListCache.stores = result.data;
        setStores(result.data);
        setStoresError(false);
      } else {
        setStoresError(true);
      }
      setStoresLoading(false);
    });

    void fetchJsonArray<VolunteerRoleWithEvent>("/api/volunteer/roles").then(
      (result) => {
        if (cancelled) return;
        if (result.ok) {
          homeListCache.volunteers = result.data;
          setVolunteers(result.data);
          setVolunteersError(false);
        } else {
          setVolunteersError(true);
        }
        setVolunteersLoading(false);
      },
    );

    void fetchJsonArray<PublicOrganizerGame>("/api/games?limit=50").then((result) => {
      if (cancelled) return;
      if (result.ok) {
        homeListCache.games = result.data;
        setGames(result.data);
        setGamesError(false);
      } else {
        setGamesError(true);
      }
      setGamesLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryTownData = useCallback(() => {
    setReloadKey((n) => n + 1);
  }, []);

  const hasTownItems =
    allEvents.length > 0 || stores.length > 0 || volunteers.length > 0 || games.length > 0;
  const bootLoading =
    eventsLoading && storesLoading && volunteersLoading && gamesLoading && !hasTownItems;
  const eventsSectionLoading = eventsLoading && allEvents.length === 0;

  // 種類のタイルに出す件数（これからのイベント・お店・キッチンカー・受付中の募集・ゲーム）。読みこみ中は出さない
  const [todayYmd] = useState(() => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const kindCounts = useMemo(() => {
    const today = todayYmd;
    const counts: Partial<Record<string, number>> = {};
    if (!eventsLoading) {
      counts.event = allEvents.filter((e) => ((e.endDate || e.date) ?? "").slice(0, 10) >= today).length;
    }
    if (!storesLoading) {
      counts.store = stores.filter((s) => s.kind !== "kitchen_car").length;
      counts.kitchen = stores.filter((s) => s.kind === "kitchen_car").length;
    }
    if (!volunteersLoading) counts.volunteer = volunteers.filter((v) => !v.vendor?.deadlinePassed).length;
    if (!gamesLoading) counts.game = games.length;
    return counts;
  }, [allEvents, stores, volunteers, games, eventsLoading, storesLoading, volunteersLoading, gamesLoading, todayYmd]);
  // ホームの地域（スマホ）。保存している都道府県から始め、選んだら覚えておく
  const [hubPref, setHubPref] = useState("");
  useEffect(() => {
    setHubPref(prefecture || savedRegion.prefecture || "");
  }, [prefecture, savedRegion.prefecture]);
  const handleHubPrefChange = useCallback((p: string) => {
    setHubPref(p);
    setRegionPreference({ prefecture: p, city: "", setAsHome: true });
  }, []);
  const areaEvents = useMemo(
    () => (hubPref ? allEvents.filter((e) => e.prefecture === hubPref || (e.location ?? "").startsWith(hubPref)) : allEvents),
    [allEvents, hubPref],
  );
  const areaStores = useMemo(
    () => (hubPref ? stores.filter((s) => (s.address ?? "").startsWith(hubPref)) : stores),
    [stores, hubPref],
  );
  const townLoadError = eventsError || storesError || volunteersError || gamesError;

  const isTownKindView =
    activeChip === "store" ||
    activeChip === "volunteer" ||
    activeChip === "kitchen" ||
    activeChip === "game";
  const isEventFocused = activeChip === "event";

  const hasActiveFilter =
    searchQuery !== "" ||
    (activeChip !== "all" && !isTownKindView) ||
    selectedCategory !== "" ||
    selectedArea !== "" ||
    timeRange !== "all";

  const isDefaultFilters =
    activeChip === "all" &&
    searchQuery === "" &&
    selectedCategory === "" &&
    selectedArea === "" &&
    timeRange === "all" &&
    sortMode === "recommended";

  const filteredEvents = useMemo((): Event[] => {
    if (isTownKindView) return [];
    let result = [...allEvents];
    if (searchQuery) result = searchEvents(result, searchQuery);
    if (timeRange === "today") result = getEventsByDateRange(result, "today");
    if (timeRange === "weekend") result = getEventsByDateRange(result, "weekend");
    if (selectedCategory) {
      result = result.filter((e) => {
        if (selectedCategory === "volunteer") {
          const keys = inferCategoryKeys(e);
          return keys.includes("volunteer") || getPrimaryCategory(e) === "volunteer";
        }
        return getPrimaryCategory(e) === selectedCategory;
      });
    }
    if (selectedArea) result = filterEventsByRegion(result, selectedArea, undefined);
    return result;
  }, [
    allEvents,
    searchQuery,
    timeRange,
    selectedCategory,
    selectedArea,
    isTownKindView,
  ]);

  const handleChipClick = useCallback((key: string) => {
    setActiveChip((prev) => {
      const next = prev === key ? "all" : key;
      if (next === "all") {
        setSelectedCategory("");
        setSelectedArea("");
        setSearchQuery("");
      }
      return next;
    });
  }, []);

  const handleSelectCategory = useCallback((key: string) => {
    setSelectedCategory(key);
    setActiveChip("all");
  }, []);

  const handleSelectArea = useCallback((area: string) => {
    setSelectedArea(area);
  }, []);

  const handleResetFilters = useCallback(() => {
    setActiveChip("all");
    setSelectedCategory("");
    setSelectedArea("");
    setSearchQuery("");
    setTimeRange("all");
    setSortMode("recommended");
  }, []);


  return (
    <div className="min-h-screen-dvh min-[900px]:bg-[#fbfcf9]">
      {/* PC（900px以上）：スマホと同じ形（検索と地域 → アイコンのタブ → 目的の列）を広く。右に近日のイベントとクーポン */}
      <main className="mx-auto hidden max-w-[1280px] space-y-5 bg-[#fbfcf9] px-8 py-5 pb-6 min-[900px]:block">
        <div className="flex items-center gap-3">
          <div className="min-w-0 max-w-[620px] flex-1">
            <MobileCompactSearch searchQuery={searchQuery} onSearchQueryChange={setSearchQuery} />
          </div>
          <MobileRegionPill stores={stores} pref={hubPref} onPrefChange={handleHubPrefChange} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_260px] items-start gap-6 min-[1180px]:grid-cols-[minmax(0,1fr)_300px] min-[1180px]:gap-8">
          <div className="min-w-0 space-y-5">
            <MobileDiscoverHub
              pc
              stores={stores}
              loading={storesLoading}
              pref={hubPref}
              activeChip={activeChip}
              onChipClick={handleChipClick}
              kindCounts={kindCounts}
              events={areaEvents}
              tabsOnly={hasActiveFilter}
            />
            {/* 種類（イベント・キッチンカーなど）を選んだときと検索中は、前と同じ絞りこみと一覧 */}
            {activeChip !== "all" || hasActiveFilter ? (
              <>
                <PcTownFilterBar
                  selectedArea={selectedArea}
                  onAreaChange={handleSelectArea}
                  timeRange={timeRange}
                  onTimeRangeChange={setTimeRange}
                  sortMode={sortMode}
                  onSortChange={setSortMode}
                  showEnded={showEnded}
                  onShowEndedChange={setShowEnded}
                  onReset={handleResetFilters}
                  isDefault={isDefaultFilters}
                />
                {isTownKindView ? (
                  <TownInfoKindFeed
                    kind={activeChip as "store" | "volunteer" | "kitchen" | "game"}
                    searchQuery={searchQuery}
                    area={selectedArea}
                    timeRange={timeRange}
                  />
                ) : (
                  <>
                    {townLoadError ? (
                      <FeedLoadError
                        message={hasTownItems ? "一部の情報を読み込めませんでした" : "まちの情報を読み込めませんでした"}
                        onRetry={retryTownData}
                      />
                    ) : null}
                    {!(townLoadError && !hasTownItems) ? (
                      <PcRecommendedRow
                        events={allEvents}
                        stores={stores}
                        volunteers={volunteers}
                        games={games}
                        filteredEvents={filteredEvents}
                        hasActiveFilter={hasActiveFilter}
                        eventOnlyFilter={isEventFocused}
                        loading={bootLoading}
                        areaPreference={effectiveArea}
                        categoryPrefs={categoryPrefs}
                        searchQuery={searchQuery}
                        selectedArea={selectedArea}
                        title="見つかったもの"
                        columns={4}
                        hideTabs
                        sortMode={sortMode}
                        includeEnded={showEnded}
                      />
                    ) : null}
                  </>
                )}
              </>
            ) : null}
          </div>

          <aside className="sticky top-[68px] space-y-6">
            <PcAreaSidebar events={areaEvents} loading={eventsSectionLoading} coupons={featuredCoupons} />
            <ListingStartCard compact />
          </aside>
        </div>

        <TownGallery />
      </main>

      {/* モバイル（見本「まちの情報フィード」の並び） */}
      <main className="w-full space-y-4 bg-[#fbfcf9] px-3 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] pt-1 min-[900px]:hidden sm:max-w-none">
        {/* 上は1行：検索と地域。その下にタブを1列だけ（種類と体験をまとめる） */}
        <div className="flex items-center gap-2 pt-1">
          <div className="min-w-0 flex-1">
            <MobileCompactSearch searchQuery={searchQuery} onSearchQueryChange={setSearchQuery} />
          </div>
          <MobileRegionPill stores={stores} pref={hubPref} onPrefChange={handleHubPrefChange} />
        </div>
        <MobileDiscoverHub
          stores={stores}
          loading={storesLoading}
          pref={hubPref}
          activeChip={activeChip}
          onChipClick={handleChipClick}
          kindCounts={kindCounts}
          events={areaEvents}
          tabsOnly={hasActiveFilter}
          beforeRows={
            <MobileFeaturedBanner
              events={areaEvents}
              stores={areaStores}
              volunteers={volunteers}
              games={games}
              loading={bootLoading}
              areaPreference={effectiveArea}
              categoryPrefs={categoryPrefs}
            />
          }
        />
        {/* 絞りこみは、種類を選んだときと検索中だけ出す */}
        {activeChip !== "all" || hasActiveFilter ? (
          <MobileTownFilterBar
            selectedCategory={selectedCategory}
            onCategoryChange={handleSelectCategory}
            selectedArea={selectedArea}
            onAreaChange={handleSelectArea}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            sortMode={sortMode}
            onSortChange={setSortMode}
            onReset={handleResetFilters}
            isDefault={isDefaultFilters}
          />
        ) : null}
        {isTownKindView ? (
          <TownInfoKindFeed
            kind={activeChip as "store" | "volunteer" | "kitchen" | "game"}
            searchQuery={searchQuery}
            area={selectedArea}
            timeRange={timeRange}
          />
        ) : (
          <>
            {townLoadError ? (
              <FeedLoadError
                message={
                  hasTownItems
                    ? "一部の情報を読み込めませんでした"
                    : "まちの情報を読み込めませんでした"
                }
                onRetry={retryTownData}
              />
            ) : null}
            {townLoadError && !hasTownItems ? null : hasActiveFilter ? (
              // 検索・絞り込み中は、条件に合うものを一覧で出す
              <MobileRecommendedCarousel
                events={allEvents}
                stores={stores}
                volunteers={volunteers}
                games={games}
                filteredEvents={filteredEvents}
                hasActiveFilter={hasActiveFilter}
                eventOnlyFilter={isEventFocused}
                loading={bootLoading}
                areaPreference={effectiveArea}
                categoryPrefs={categoryPrefs}
                searchQuery={searchQuery}
                selectedArea={selectedArea}
              />
            ) : (
              <>
                <MobileCouponStores coupons={featuredCoupons} />
                <MobileNewArrivals
                  events={allEvents}
                  stores={stores}
                  volunteers={volunteers}
                  games={games}
                  loading={bootLoading || storesLoading}
                  couponStoreIds={couponStoreIds}
                />
                <ListingStartCard />
              </>
            )}
            <TownGallery />
          </>
        )}
      </main>
    </div>
  );
}
