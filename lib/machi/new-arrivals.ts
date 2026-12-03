import type { Event } from "@/lib/db/types";
import type { StoreRecord } from "@/lib/stores/types";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import type { PublicOrganizerGame } from "@/lib/organizer/public-games";
import {
  eventToMachiItem,
  gameToMachiItem,
  storeToMachiItem,
  volunteerToMachiItem,
  type MachiFeedItem,
} from "@/lib/machi/feed";

export type NewArrivalItem = MachiFeedItem & { listedAt: string };

function todayYmdJst(now: number): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * ホームの「新着の掲載」：お店・キッチンカー・イベント・募集・ゲームを、掲載した日の新しい順に。
 * 終わったイベント・しめきった募集は出さない（ゲームは終わったものが一覧に来ない）。
 */
export function buildNewArrivals(
  events: Event[],
  stores: StoreRecord[],
  volunteers: VolunteerRoleWithEvent[],
  games: PublicOrganizerGame[],
  now: number,
  limit = 3,
): NewArrivalItem[] {
  const today = todayYmdJst(now);
  const out: NewArrivalItem[] = [];

  for (const s of stores) {
    const at = s.publishedAt || s.createdAt;
    if (at) out.push({ ...storeToMachiItem(s), listedAt: at });
  }
  for (const e of events) {
    if (!e.publishedAt) continue;
    const last = (e.endDate || e.date || "").slice(0, 10);
    if (last && last < today) continue;
    out.push({ ...eventToMachiItem(e), listedAt: e.publishedAt });
  }
  for (const v of volunteers) {
    if (!v.createdAt || v.vendor?.deadlinePassed) continue;
    out.push({ ...volunteerToMachiItem(v), listedAt: v.createdAt });
  }
  for (const g of games) {
    if (!g.createdAt) continue;
    out.push({ ...gameToMachiItem(g), listedAt: g.createdAt });
  }

  return out
    .filter((i) => !Number.isNaN(Date.parse(i.listedAt)) && Date.parse(i.listedAt) <= now + 60_000)
    .sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt))
    .slice(0, limit);
}

/** 「12/3 掲載」「今日 掲載」など */
export function listedLabel(iso: string, now: number): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const ymd = (ms: number) => new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (ymd(t) === ymd(now)) return "今日 掲載";
  if (ymd(t) === ymd(now - 24 * 60 * 60 * 1000)) return "きのう 掲載";
  const d = new Date(t + 9 * 60 * 60 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} 掲載`;
}
