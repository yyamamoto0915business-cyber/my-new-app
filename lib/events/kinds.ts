/**
 * イベントの種類。作る画面のいちばん上で選んでもらい（events.kind）、ホームのイベントのタブで絞りこむ。
 * 新しく掲載のイベントのカードの札（お祭り・マルシェ・フリマ・ライブ）と同じ言葉から始める。
 */
export type EventKindKey = "festival" | "marche" | "flea" | "live" | "class" | "sports" | "online" | "other";

export type EventKind = {
  key: EventKindKey;
  icon: string;
  label: string;
  /** 作る画面で、名前の例に出す */
  example: string;
  /** 選んでいない古いイベントを推し量る言葉（題名・紹介文） */
  guess: RegExp | null;
};

export const EVENT_KINDS: EventKind[] = [
  { key: "festival", icon: "🏮", label: "お祭り", example: "例：夏の夜まつり", guess: /祭|まつり|フェスティバル|盆踊り|花火/ },
  { key: "marche", icon: "🧺", label: "マルシェ", example: "例：春の地域マルシェ", guess: /マルシェ|朝市|直売|ファーマーズ|市場|クラフト市|手づくり市|手作り市/ },
  { key: "flea", icon: "🛍️", label: "フリマ", example: "例：駅前フリーマーケット", guess: /フリマ|フリーマーケット|蚤の市|のみの市/ },
  { key: "live", icon: "🎵", label: "ライブ・音楽", example: "例：公園ジャズライブ", guess: /ライブ|コンサート|演奏会|音楽祭|ジャズ|LIVE/i },
  { key: "class", icon: "🍓", label: "体験", example: "例：いちご狩り・藍染めワークショップ", guess: /狩り|摘み|づくり|作り|体験|ワークショップ|講座|セミナー|教室|勉強会|お茶会|茶会/ },
  { key: "sports", icon: "⚽", label: "スポーツ", example: "例：河川敷ファンラン", guess: /スポーツ|マラソン|ランニング|ファンラン|ヨガ|サッカー|野球|運動会|ウォーキング/ },
  { key: "online", icon: "💻", label: "ウェビナー", example: "例：はじめての確定申告ウェビナー", guess: /ウェビナー|webinar|オンライン(開催|講座|セミナー|イベント|説明会)|Zoom/i },
  { key: "other", icon: "✨", label: "その他", example: "例：まちの清掃ボランティア", guess: null },
];

export function isEventKindKey(v: unknown): v is EventKindKey {
  return typeof v === "string" && EVENT_KINDS.some((k) => k.key === v);
}

export function eventKindByKey(key: string | null | undefined): EventKind | null {
  return EVENT_KINDS.find((k) => k.key === key) ?? null;
}

/** 選んだ種類があればそれ。なければ題名・紹介文から推し量る（当たらなければ null） */
export function eventKindOf(e: { kind?: string | null; title?: string | null; description?: string | null; eventFormat?: string | null }): EventKindKey | null {
  if (isEventKindKey(e.kind)) return e.kind;
  // オンラインだけで開くイベントはウェビナー
  if (e.eventFormat === "online") return "online";
  // 題名を先に見る（紹介文の「直売」などで、いちご狩りがマルシェにならないように）
  for (const text of [e.title ?? "", e.description ?? ""]) {
    for (const k of EVENT_KINDS) if (k.guess && k.guess.test(text)) return k.key;
  }
  return null;
}
