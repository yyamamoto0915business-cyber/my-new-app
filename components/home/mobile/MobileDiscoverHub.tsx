"use client";

import { EVENT_KINDS, eventKindOf, type EventKindKey } from "@/lib/events/kinds";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { MapPin, ChevronDown, ChevronRight } from "lucide-react";
import { genreByKey, type StoreGenreKey } from "@/lib/stores/genres";
import { cn } from "@/lib/utils";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import type { StoreRecord } from "@/lib/stores/types";
import type { Event } from "@/lib/db/types";
import { getEventStatus } from "@/lib/events";
import { getJstTodayYmd } from "@/lib/jst-date";
import { EventThumbnail } from "@/components/event-thumbnail";

/** 「埼玉県羽生市…」→ 都道府県と市区町村 */
function splitAddress(address: string | null): { pref: string; city: string } {
  const a = (address ?? "").trim();
  const m = a.match(/^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)(.+?[市区町村郡])?/);
  return { pref: m?.[1] ?? "", city: m?.[2] ?? "" };
}

const textOf = (s: StoreRecord) => [s.name, s.category, s.tagline, s.description].filter(Boolean).join(" ");

/** 小分け（タブを押したあとに出す札） */
type Sub = { key: string; label: string; re: RegExp };
/** アイコンのタブ（何をするか）。何が増えても変えなくてすむ大きな分け方にして、細かい種類は小分けで出す */
type Tab = { key: string; icon: string; label: string; subs?: Sub[]; match: (s: StoreRecord, t: string) => boolean };
const sub = (key: string, label: string, re: RegExp): Sub => ({ key, label, re });
const CRAFT_SUBS = [
  sub("pottery", "陶芸", /陶芸|ろくろ|陶房/),
  sub("glass", "ガラス", /ガラス|とんぼ玉|切子|ステンドグラス/),
  sub("ring", "指輪・アクセ", /指輪|リング|彫金|アクセサリー/),
  sub("leather", "レザー", /レザー|革小物|本革/),
  sub("aroma", "香り・キャンドル", /香水|アロマ|キャンドル|ハーバリウム/),
];
const FRUIT_SUBS = [sub("strawberry", "いちご", /いちご|苺/), sub("grape", "ぶどう", /ぶどう/), sub("blueberry", "ブルーベリー", /ブルーベリー/)];
const FOOD_SUBS = [
  sub("soba", "そば・うどん", /そば打ち|うどん打ち|手打ち/),
  sub("bake", "パン・お菓子", /パン教室|たい焼き|和菓子|お菓子/),
  sub("sample", "食品サンプル", /食品サンプル/),
];
const SPOT_SUBS = [
  sub("onsen", "温泉", /温泉|湯|スパ|サウナ/),
  sub("aquarium", "水族館", /水族館/),
  sub("view", "展望台", /展望/),
  sub("boat", "船", /屋形船|クルーズ|遊覧/),
];
const OUTDOOR_SUBS = [
  sub("river", "川あそび", /ラフティング|SUP|カヌー|川/),
  sub("fish", "釣り", /釣り|釣場/),
  sub("horse", "乗馬", /乗馬|ホーストレッキング/),
  sub("camp", "キャンプ", /キャンプ|グランピング|BBQ/),
];
const JAPAN_SUBS = [
  sub("tea", "茶道", /茶道|抹茶/),
  sub("kimono", "着物", /着物|浴衣/),
  sub("dye", "藍染", /藍染|染め/),
  sub("mizuhiki", "水引・和紙", /水引|折形|和紙/),
];
const anyOf = (subs: Sub[]) => (_s: StoreRecord, t: string) => subs.some((x) => x.re.test(t));
// 名前とアイコンは作る画面と同じもの（lib/stores/genres.ts）。お店がタブを選んでいればそれを使い、なければ言葉から推し量る
const genreTab = (key: StoreGenreKey, subs: Sub[] | undefined, guess: Tab["match"]): Tab => {
  const g = genreByKey(key)!;
  return { key, icon: g.icon, label: g.label, subs, match: (s, t) => (s.genre ? s.genre === key : guess(s, t)) };
};
const TABS: Tab[] = [
  { key: "all", icon: "✨", label: "すべて", match: () => true },
  genreTab("craft", CRAFT_SUBS, (s, t) => s.category === "体験・教室" && (anyOf(CRAFT_SUBS)(s, t) || /ハンドメイド|クラフト|レジン|押し花|押花|ビーズ|パワーストーン|クレイ/.test(t))),
  genreTab("fruit", FRUIT_SUBS, (_s, t) => /いちご狩り|苺狩り|ぶどう狩り|ブルーベリー|果樹園|味覚狩り|いちご農園/.test(t)),
  genreTab("food", FOOD_SUBS, anyOf(FOOD_SUBS)),
  genreTab("spot", SPOT_SUBS, (s) => s.category === "宿・観光"),
  genreTab("outdoor", OUTDOOR_SUBS, (s, t) => s.category !== "宿・観光" && /ラフティング|SUP|カヌー|釣り|釣場|乗馬|キャンプ|グランピング|アスレチック/.test(t)),
  genreTab("japan", JAPAN_SUBS, anyOf(JAPAN_SUBS)),
  genreTab("shop", undefined, (s, t) => (s.category !== "体験・教室" && s.category !== "宿・観光") || /カフェ|雑貨|ベーカリー|コワーキング/.test(s.category ?? "") || /^(カフェ|パン屋)/.test(t)),
];
/** 小分けに当てはまるか：選んだ種類があればそれ、なければ言葉から */
const inSub = (s: StoreRecord, t: string, sb: Sub) => (s.genreSub ? s.genreSub === sb.key : sb.re.test(t));

/** 「3,000円くらいから」の一番安い値段 */
function minYen(t: string): number | null {
  const all = [...t.matchAll(/(\d{1,2},?\d{3})円/g)].map((m) => Number(m[1].replace(",", "")));
  return all.length ? Math.min(...all) : null;
}

/** 目的の列（だれと・いつ） */
type Purpose = { key: string; icon: string; eyebrow: string; title: string; match: (s: StoreRecord, t: string, month: number) => boolean };
const PURPOSES: Purpose[] = [
  { key: "season", icon: "🍓", eyebrow: "IN SEASON", title: "いまが旬", match: (_s, t, m) => (m >= 12 || m <= 5 ? /いちご|苺/.test(t) : /ブルーベリー|ラフティング|SUP|川/.test(t)) },
  { key: "rain", icon: "☔", eyebrow: "RAINY DAY", title: "雨の日でも楽しめる", match: (_s, t) => /陶芸|ガラス|指輪|アクセサリー|香水|アロマ|キャンドル|水族館|温泉|展望|レザー|そば打ち|食品サンプル/.test(t) && !/ラフティング|SUP|いちご狩り|釣り/.test(t) },
  { key: "kids", icon: "👨‍👩‍👧", eyebrow: "WITH KIDS", title: "子どもと行ける", match: (_s, t) => /([3-6])歳から|親子|家族で|子どもと|ファミリー/.test(t) },
  { key: "pair", icon: "💑", eyebrow: "FOR TWO", title: "デート・ふたりで", match: (_s, t) => /ペア|カップル|ふたり|デート/.test(t) },
  { key: "short", icon: "⏱️", eyebrow: "QUICK", title: "1時間でできる", match: (_s, t) => /[：:]約(30|40|50)分|[：:]約1時間(?!30)/.test(t) },
  { key: "cheap", icon: "💴", eyebrow: "UNDER ¥3,000", title: "3,000円以下", match: (_s, t) => { const y = minYen(t); return y != null && y <= 3000; } },
];

/** 「目的から探す」の札に出す短い名前 */
const SHORT_TITLE: Record<string, string> = { season: "いまが旬", rain: "雨の日", kids: "子どもと", pair: "デート・ふたり", short: "1時間で", cheap: "3,000円以下" };

type Props = {
  stores: StoreRecord[];
  loading: boolean;
  /** 選んでいる地域（都道府県。空ならすべて） */
  pref: string;
  /** 種類（イベント・キッチンカー・募集・ゲーム）。all 以外を選ぶと、下は種類の一覧になりタブだけ出す */
  activeChip: string;
  onChipClick: (key: string) => void;
  kindCounts?: Partial<Record<string, number>>;
  /** 「すべて」のとき、タブのすぐ下に出すもの（注目のイベントなど） */
  beforeRows?: ReactNode;
  /** 検索中などはタブだけ出す */
  tabsOnly?: boolean;
  /** PC（900px以上）：横スクロールをやめ、4列に並べる */
  pc?: boolean;
  /** 選んだ地域のイベント。「イベント」のタブで、ほかのタブと同じ形の一覧にする */
  events?: Event[];
};

/** 種類のタブ（お店・教室以外は、別の一覧に切りかえる） */
const KIND_TABS: { key: string; icon: string; label: string }[] = [
  { key: "event", icon: "🎪", label: "イベント" },
  { key: "kitchen", icon: "🚚", label: "キッチンカー" },
  { key: "volunteer", icon: "📣", label: "募集" },
  { key: "game", icon: "🎮", label: "ゲーム" },
];

/** 地域の札（検索の横に置く） */
export function MobileRegionPill({ stores, pref, onPrefChange }: { stores: StoreRecord[]; pref: string; onPrefChange: (p: string) => void }) {
  const prefCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stores) {
      if (s.kind === "kitchen_car") continue;
      const p = splitAddress(s.address).pref;
      if (p) m.set(p, (m.get(p) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [stores]);
  return (
    <label className="relative flex h-11 shrink-0 items-center gap-1 rounded-full border border-[#e3dccb] bg-white pl-3 pr-7 text-[13px] font-bold text-[#173f2c] shadow-[0_2px_10px_rgba(22,56,40,0.06)]">
      <MapPin className="h-4 w-4 shrink-0 text-[#b08a2e]" aria-hidden />
      <span className="max-w-[5em] truncate">{pref ? pref.replace(/[都府県]$/, "") : "全国"}</span>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#8a958d]" aria-hidden />
      <select
        aria-label="地域を選ぶ"
        value={pref}
        onChange={(e) => onPrefChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">全国</option>
        {prefCounts.map(([p, n]) => (
          <option key={p} value={p}>{p}（{n}件）</option>
        ))}
      </select>
    </label>
  );
}

/** 「この地域ならでは」を探す言葉（全国とくらべて、その地域で特に多いものを拾う） */
const LOCAL_WORDS = [
  "江戸切子", "とんぼ玉", "屋形船", "人力車", "いちご狩り", "ブルーベリー", "ぶどう狩り", "和紙", "藍染", "着物", "茶道", "水引",
  "陶芸", "温泉", "水族館", "展望", "そば打ち", "うどん", "ラフティング", "カヌー", "SUP", "釣り", "乗馬", "キャンプ",
  "ガラス", "ステンドグラス", "香水", "キャンドル", "レザー", "指輪", "パン", "食品サンプル", "和菓子", "寺", "神社", "教会", "ちゃんぽん",
];
/** 季節で前に出すタブ */
function seasonBoost(key: string, month: number): number {
  if (key === "fruit" && (month >= 12 || month <= 5)) return 1;
  if (key === "outdoor" && month >= 6 && month <= 9) return 1;
  if (key === "spot" && (month >= 11 || month <= 2)) return 1;
  return 0;
}

/** カードに出す「¥3,000〜・約1時間」 */
function metaOf(t: string): string {
  const y = minYen(t);
  const d = t.match(/[：:]約(\d+時間(?:\d+分)?|\d+分)/)?.[1]; // 「体験：約1時間」だけ（「歩いて約15分」は拾わない）
  return [y != null ? `¥${y.toLocaleString()}〜` : "", d ? `約${d}` : ""].filter(Boolean).join("・");
}

function Card({ s, city, wide, pc }: { s: StoreRecord; city: string; wide?: boolean; pc?: boolean }) {
  const meta = metaOf(textOf(s));
  return (
    <Link href={`/stores/${s.id}`} className={cn("group block active:opacity-80", wide ? "" : "w-[150px] shrink-0 snap-start")}>
      <span className="relative block aspect-[4/3] overflow-hidden rounded-[12px] bg-[#eef3ef]">
        {s.coverImageUrl ? (
          <Image src={s.coverImageUrl} alt="" fill sizes={pc ? "240px" : wide ? "50vw" : "150px"} className={cn("object-cover", pc && "transition-transform duration-300 group-hover:scale-[1.04]")} unoptimized={isPartnerImageUrl(s.coverImageUrl)} />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#eef6ef] to-[#dcebdf]" aria-hidden>
            <Image src="/brand/leaf-mark.png" alt="" width={28} height={28} unoptimized className="h-7 w-7 object-contain opacity-80" />
          </span>
        )}
      </span>
      <span className={cn("mt-1.5 line-clamp-2 font-bold leading-snug text-[#1a2a20] [overflow-wrap:anywhere]", pc ? "text-[14px]" : "text-[13px]")}>{s.name}</span>
      {meta ? <span className="mt-0.5 block truncate text-[11.5px] font-semibold text-[#9a5b1e]">{meta}</span> : null}
      {city ? (
        <span className="mt-0.5 flex items-center gap-0.5 text-[11px] text-[#6b776f]">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{city}</span>
        </span>
      ) : null}
    </Link>
  );
}

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;
const dayNum = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 86400000);
const weekdayOf = (ymd: string) => new Date(`${ymd}T12:00:00+09:00`).getUTCDay();
/** イベントの小分け：今日・明日・今週末・それより先 */
type EventItem = { e: Event; ymd: string; k: EventKindKey | null };
const EVENT_SUBS: { key: string; label: string; test: (ymd: string, today: string) => boolean }[] = [
  { key: "today", label: "今日", test: (y, t) => y === t },
  { key: "tomorrow", label: "明日", test: (y, t) => dayNum(y) - dayNum(t) === 1 },
  {
    key: "weekend",
    label: "今週末",
    test: (y, t) => {
      const d = dayNum(y) - dayNum(t);
      const toSun = (7 - weekdayOf(t)) % 7;
      const wd = weekdayOf(y);
      return d >= 0 && d <= toSun && (wd === 6 || wd === 0);
    },
  },
  { key: "later", label: "来週から", test: (y, t) => dayNum(y) - dayNum(t) > (7 - weekdayOf(t)) % 7 },
];

/** イベントのカード：お店のカードと同じ形。オレンジの行は日付と時刻 */
function EventCard({ it, pc }: { it: EventItem; pc?: boolean }) {
  const { e, ymd } = it;
  const [, m, d] = ymd.split("-").map(Number);
  const time = e.startTime ? e.startTime.slice(0, 5) : "";
  return (
    <Link href={`/events/${e.id}`} className="group block active:opacity-80">
      <span className="relative block aspect-[4/3] overflow-hidden rounded-[12px] bg-[#eef3ef]">
        <EventThumbnail imageUrl={e.imageUrl} alt="" rounded="none" fill />
      </span>
      <span className={cn("mt-1.5 line-clamp-2 font-bold leading-snug text-[#1a2a20] [overflow-wrap:anywhere]", pc ? "text-[14px]" : "text-[13px]")}>{e.title}</span>
      <span className="mt-0.5 block truncate text-[11.5px] font-semibold text-[#9a5b1e]">
        {m}/{d}({WEEKDAY_JA[weekdayOf(ymd)]}){time ? ` ${time}` : ""}
      </span>
      <span className="mt-0.5 flex items-center gap-0.5 text-[11px] text-[#6b776f]">
        <MapPin className="h-3 w-3 shrink-0" aria-hidden />
        <span className="truncate">{e.location || e.prefecture || "場所未定"}</span>
      </span>
    </Link>
  );
}

/** 列の見出し：絵文字と太字で読みやすく。右に件数（押すと2列の一覧） */
function RowHeading({ icon, title, count, onMore }: { icon: string; title: string; count: number; onMore: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-1.5 text-[16px] font-bold text-[#1a2a20]">
        <span aria-hidden>{icon}</span>
        <span className="truncate">{title}</span>
      </h2>
      <button type="button" onClick={onMore} className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#eef5ef] px-2.5 py-1 text-[12px] font-bold text-[#1f5e3a]">
        {count}件
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}

const HUB_STATE_KEY = "mg-home-hub";
const HUB_SCROLL_KEY = "mg-home-hub-y";
/** 最後に「戻る・進む」をした時刻。戻ってきたときだけスクロールの位置を戻すため */
let lastPopAt = 0;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    lastPopAt = Date.now();
  });
}
function readHubState(): { tab: string; sub: string } {
  if (typeof window === "undefined") return { tab: "all", sub: "" };
  try {
    const v = JSON.parse(sessionStorage.getItem(HUB_STATE_KEY) ?? "null") as { tab?: unknown; sub?: unknown } | null;
    return { tab: typeof v?.tab === "string" ? v.tab : "all", sub: typeof v?.sub === "string" ? v.sub : "" };
  } catch {
    return { tab: "all", sub: "" };
  }
}

/** 読みこみ中：タブの列と2列のカードの形だけ出す（開いた瞬間に中身が空にならないように） */
function HubSkeleton({ pc }: { pc?: boolean }) {
  return (
    <div className={pc ? "space-y-5" : "space-y-4"} aria-hidden>
      <div className={cn("flex gap-2 overflow-hidden", pc ? "" : "-mx-3 border-b border-[#ece6d6] px-3 pb-2 pt-1.5")}>
        {Array.from({ length: 6 }).map((_, i) =>
          pc ? (
            <div key={i} className="h-10 w-24 shrink-0 animate-pulse rounded-full bg-[#eceee8]" />
          ) : (
            <div key={i} className="flex w-[58px] shrink-0 flex-col items-center gap-1.5">
              <div className="size-6 animate-pulse rounded-full bg-[#eceee8]" />
              <div className="h-2.5 w-10 animate-pulse rounded bg-[#eceee8]" />
            </div>
          ),
        )}
      </div>
      {Array.from({ length: 2 }).map((_, r) => (
        <div key={r}>
          <div className="mb-2 h-4 w-36 animate-pulse rounded bg-[#eceee8]" />
          <div className={cn("grid", pc ? "grid-cols-4 gap-4" : "grid-cols-2 gap-3")}>
            {Array.from({ length: pc ? 4 : 2 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/3] animate-pulse rounded-[12px] bg-[#eceee8]" />
                <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-[#eceee8]" />
                <div className="mt-1.5 h-2.5 w-1/2 animate-pulse rounded bg-[#eceee8]" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * まちの情報（スマホ）見本：地域を選ぶ → アイコンのタブ（何をするか）→
 * 「すべて」のときは目的の列（雨の日・子どもと…）、タブを選んだら2列の一覧。
 */
export function MobileDiscoverHub({ stores, loading, pref, activeChip, onChipClick, kindCounts, beforeRows, tabsOnly, pc, events = [] }: Props) {
  const list = useMemo(
    () => stores.filter((s) => s.kind !== "kitchen_car").map((s) => ({ s, t: textOf(s), ...splitAddress(s.address) })),
    [stores],
  );
  // 選んでいたタブ・小分けは、お店のページから戻ったときにそのまま（このタブの中だけ覚える）
  const [tab, setTab] = useState(() => readHubState().tab);
  const [subKey, setSubKey] = useState(() => readHubState().sub);
  // イベントの種類（お祭り・マルシェ…）。いつ（今日・明日…）と重ねて絞りこむ
  const [eventKind, setEventKind] = useState<EventKindKey | "">("");
  useEffect(() => {
    try {
      sessionStorage.setItem(HUB_STATE_KEY, JSON.stringify({ tab, sub: subKey }));
    } catch {
      /* 覚えられなくても動く */
    }
  }, [tab, subKey]);
  // スクロールの位置も覚え、「戻る」で来たときだけ元の位置へ（ホームを押して来たときは上から）。
  // 覚えるのはリンクを押した瞬間（移る途中で上へ戻されたあとの位置を覚えないように）
  useEffect(() => {
    if (loading) return;
    const save = (e: MouseEvent) => {
      if (window.location.pathname !== "/" || !(e.target as Element | null)?.closest?.("a[href]")) return;
      try {
        sessionStorage.setItem(HUB_SCROLL_KEY, String(Math.round(window.scrollY)));
      } catch {
        /* 覚えられなくても動く */
      }
    };
    if (Date.now() - lastPopAt < 3000) {
      const y = Number(sessionStorage.getItem(HUB_SCROLL_KEY) ?? 0);
      if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
    }
    document.addEventListener("click", save, true);
    return () => document.removeEventListener("click", save, true);
  }, [loading]);
  const today = getJstTodayYmd();
  const upcoming = useMemo<EventItem[]>(
    () =>
      events
        .filter((e) => getEventStatus(e) !== "ended")
        .map((e) => ({ e, ymd: e.date < today ? today : e.date, k: eventKindOf(e) }))
        .sort((a, b) => a.ymd.localeCompare(b.ymd) || (a.e.startTime || "").localeCompare(b.e.startTime || "")),
    [events, today],
  );
  const month = new Date().getMonth() + 1;

  const inArea = useMemo(() => list.filter((x) => !pref || x.pref === pref), [list, pref]);
  const tabCounts = useMemo(() => Object.fromEntries(TABS.map((tb) => [tb.key, inArea.filter((x) => tb.match(x.s, x.t)).length])), [inArea]);
  // タブは全国共通。ならびは「季節のもの → その地域で多い順」。0件は出さない
  const orderedTabs = useMemo(
    () => [
      TABS[0],
      ...TABS.slice(1)
        .filter((tb) => tabCounts[tb.key] > 0)
        // 季節のものは5件以上あるときだけ前に出す
        .sort(
          (a, b) =>
            (tabCounts[b.key] >= 5 ? seasonBoost(b.key, month) : 0) - (tabCounts[a.key] >= 5 ? seasonBoost(a.key, month) : 0) ||
            tabCounts[b.key] - tabCounts[a.key],
        ),
    ],
    [tabCounts, month],
  );
  // この地域ならでは：地域の中の割合が全国の1.8倍以上で、3件以上ある言葉（多い順に2つまで）
  const local = useMemo(() => {
    if (!pref || inArea.length === 0) return null;
    const scored = LOCAL_WORDS.map((w) => {
      const inN = inArea.filter((x) => x.t.includes(w)).length;
      const allN = list.filter((x) => x.t.includes(w)).length;
      const lift = allN ? inN / inArea.length / (allN / list.length) : 0;
      return { w, inN, lift };
    })
      .filter((x) => x.inN >= 3 && x.lift >= 1.8)
      .sort((a, b) => b.lift * Math.log(1 + b.inN) - a.lift * Math.log(1 + a.inN))
      .slice(0, 2);
    if (scored.length === 0) return null;
    const words = scored.map((x) => x.w);
    return { words, items: inArea.filter((x) => words.some((w) => x.t.includes(w))) };
  }, [pref, inArea, list]);
  const activeTab = TABS.find((tb) => tb.key === tab) ?? TABS[0];
  const rows = useMemo(
    () => PURPOSES.map((p) => ({ p, items: inArea.filter((x) => p.match(x.s, x.t, month)) })).filter((r) => r.items.length >= 3),
    [inArea, month],
  );
  // 「すべて」で見せる列：上の列（ならでは・前の目的の列）の先頭に出たお店は後ろに回し、列ごとに別のお店が見えるようにする。
  // PC は4列にそろえたいので、4件に満たない列は出さない
  const shownRows = useMemo(() => {
    const head = 4;
    const seen = new Set((local?.items ?? []).slice(0, head).map((x) => x.s.id));
    return rows
      .filter((r) => !pc || r.items.length >= 4)
      // 長くならないよう、列で出すのは2つまで（並びは季節 → 雨の日 → …）。残りは「目的から探す」の札にする
      .slice(0, 2)
      .map((r) => {
        const fresh = r.items.filter((x) => !seen.has(x.s.id));
        const items = [...fresh, ...r.items.filter((x) => seen.has(x.s.id))];
        items.slice(0, head).forEach((x) => seen.add(x.s.id));
        return { ...r, items };
      });
  }, [rows, local, pc]);
  const moreRows = useMemo(() => rows.filter((r) => !shownRows.some((x) => x.p.key === r.p.key)), [rows, shownRows]);

  // 下の2列の一覧：タブ、または列の「○件」を押したとき（p:目的 / local）
  const grid = useMemo(() => {
    if (tab === "local" && local) return { label: `${pref.replace(/[都府県]$/, "")}ならでは`, items: local.items };
    if (tab.startsWith("p:")) {
      const r = rows.find((x) => `p:${x.p.key}` === tab);
      if (r) return { label: r.p.title, items: r.items };
    }
    const base = inArea.filter((x) => activeTab.match(x.s, x.t));
    const sb = activeTab.subs?.find((x) => x.key === subKey);
    return { label: sb ? sb.label : activeTab.label, items: sb ? base.filter((x) => inSub(x.s, x.t, sb)) : base, base };
  }, [tab, local, rows, activeTab, inArea, pref, subKey]);

  if (loading) return <HubSkeleton pc={pc} />;

  const kindActive = activeChip !== "all";

  return (
    <div className={pc ? "space-y-5" : "space-y-4"}>
      {/* タブは1列だけ：すべて → イベント → その地域で多い体験 → キッチンカー・募集・ゲーム */}
      <nav aria-label="何をする？" className={cn("flex", pc ? "flex-wrap gap-2" : "-mx-3 gap-0.5 overflow-x-auto border-b border-[#ece6d6] px-2 scrollbar-hide")}>
        {[
          { key: "all", icon: "✨", label: "すべて", kind: false },
          { ...KIND_TABS[0], kind: false },
          ...orderedTabs.slice(1).map((tb) => ({ key: tb.key, icon: tb.icon, label: tb.label, kind: false })),
          ...KIND_TABS.slice(1).filter((k) => (kindCounts?.[k.key] ?? 1) > 0).map((k) => ({ ...k, kind: true })),
        ].map((tb) => {
          const active = tb.kind ? activeChip === tb.key : !kindActive && (tb.key === tab || (tb.key === "all" && (tab === "local" || tab.startsWith("p:"))));
          return (
            <button
              key={tb.key}
              type="button"
              onClick={() => {
                if (tb.kind) {
                  onChipClick(tb.key);
                  return;
                }
                if (kindActive) onChipClick(activeChip);
                setTab(tb.key);
                setSubKey("");
              }}
              aria-pressed={active}
              className={cn(
                pc
                  ? cn(
                      "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4",
                      active ? "border-[#173f2c] bg-[#173f2c] text-white" : "border-[#e1e6e1] bg-white text-[#3d4a42] hover:border-[#9fb3a6]",
                    )
                  : cn(
                      "flex min-w-[62px] shrink-0 flex-col items-center gap-1 border-b-[2.5px] px-1.5 pb-2 pt-1.5",
                      active ? "border-[#173f2c] text-[#173f2c]" : "border-transparent text-[#6f7a72]",
                    ),
              )}
            >
              <span className={cn("leading-none", pc ? "text-[18px]" : "text-[22px]", active || pc ? "" : "opacity-75")} aria-hidden>{tb.icon}</span>
              <span className={cn("whitespace-nowrap", pc ? "text-[13.5px]" : "text-[11.5px]", active ? "font-bold" : "font-semibold")}>{tb.label}</span>
            </button>
          );
        })}
      </nav>

      {kindActive || tabsOnly ? null : tab === "event" ? (
        <section aria-label="イベント">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[15px] font-bold text-[#1a2a20]">
              イベント
              <span className="ml-1.5 text-[12px] font-semibold text-[#6f7a72]">{pref ? pref.replace(/[都府県]$/, "") : "全国"}・{upcoming.length}件</span>
            </p>
            <button type="button" onClick={() => setTab("all")} className="shrink-0 text-[12px] font-semibold text-[#1f5e3a]">すべてに戻る</button>
          </div>
          {upcoming.length > 0 ? (
            <div className={cn("mb-3 flex gap-1.5 overflow-x-auto scrollbar-hide", pc ? "flex-wrap" : "-mx-3 px-3")}>
              {[{ key: "", label: "すべて", n: upcoming.length }, ...EVENT_SUBS.map((x) => ({ key: x.key, label: x.label, n: upcoming.filter((y) => x.test(y.ymd, today)).length }))]
                .filter((x) => x.key === "" || x.n > 0)
                .map((x) => (
                  <button
                    key={x.key || "all"}
                    type="button"
                    onClick={() => setSubKey(x.key)}
                    aria-pressed={subKey === x.key}
                    className={cn(
                      "h-8 shrink-0 rounded-full border px-3 text-[12.5px] font-bold",
                      subKey === x.key ? "border-[#173f2c] bg-[#173f2c] text-white" : "border-[#dfe5df] bg-white text-[#3d4a42]",
                    )}
                  >
                    {x.label}
                    <span className={cn("ml-1 text-[11px]", subKey === x.key ? "text-white/80" : "text-[#8a958d]")}>{x.n}</span>
                  </button>
                ))}
            </div>
          ) : null}
          {(() => {
            const inWhen = upcoming.filter((x) => {
              const sb = EVENT_SUBS.find((y) => y.key === subKey);
              return sb ? sb.test(x.ymd, today) : true;
            });
            const kinds = EVENT_KINDS.map((k) => ({ ...k, n: inWhen.filter((x) => x.k === k.key).length })).filter((k) => k.n > 0 || k.key === eventKind);
            // 種類が1つだけなら「すべて」と同じなので出さない（選んでいるときは外せるように出す）
            if (kinds.length < 2 && !eventKind) return null;
            return (
              <div className={cn("mb-3 flex gap-1.5 overflow-x-auto scrollbar-hide", pc ? "flex-wrap" : "-mx-3 px-3")} role="group" aria-label="イベントの種類">
                {kinds.map((k) => {
                  const on = eventKind === k.key;
                  return (
                    <button
                      key={k.key}
                      type="button"
                      onClick={() => setEventKind(on ? "" : k.key)}
                      aria-pressed={on}
                      className={cn(
                        "flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold",
                        on ? "bg-[#fbf0d6] text-[#173f2c] ring-2 ring-inset ring-[#c9a24a]" : "bg-[#faf7ef] text-[#3d4a42] ring-1 ring-inset ring-[#ece3cc]",
                      )}
                    >
                      <span aria-hidden>{k.icon}</span>
                      {k.label}
                      <span className="text-[11px] text-[#8a958d]">{k.n}</span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
          {upcoming.length === 0 ? (
            <p className="rounded-[14px] bg-[#f3f6f2] px-4 py-6 text-center text-[13px] text-[#5f6b63]">
              {pref ? `${pref.replace(/[都府県]$/, "")}のこれからのイベントは、いまはありません` : "これからのイベントは、いまはありません"}
            </p>
          ) : (
            <div className={cn("grid", pc ? "grid-cols-3 gap-x-4 gap-y-6 min-[1180px]:grid-cols-4" : "grid-cols-2 gap-x-3 gap-y-5")}>
              {upcoming
                .filter((x) => {
                  const sb = EVENT_SUBS.find((y) => y.key === subKey);
                  return (sb ? sb.test(x.ymd, today) : true) && (!eventKind || x.k === eventKind);
                })
                .map((x) => <EventCard key={x.e.id} it={x} pc={pc} />)}
            </div>
          )}
          <Link href="/machi?kind=event&ended=1" className="mt-5 block text-center text-[12.5px] font-semibold text-[#1f5e3a]">
            終わったイベントも見る ›
          </Link>
        </section>
      ) : tab === "all" ? (
        <div className={pc ? "space-y-8" : "space-y-6"}>
          {beforeRows}
          {local ? (
            <section aria-label="この地域ならでは" className={cn("bg-[#fbf5e6]", pc ? "rounded-[18px] px-5 pb-5 pt-4" : "-mx-3 rounded-none px-3 pb-3 pt-3")}>
              <RowHeading icon="📍" title={`${pref.replace(/[都府県]$/, "")}ならでは（${local.words.join("・")}）`} count={local.items.length} onMore={() => setTab("local")} />
              {pc ? (
                <div className="grid grid-cols-3 gap-4 min-[1180px]:grid-cols-4 [&>*:nth-child(4)]:hidden min-[1180px]:[&>*:nth-child(4)]:block">
                  {local.items.slice(0, 4).map((x) => <Card key={x.s.id} s={x.s} city={x.city || x.pref} wide pc />)}
                </div>
              ) : (
                <div className="-mx-3 flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 scrollbar-hide">
                  {local.items.slice(0, 12).map((x) => <Card key={x.s.id} s={x.s} city={x.city || x.pref} />)}
                </div>
              )}
            </section>
          ) : null}
          {shownRows.map(({ p, items }) => (
            <section key={p.key} aria-label={p.title}>
              <RowHeading icon={p.icon} title={p.title} count={items.length} onMore={() => setTab(`p:${p.key}`)} />
              {pc ? (
                <div className="grid grid-cols-3 gap-4 min-[1180px]:grid-cols-4 [&>*:nth-child(4)]:hidden min-[1180px]:[&>*:nth-child(4)]:block">
                  {items.slice(0, 4).map((x) => <Card key={x.s.id} s={x.s} city={x.city || x.pref} wide pc />)}
                </div>
              ) : (
                <div className="-mx-3 flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 scrollbar-hide">
                  {items.slice(0, 12).map((x) => <Card key={x.s.id} s={x.s} city={x.city || x.pref} />)}
                </div>
              )}
            </section>
          ))}
          {moreRows.length > 0 ? (
            <section aria-label="目的から探す">
              <h2 className="mb-2.5 flex items-center gap-1.5 text-[16px] font-bold text-[#1a2a20]">
                <span aria-hidden>🔍</span>
                目的から探す
              </h2>
              <div className="flex flex-wrap gap-2">
                {moreRows.map(({ p, items }) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setTab(`p:${p.key}`)}
                    className={cn("flex shrink-0 items-center gap-1.5 rounded-full border border-[#e1e6e1] bg-white font-bold text-[#3d4a42] shadow-[0_1px_4px_rgba(22,56,40,0.05)] hover:border-[#9fb3a6]", pc ? "h-11 px-4 text-[13.5px]" : "h-10 px-3.5 text-[13px]")} 
                  >
                    <span className="text-[17px] leading-none" aria-hidden>{p.icon}</span>
                    {SHORT_TITLE[p.key] ?? p.title}
                    <span className="text-[11.5px] font-semibold text-[#8a958d]">{items.length}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <section aria-label={grid.label}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[15px] font-bold text-[#1a2a20]">
              {grid.label}
              <span className="ml-1.5 text-[12px] font-semibold text-[#6f7a72]">{pref ? pref.replace(/[都府県]$/, "") : "全国"}・{grid.items.length}件</span>
            </p>
            <button type="button" onClick={() => setTab("all")} className="shrink-0 text-[12px] font-semibold text-[#1f5e3a]">すべてに戻る</button>
          </div>
          {/* 小分けの札（そのタブに小分けがあるとき。0件の札は出さない） */}
          {activeTab.subs && "base" in grid && grid.base ? (
            <div className={cn("mb-3 flex gap-1.5 overflow-x-auto scrollbar-hide", pc ? "flex-wrap" : "-mx-3 px-3")}>
              {[{ key: "", label: "すべて", n: grid.base.length }, ...activeTab.subs.map((x) => ({ key: x.key, label: x.label, n: grid.base!.filter((y) => inSub(y.s, y.t, x)).length }))]
                .filter((x) => x.key === "" || x.n > 0)
                .map((x) => (
                  <button
                    key={x.key || "all"}
                    type="button"
                    onClick={() => setSubKey(x.key)}
                    aria-pressed={subKey === x.key}
                    className={cn(
                      "h-8 shrink-0 rounded-full border px-3 text-[12.5px] font-bold",
                      subKey === x.key ? "border-[#173f2c] bg-[#173f2c] text-white" : "border-[#dfe5df] bg-white text-[#3d4a42]",
                    )}
                  >
                    {x.label}
                    <span className={cn("ml-1 text-[11px]", subKey === x.key ? "text-white/80" : "text-[#8a958d]")}>{x.n}</span>
                  </button>
                ))}
            </div>
          ) : null}
          <div className={cn("grid", pc ? "grid-cols-3 gap-x-4 gap-y-6 min-[1180px]:grid-cols-4" : "grid-cols-2 gap-x-3 gap-y-5")}>
            {grid.items.map((x) => <Card key={x.s.id} s={x.s} city={x.city || x.pref} wide pc={pc} />)}
          </div>
        </section>
      )}
    </div>
  );
}
