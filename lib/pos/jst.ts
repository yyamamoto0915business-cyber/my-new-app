/** 売上を日本時間で区切るための小さな道具（サーバーの時計は日本時間ではない） */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** その時刻の日本時間の年月（例 "2026-12"） */
export function jstMonthKey(at: Date | string = new Date()): string {
  const d = new Date(typeof at === "string" ? Date.parse(at) : at.getTime());
  const j = new Date(d.getTime() + JST_OFFSET_MS);
  return `${j.getUTCFullYear()}-${String(j.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12" の形か */
export function isMonthKey(v: string | null | undefined): v is string {
  return Boolean(v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v));
}

/** 日本時間のその月の始まりと次の月の始まり（ISO） */
export function jstMonthRange(month: string): { fromIso: string; toIso: string } {
  const [y, m] = month.split("-").map(Number);
  const from = Date.UTC(y, m - 1, 1) - JST_OFFSET_MS;
  const to = Date.UTC(y, m, 1) - JST_OFFSET_MS;
  return { fromIso: new Date(from).toISOString(), toIso: new Date(to).toISOString() };
}

/** 月を n か月ずらす（"2026-12", -1 → "2026-11"） */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 日本時間の今日の始まり（ISO） */
export function jstStartOfTodayIso(now: Date = new Date()): string {
  const j = new Date(now.getTime() + JST_OFFSET_MS);
  return new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) - JST_OFFSET_MS).toISOString();
}

/** 日本時間の「2026/12/09 14:05」 */
export function formatJstDateTime(iso: string | null): string {
  if (!iso) return "";
  const j = new Date(Date.parse(iso) + JST_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${j.getUTCFullYear()}/${p(j.getUTCMonth() + 1)}/${p(j.getUTCDate())} ${p(j.getUTCHours())}:${p(j.getUTCMinutes())}`;
}
