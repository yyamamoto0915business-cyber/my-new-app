/**
 * 募集の種類（スタッフ＝ボランティア／出店者＝マルシェ・キッチンカーなど）。
 * DB の recruitments.type が 'vendor' なら出店者、それ以外はスタッフとして扱う。
 * 応募・承認・メッセージ・当日の受付の仕組みは同じで、言葉と入れる項目だけが変わる。
 */
export type RecruitmentKind = "staff" | "vendor";

export function recruitmentKindOf(type: string | null | undefined): RecruitmentKind {
  return type === "vendor" ? "vendor" : "staff";
}

export function recruitmentTypeOf(kind: RecruitmentKind): "volunteer" | "vendor" {
  return kind === "vendor" ? "vendor" : "volunteer";
}

export function parseRecruitmentKind(v: string | null | undefined): RecruitmentKind | null {
  if (v === "vendor") return "vendor";
  if (v === "staff" || v === "volunteer") return "staff";
  return null;
}

export type RecruitmentVocab = {
  /** 応募する人の呼び名 */
  person: string;
  /** 「〇〇募集」 */
  recruitLabel: string;
  /** 種類を選ぶボタンの説明 */
  pickHint: string;
  eyebrow: string;
  titlePlaceholder: string;
  descPlaceholder: string;
  rolesLabel: string;
  rolePlaceholder: string;
  roleUnit: string;
  roleShort: string;
  addRole: string;
  rolePresets: string[];
  dateLabel: string;
  placeLabel: string;
  placePlaceholder: string;
  placeHint: string;
  capacityLabel: string;
  capacityUnit: string;
  capacitySummary: (n: number | null) => string;
  moreLabel: string;
  itemsLabel: string;
  itemsShort: string;
  itemsPlaceholder: string;
  provisionsLabel: string;
  provisionsShort: string;
  provisionsPlaceholder: string;
  provisionsHint: string;
  notesPlaceholder: string;
  /** 管理画面などで「承認した人」の呼び名 */
  confirmedNoun: string;
};

const STAFF: RecruitmentVocab = {
  person: "スタッフ",
  recruitLabel: "ボランティア募集",
  pickHint: "ボランティア・受付・案内・設営など",
  eyebrow: "VOLUNTEER",
  titlePlaceholder: "例：フリマ受付スタッフ募集",
  descPlaceholder: "募集内容の詳細。どんな仕事か、やりがいや参加するメリットなどを伝えましょう。",
  rolesLabel: "役割と必要人数",
  rolePlaceholder: "役割名（例：受付）",
  roleUnit: "名",
  roleShort: "役割",
  addRole: "役割を追加する",
  rolePresets: [],
  dateLabel: "日時",
  placeLabel: "集合場所",
  placePlaceholder: "例：〇〇公民館 正面玄関",
  placeHint: "集合場所が会場と異なる場合に入力してください",
  capacityLabel: "募集人数（定員）",
  capacityUnit: "名まで（空なら無制限）",
  capacitySummary: (n) => (n ? `${n}名まで` : "無制限"),
  moreLabel: "持ち物・支給・注意事項",
  itemsLabel: "持ち物・服装",
  itemsShort: "持ち物",
  itemsPlaceholder: "例：動きやすい服、飲み物",
  provisionsLabel: "支給（交通費・食事など）",
  provisionsShort: "支給",
  provisionsPlaceholder: "例：交通費実費支給・昼食あり",
  provisionsHint: "スタッフへの支給内容があれば記載してください",
  notesPlaceholder: "参加スタッフへの注意事項や特記事項があれば入力してください",
  confirmedNoun: "スタッフ",
};

const VENDOR: RecruitmentVocab = {
  person: "出店者",
  recruitLabel: "出店者募集",
  pickHint: "マルシェ・キッチンカー・物販など",
  eyebrow: "VENDOR",
  titlePlaceholder: "例：〇〇マルシェ 出店者募集",
  descPlaceholder:
    "どんなマルシェか、来場の見込み、出店してほしいお店（ジャンル）などを伝えましょう。",
  rolesLabel: "出店の種類と区画数",
  rolePlaceholder: "種類（例：キッチンカー）",
  roleUnit: "区画",
  roleShort: "出店の種類",
  addRole: "種類を追加する",
  rolePresets: ["キッチンカー", "飲食", "物販", "ハンドメイド", "ワークショップ"],
  dateLabel: "出店日時",
  placeLabel: "搬入・出店の場所",
  placePlaceholder: "例：〇〇公園 北口駐車場から搬入",
  placeHint: "搬入の場所や時間が会場と違うときに入力してください",
  capacityLabel: "出店数の上限",
  capacityUnit: "店まで（空なら区画数）",
  capacitySummary: (n) => (n ? `${n}店まで` : "区画数のとおり"),
  moreLabel: "用意するもの・注意事項",
  itemsLabel: "出店者が用意するもの",
  itemsShort: "出店者が用意",
  itemsPlaceholder: "例：テント・机・のぼり・釣り銭",
  provisionsLabel: "会場で用意するもの",
  provisionsShort: "会場で用意",
  provisionsPlaceholder: "例：電源（1区画1口）・机1台・出店者用の駐車場",
  provisionsHint: "電源・机・駐車場など、主催者が用意するものを書きます",
  notesPlaceholder: "雨のときの扱い・ゴミの持ち帰り・キャンセルの決まりなどを書いておきましょう",
  confirmedNoun: "出店者",
};

export function recruitmentVocab(kind: RecruitmentKind): RecruitmentVocab {
  return kind === "vendor" ? VENDOR : STAFF;
}

/** 出店料の表示（NULL は出さない） */
export function formatVendorFee(
  amount: number | null | undefined,
  note?: string | null
): string | null {
  if (amount == null) return note?.trim() ? note.trim() : null;
  const base = amount === 0 ? "無料" : `${amount.toLocaleString("ja-JP")}円`;
  return note?.trim() ? `${base}（${note.trim()}）` : base;
}

/** しめきりの表示（例：12月20日(土) 23:59 まで） */
export function formatApplyDeadline(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
  const time = d.toLocaleTimeString("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} ${time} まで`;
}

/** しめきりを過ぎたか */
export function isApplyDeadlinePassed(iso: string | null | undefined, now = Date.now()): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && t < now;
}

/**
 * API で受けとった出店料・しめきりを読む。
 * 送られていない項目は undefined（＝変えない）、空は null。
 */
export function parseVendorBodyFields(body: Record<string, unknown>): {
  fee_amount?: number | null;
  fee_note?: string | null;
  apply_deadline?: string | null;
  fee_online?: boolean;
  refund_policy?: "full" | "none" | "custom" | null;
  refund_note?: string | null;
} {
  const out: {
    fee_amount?: number | null;
    fee_note?: string | null;
    apply_deadline?: string | null;
    fee_online?: boolean;
    refund_policy?: "full" | "none" | "custom" | null;
    refund_note?: string | null;
  } = {};
  if (body.fee_online !== undefined) out.fee_online = body.fee_online === true;
  if (body.refund_policy !== undefined) {
    out.refund_policy =
      body.refund_policy === "full" || body.refund_policy === "none" || body.refund_policy === "custom"
        ? body.refund_policy
        : null;
  }
  if (body.refund_note !== undefined) {
    out.refund_note =
      typeof body.refund_note === "string" && body.refund_note.trim() ? body.refund_note.trim().slice(0, 200) : null;
  }
  if (body.fee_amount !== undefined) {
    const n = typeof body.fee_amount === "number" ? body.fee_amount : Number(body.fee_amount);
    out.fee_amount =
      body.fee_amount === null || body.fee_amount === "" || !Number.isFinite(n) || n < 0
        ? null
        : Math.min(Math.round(n), 10_000_000);
  }
  if (body.fee_note !== undefined) {
    out.fee_note = typeof body.fee_note === "string" && body.fee_note.trim()
      ? body.fee_note.trim().slice(0, 200)
      : null;
  }
  if (body.apply_deadline !== undefined) {
    const v = typeof body.apply_deadline === "string" ? body.apply_deadline.trim() : "";
    out.apply_deadline = v && !Number.isNaN(new Date(v).getTime()) ? v : null;
  }
  return out;
}

/** 作成時に受けつける募集の種類 */
export function normalizeRecruitmentType(v: unknown): string {
  return v === "vendor" || v === "paid_spot" || v === "job" || v === "tech_volunteer"
    ? v
    : "volunteer";
}
