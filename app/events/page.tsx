import { redirect } from "next/navigation";

/** 旧「イベント一覧」。いまの一覧（/machi）のイベント表示に移した。地域の指定だけ引き継ぐ。 */
export default async function EventsIndexRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = new URLSearchParams({ kind: "event" });
  for (const key of ["prefecture", "city"] as const) {
    const v = sp[key];
    const s = Array.isArray(v) ? v[0] : v;
    if (s) q.set(key, s);
  }
  redirect(`/machi?${q.toString()}`);
}
