/** 開催日をすぐ選べる候補（今日・明日・次の土曜・日曜） */
export function quickEventDates(todayYmd: string): { label: string; ymd: string }[] {
  const [y, m, d] = todayYmd.split("-").map(Number);
  if (!y || !m || !d) return [];
  const base = new Date(Date.UTC(y, m - 1, d));
  const ymd = (dt: Date) => dt.toISOString().slice(0, 10);
  const add = (n: number) => new Date(base.getTime() + n * 86400000);
  const md = (dt: Date) => `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`;
  const dow = base.getUTCDay();
  const toSat = (6 - dow + 7) % 7 || 7;
  const sat = add(dow === 6 ? 0 : toSat);
  const sun = add(dow === 0 ? 0 : 7 - dow);
  const out = [
    { label: "今日", ymd: ymd(base) },
    { label: "明日", ymd: ymd(add(1)) },
    { label: `土曜 ${md(sat)}`, ymd: ymd(sat) },
    { label: `日曜 ${md(sun)}`, ymd: ymd(sun) },
  ];
  return out.filter((q, i) => out.findIndex((o) => o.ymd === q.ymd) === i);
}
