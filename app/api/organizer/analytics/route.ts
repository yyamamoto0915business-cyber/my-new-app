import { NextRequest, NextResponse } from "next/server";
import { getOrganizerAccess, roleAtLeast } from "@/lib/organizer/team";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingSchemaError } from "@/lib/db/event-point-settings";
import {
  ANALYTICS_PERIODS,
  buildAnalytics,
  focusMetrics,
  jstDayOf,
  jstToday,
  periodRange,
  type AnalyticsPeriod,
  type AnalyticsRows,
  type ListingStat,
} from "@/lib/organizer/analytics";

const MAX_ROWS = 20000;

/** 日本時間の日付の始まり（その日の 0:00 JST を UTC で） */
function jstStartIso(ymd: string): string {
  return new Date(`${ymd}T00:00:00+09:00`).toISOString();
}

/**
 * GET ?period=7d|30d|month|last_month&eventId=：主催者のダッシュボード（見本 09）の数字。
 * 自分のイベント・募集・お店の分だけを数える（主催者か確かめてから、読み取りはサーバーの鍵で行う）。
 */
export async function GET(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  const access = await getOrganizerAccess(supabase, user.id);
  const organizerId = access?.organizerId ?? null;
  if (access && !roleAtLeast(access.role, "editor")) {
    return NextResponse.json({ error: "この操作は編集者以上だけができます" }, { status: 403 });
  }
  if (!organizerId) return NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const sp = request.nextUrl.searchParams;
  const periodParam = sp.get("period") ?? "7d";
  const period: AnalyticsPeriod = ANALYTICS_PERIODS.some((p) => p.id === periodParam)
    ? (periodParam as AnalyticsPeriod)
    : "7d";
  const today = jstToday();
  const range = periodRange(period, today);
  const sinceIso = jstStartIso(range.prevFrom);
  const untilIso = jstStartIso(new Date(Date.parse(`${range.to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10));

  try {
    const { data: eventRows, error: evErr } = await admin
      .from("events")
      .select("id, title, date, status")
      .eq("organizer_id", organizerId)
      .order("date", { ascending: false })
      .limit(500);
    if (evErr) throw evErr;
    const events = (eventRows ?? []) as { id: string; title: string | null; date: string; status: string | null }[];

    const eventIdParam = sp.get("eventId");
    const oneEvent = eventIdParam && events.some((e) => e.id === eventIdParam) ? eventIdParam : null;
    const eventIds = oneEvent ? [oneEvent] : events.map((e) => e.id);

    // 募集：1つのイベントにしぼるときは、そのイベントの募集だけ
    let recQuery = admin.from("recruitments").select("id, title, type, status").eq("organizer_id", organizerId).limit(500);
    if (oneEvent) recQuery = recQuery.eq("event_id", oneEvent);
    const { data: recRows } = await recQuery;
    const recruitments = (recRows ?? []) as { id: string; title: string | null; type: string | null; status: string | null }[];
    const recruitmentIds = recruitments.map((r) => r.id);

    // お店・キッチンカー・ゲーム・フォローの相手（主催者のプロフィール）
    const [storeRes, gameRes, orgRes] = await Promise.all([
      admin.from("stores").select("id, name, kind, status").eq("organizer_id", organizerId).limit(200),
      admin.from("organizer_games").select("id, name, status").eq("organizer_id", organizerId).neq("status", "archived").limit(200),
      admin.from("organizers").select("profile_id").eq("id", organizerId).maybeSingle(),
    ]);
    const stores = ((storeRes.data ?? []) as { id: string; name: string | null; kind: string | null; status: string | null }[]);
    const games = ((gameRes.data ?? []) as { id: string; name: string | null; status: string | null }[]);
    const profileId = (orgRes.data as { profile_id?: string | null } | null)?.profile_id ?? null;
    const storeIds = stores.map((x) => x.id);
    const gameIds = games.map((g) => g.id);
    const { data: couponRows } = storeIds.length
      ? await admin.from("store_coupons").select("id, store_id").in("store_id", storeIds).limit(2000)
      : { data: [] };
    const coupons = (couponRows ?? []) as { id: string; store_id: string }[];
    const couponIds = coupons.map((c) => c.id);

    const none = Promise.resolve({ data: [] as never[], error: null });
    const [claimsMade, claimsUsed, follows, players, entries, fees] = await Promise.all([
      couponIds.length
        ? admin.from("store_coupon_claims").select("coupon_id, claimed_at").in("coupon_id", couponIds)
            .gte("claimed_at", sinceIso).lt("claimed_at", untilIso).limit(MAX_ROWS)
        : none,
      couponIds.length
        ? admin.from("store_coupon_claims").select("coupon_id, used_at").in("coupon_id", couponIds)
            .gte("used_at", sinceIso).lt("used_at", untilIso).limit(MAX_ROWS)
        : none,
      profileId
        ? admin.from("user_follows").select("created_at").eq("followee_id", profileId).eq("status", "accepted")
            .gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      gameIds.length
        ? admin.from("organizer_game_players").select("game_id, created_at").in("game_id", gameIds)
            .gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      gameIds.length
        ? admin.from("organizer_game_entries").select("game_id, created_at").in("game_id", gameIds).eq("status", "applied")
            .gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      admin.from("recruitment_fee_payments").select("recruitment_id, amount, paid_at").eq("organizer_id", organizerId)
        .eq("status", "paid").gte("paid_at", sinceIso).lt("paid_at", untilIso).limit(MAX_ROWS),
    ]);
    // 新しい表がまだない・読めないときは 0 として扱う（ダッシュボード全体は止めない）
    const ok = <T,>(r: { data: T[] | null; error: unknown }): T[] => (r.error ? [] : (r.data ?? []));

    const [checkins, participants, recApps, posSales, orders, views] = await Promise.all([
      eventIds.length
        ? admin.from("event_checkins").select("checked_in_at").in("event_id", eventIds)
            .gte("checked_in_at", sinceIso).lt("checked_in_at", untilIso).limit(MAX_ROWS)
        : none,
      eventIds.length
        ? admin.from("event_participants").select("event_id, created_at, status").in("event_id", eventIds)
            .gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      recruitmentIds.length
        ? admin.from("recruitment_applications").select("recruitment_id, created_at").in("recruitment_id", recruitmentIds)
            .gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      (() => {
        let q = admin.from("pos_sales").select("paid_at, total_yen").eq("organizer_id", organizerId)
          .eq("status", "paid").gte("paid_at", sinceIso).lt("paid_at", untilIso).limit(MAX_ROWS);
        if (oneEvent) q = q.eq("event_id", oneEvent);
        return q;
      })(),
      eventIds.length
        ? admin.from("event_orders").select("created_at, amount").in("event_id", eventIds)
            .eq("status", "paid").gte("created_at", sinceIso).lt("created_at", untilIso).limit(MAX_ROWS)
        : none,
      (() => {
        let q = admin.from("listing_view_daily").select("kind, target_id, day, views").eq("organizer_id", organizerId)
          .gte("day", range.prevFrom).lte("day", range.to).limit(MAX_ROWS);
        if (oneEvent) q = q.eq("kind", "event").eq("target_id", oneEvent);
        return q;
      })(),
    ]);

    for (const r of [checkins, participants, recApps, posSales, orders]) {
      if (r.error && !isMissingSchemaError(r.error)) throw r.error;
    }
    // 閲覧数の表（00130）がまだないときは、数えていない扱い
    const viewsReady = !views.error;
    if (views.error && !isMissingSchemaError(views.error)) throw views.error;

    let viewsSince: string | null = null;
    if (viewsReady) {
      const { data: first } = await admin.from("listing_view_daily").select("day")
        .eq("organizer_id", organizerId).order("day", { ascending: true }).limit(1);
      viewsSince = ((first ?? []) as { day: string }[])[0]?.day ?? today;
    }

    const rows: AnalyticsRows = {
      checkins: ((checkins.data ?? []) as { checked_in_at: string }[]).map((c) => ({ at: c.checked_in_at })),
      applications: [
        ...((participants.data ?? []) as { created_at: string | null; status: string | null }[])
          .filter((p) => p.created_at && p.status !== "declined" && p.status !== "cancelled")
          .map((p) => ({ at: p.created_at as string })),
        ...((recApps.data ?? []) as { created_at: string | null }[])
          .filter((a) => a.created_at)
          .map((a) => ({ at: a.created_at as string })),
      ],
      sales: [
        ...((posSales.data ?? []) as { paid_at: string | null; total_yen: number }[])
          .filter((s) => s.paid_at)
          .map((s) => ({ at: s.paid_at as string, yen: Number(s.total_yen) || 0 })),
        ...((orders.data ?? []) as { created_at: string | null; amount: number }[])
          .filter((o) => o.created_at)
          .map((o) => ({ at: o.created_at as string, yen: Number(o.amount) || 0 })),
        ...ok(fees as { data: { paid_at: string; amount: number }[] | null; error: unknown })
          .map((f) => ({ at: f.paid_at, yen: Number(f.amount) || 0 })),
      ],
      views: viewsReady ? ((views.data ?? []) as { day: string; views: number }[]) : [],
      coupons: ok(claimsUsed as { data: { used_at: string }[] | null; error: unknown }).map((c) => ({ at: c.used_at })),
      follows: ok(follows as { data: { created_at: string }[] | null; error: unknown }).map((f) => ({ at: f.created_at })),
      plays: [
        ...ok(players as { data: { created_at: string }[] | null; error: unknown }),
        ...ok(entries as { data: { created_at: string }[] | null; error: unknown }),
      ].map((p) => ({ at: p.created_at })),
    };

    // ── 掲載ごと（この期間と前の期間） ──
    const inNow = (day: string) => day >= range.from && day <= range.to;
    const inPrev = (day: string) => day >= range.prevFrom && day <= range.prevTo;
    type Pair = { now: number; prev: number };
    const bump = (m: Map<string, Pair>, id: string, day: string, n = 1) => {
      const cur = m.get(id) ?? { now: 0, prev: 0 };
      if (inNow(day)) cur.now += n;
      else if (inPrev(day)) cur.prev += n;
      m.set(id, cur);
    };
    const viewsBy = new Map<string, Pair>();
    for (const v of (viewsReady ? (views.data ?? []) : []) as { kind: string; target_id: string; day: string; views: number }[]) {
      bump(viewsBy, `${v.kind}:${v.target_id}`, v.day, Math.max(0, v.views));
    }
    const applyBy = new Map<string, Pair>();
    for (const p of (participants.data ?? []) as { event_id: string; created_at: string | null; status: string | null }[]) {
      if (p.created_at && p.status !== "declined" && p.status !== "cancelled") bump(applyBy, p.event_id, jstDayOf(p.created_at));
    }
    const recBy = new Map<string, Pair>();
    for (const a of (recApps.data ?? []) as { recruitment_id: string; created_at: string | null }[]) {
      if (a.created_at) bump(recBy, a.recruitment_id, jstDayOf(a.created_at));
    }
    const feeBy = new Map<string, { n: number; yen: number }>();
    for (const f of ok(fees as { data: { recruitment_id: string; paid_at: string; amount: number }[] | null; error: unknown })) {
      if (!inNow(jstDayOf(f.paid_at))) continue;
      const cur = feeBy.get(f.recruitment_id) ?? { n: 0, yen: 0 };
      cur.n += 1;
      cur.yen += Number(f.amount) || 0;
      feeBy.set(f.recruitment_id, cur);
    }
    const storeOfCoupon = new Map(coupons.map((c) => [c.id, c.store_id]));
    const claimBy = new Map<string, number>();
    for (const c of ok(claimsMade as { data: { coupon_id: string; claimed_at: string }[] | null; error: unknown })) {
      const sid = storeOfCoupon.get(c.coupon_id);
      if (sid && inNow(jstDayOf(c.claimed_at))) claimBy.set(sid, (claimBy.get(sid) ?? 0) + 1);
    }
    const useBy = new Map<string, Pair>();
    for (const c of ok(claimsUsed as { data: { coupon_id: string; used_at: string }[] | null; error: unknown })) {
      const sid = storeOfCoupon.get(c.coupon_id);
      if (sid) bump(useBy, sid, jstDayOf(c.used_at));
    }
    const playBy = new Map<string, Pair>();
    for (const p of [
      ...ok(players as { data: { game_id: string; created_at: string }[] | null; error: unknown }),
      ...ok(entries as { data: { game_id: string; created_at: string }[] | null; error: unknown }),
    ]) bump(playBy, p.game_id, jstDayOf(p.created_at));

    const z: Pair = { now: 0, prev: 0 };
    const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
    const listings: ListingStat[] = [];
    if (!oneEvent) {
      for (const e of events) {
        if (e.date && e.date < range.prevFrom && !(applyBy.get(e.id)?.now || viewsBy.get(`event:${e.id}`)?.now)) continue; // 終わった古いイベントは出さない
        const v = viewsBy.get(`event:${e.id}`) ?? z;
        const ap = applyBy.get(e.id) ?? z;
        listings.push({
          kind: "event", id: e.id, name: e.title?.trim() || "イベント", href: `/organizer/events/${e.id}`,
          main: { label: "申込", value: ap.now, unit: "件" }, mainPrev: ap.prev,
          sub: [`見られた ${v.now.toLocaleString("ja-JP")}回`, e.date ? `${md(e.date)} 開催` : ""].filter(Boolean),
          score: v.now + ap.now * 10,
        });
      }
      for (const st of stores) {
        const v = viewsBy.get(`store:${st.id}`) ?? z;
        const used = useBy.get(st.id) ?? z;
        const claimed = claimBy.get(st.id) ?? 0;
        const hasCoupons = coupons.some((c) => c.store_id === st.id);
        const kitchen = st.kind === "kitchen_car";
        listings.push({
          kind: kitchen ? "kitchen_car" : "store", id: st.id, name: st.name?.trim() || (kitchen ? "キッチンカー" : "お店"),
          href: `${kitchen ? "/organizer/kitchen-cars" : "/organizer/stores"}/${st.id}`,
          main: { label: "見られた", value: v.now, unit: "回" }, mainPrev: v.prev,
          sub: [
            st.status !== "public" ? "下書き" : "",
            hasCoupons ? `クーポン 受け取り ${claimed}・使用 ${used.now}` : "",
          ].filter(Boolean),
          hint:
            st.status !== "public"
              ? "下書きのままです。公開すると、見られるようになります"
              : claimed >= 5 && used.now === 0
                ? "受け取られても使われていません。期間や条件を見直してみましょう"
                : undefined,
          score: v.now + used.now * 10,
        });
      }
      for (const g of games) {
        const pl = playBy.get(g.id) ?? z;
        listings.push({
          kind: "game", id: g.id, name: g.name?.trim() || "ゲーム", href: `/organizer/games/${g.id}/analytics`,
          main: { label: "遊んだ人", value: pl.now, unit: "人" }, mainPrev: pl.prev,
          sub: [g.status === "published" ? "クリアなどは効果の画面で" : "下書き"],
          score: pl.now * 10,
        });
      }
    }
    for (const r of recruitments) {
      const v = viewsBy.get(`recruitment:${r.id}`) ?? z;
      const ap = recBy.get(r.id) ?? z;
      const fee = feeBy.get(r.id);
      const vendor = r.type === "vendor";
      listings.push({
        kind: vendor ? "vendor" : "recruitment", id: r.id, name: r.title?.trim() || "募集", href: `/organizer/recruitments/${r.id}`,
        main: { label: "応募", value: ap.now, unit: "件" }, mainPrev: ap.prev,
        sub: [
          `見られた ${v.now.toLocaleString("ja-JP")}回`,
          fee ? `出店料 入金 ${fee.n}件・¥${fee.yen.toLocaleString("ja-JP")}` : "",
        ].filter(Boolean),
        score: v.now + ap.now * 10,
      });
    }
    listings.sort((a, b) => b.score - a.score || b.main.value - a.main.value);

    // 売上の内訳・クーポンの割合など（「くわしい数字」）
    const salesNow = (xs: { at: string; yen: number }[]) => xs.filter((x) => inNow(jstDayOf(x.at))).reduce((t, x) => t + x.yen, 0);
    const breakdown = {
      tickets: salesNow(((orders.data ?? []) as { created_at: string | null; amount: number }[]).filter((o) => o.created_at).map((o) => ({ at: o.created_at as string, yen: Number(o.amount) || 0 }))),
      pos: salesNow(((posSales.data ?? []) as { paid_at: string | null; total_yen: number }[]).filter((x) => x.paid_at).map((x) => ({ at: x.paid_at as string, yen: Number(x.total_yen) || 0 }))),
      fees: salesNow(ok(fees as { data: { paid_at: string; amount: number }[] | null; error: unknown }).map((f) => ({ at: f.paid_at, yen: Number(f.amount) || 0 }))),
    };
    const claimsNow = [...claimBy.values()].reduce((t, n) => t + n, 0);
    const has = { events: events.length > 0, stores: stores.length > 0, recruitments: recruitments.length > 0, games: games.length > 0 };

    return NextResponse.json({
      ...buildAnalytics(period, today, rows, viewsReady ? viewsSince : null),
      events: events.map((e) => ({ id: e.id, title: e.title?.trim() || "イベント", date: e.date })),
      eventId: oneEvent,
      has,
      focus: focusMetrics(has),
      listings: listings.slice(0, 30),
      breakdown,
      coupons: { claimed: claimsNow, hasAny: coupons.length > 0 },
    });
  } catch (e) {
    console.error("organizer analytics:", e);
    return NextResponse.json({ error: "数字を読み込めませんでした" }, { status: 500 });
  }
}
