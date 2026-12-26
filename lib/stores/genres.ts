/**
 * ホームのタブ（何をするか）と、その中の種類。お店を作るときに選んでもらい（stores.genre / genre_sub）、
 * ホームではそれを先に使う。選んでいない古いお店は、名前や紹介文の言葉から推し量る（components/home/mobile/MobileDiscoverHub.tsx）。
 */
export type StoreGenreKey = "craft" | "fruit" | "food" | "spot" | "outdoor" | "japan" | "shop";

export type StoreGenre = {
  key: StoreGenreKey;
  icon: string;
  label: string;
  /** 作る画面で添える例 */
  hint: string;
  subs: { key: string; label: string }[];
};

export const STORE_GENRES: StoreGenre[] = [
  {
    key: "craft",
    icon: "🎨",
    label: "ものづくり",
    hint: "陶芸・ガラス・アクセサリー",
    subs: [
      { key: "pottery", label: "陶芸" },
      { key: "glass", label: "ガラス" },
      { key: "ring", label: "指輪・アクセ" },
      { key: "leather", label: "レザー" },
      { key: "aroma", label: "香り・キャンドル" },
    ],
  },
  {
    key: "fruit",
    icon: "🍓",
    label: "味覚狩り",
    hint: "いちご・ぶどう・ブルーベリー",
    subs: [
      { key: "strawberry", label: "いちご" },
      { key: "grape", label: "ぶどう" },
      { key: "blueberry", label: "ブルーベリー" },
    ],
  },
  {
    key: "food",
    icon: "🍳",
    label: "食の体験",
    hint: "そば打ち・パン・お菓子",
    subs: [
      { key: "soba", label: "そば・うどん" },
      { key: "bake", label: "パン・お菓子" },
      { key: "sample", label: "食品サンプル" },
    ],
  },
  {
    key: "spot",
    icon: "♨️",
    label: "温泉・観光",
    hint: "温泉・宿・水族館・船",
    subs: [
      { key: "onsen", label: "温泉" },
      { key: "aquarium", label: "水族館" },
      { key: "view", label: "展望台" },
      { key: "boat", label: "船" },
    ],
  },
  {
    key: "outdoor",
    icon: "🛶",
    label: "アウトドア",
    hint: "川あそび・釣り・乗馬",
    subs: [
      { key: "river", label: "川あそび" },
      { key: "fish", label: "釣り" },
      { key: "horse", label: "乗馬" },
      { key: "camp", label: "キャンプ" },
    ],
  },
  {
    key: "japan",
    icon: "🍵",
    label: "和の文化",
    hint: "茶道・着物・藍染",
    subs: [
      { key: "tea", label: "茶道" },
      { key: "kimono", label: "着物" },
      { key: "dye", label: "藍染" },
      { key: "mizuhiki", label: "水引・和紙" },
    ],
  },
  { key: "shop", icon: "☕", label: "お店・カフェ", hint: "レストラン・雑貨・パン", subs: [] },
];

/** 体験・観光を作るときに選ぶタブ（カフェ・レストランは「お店・カフェ」から作る） */
export const EXPERIENCE_GENRES = STORE_GENRES.filter((g) => g.key !== "shop");

export function isStoreGenreKey(v: unknown): v is StoreGenreKey {
  return typeof v === "string" && STORE_GENRES.some((g) => g.key === v);
}

export function genreByKey(key: string | null | undefined): StoreGenre | null {
  return STORE_GENRES.find((g) => g.key === key) ?? null;
}

/** 受け取った値を確かめる（知らない値は null） */
export function normalizeGenre(genre: unknown, sub: unknown): { genre: StoreGenreKey | null; genreSub: string | null } {
  if (!isStoreGenreKey(genre)) return { genre: null, genreSub: null };
  const g = genreByKey(genre)!;
  const genreSub = typeof sub === "string" && g.subs.some((s) => s.key === sub) ? sub : null;
  return { genre, genreSub };
}

/** タブ・種類から、お店のカテゴリ（今までの言い方）を決める */
export function categoryForGenre(genre: StoreGenreKey): string {
  return genre === "spot" ? "宿・観光" : genre === "shop" ? "カフェ" : "体験・教室";
}
