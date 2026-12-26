/**
 * じゃらん 遊び・体験予約のお店を「代わりに掲載」の下書きにする道具（運営の手元で使う）。
 *
 *   npx tsx scripts/jalan-listing/index.mts discover 110000        県の体験の一覧を全部たどって、まだ載せていないお店の候補を集める
 *   npx tsx scripts/jalan-listing/index.mts gather 110000 [sid...]   候補ごとにプラン・写真を集め、写真の一覧画像（sheet.jpg）を作る
 *   npx tsx scripts/jalan-listing/index.mts create 110000 spec.json  文と選んだ写真の番号を書いた spec から下書きを作る
 *   npx tsx scripts/jalan-listing/index.mts review 110000            作った下書きの一覧（HTML）を作る
 *   npx tsx scripts/jalan-listing/index.mts publish 110000 [store_id...]  下書きを公開する（id なしなら、この道具で作った下書き全部）
 *   npx tsx scripts/jalan-listing/index.mts plans 110000 [--dry | --json out.json]  お店のページの「体験のプラン」を入れ直す（store_booking_plans。終わったプランは外す。--json は入れずにファイルへ）
 *
 * 決まり（docs: メモリ affiliate-store-pages）：
 * - 写真はじゃらんの URL のまま（store_partner_photos source=jalan）。人も手も写っていない写真だけ選ぶ（sheet.jpg を見て人が選ぶ）
 * - 予約はバリューコマースの MyLink 経由。いつでも予約できる教室・体験はお店だけ、季節・期間限定のものはお店にイベントをつなぐ
 * - チェーン（「全店」など）・教室がいくつもある形は外す。温泉・遊園地・ホテル・公共の施設はチェーンでなければ載せてよい（カテゴリ「宿・観光」）
 * - ほかの人が主催するイベントは載せない
 * データは .listing/<県コード>/ に置く（git に入れない）。
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import sharp, { type OverlayOptions } from "sharp";
import { createClient } from "@supabase/supabase-js";
import { createProxyOrganizer } from "@/lib/organizer/proxy-claims";
import { isAllowedPlanUrl, MAX_BOOKING_PLANS, tidyJalanPlanTitle } from "@/lib/stores/booking-plans";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const ADMIN = "127cba49-a50d-49ab-a7f7-185b293eeab0";
const VC = "https://ck.jp.ap.valuecommerce.com/servlet/referral?sid=3794252&pid=892787256&vc_url=";
const NOTE_PREFIX = "NAINS・じゃらん遊び・体験";
const SITE = "https://machiglyph.jp";

const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sjis = new TextDecoder("shift_jis");

async function get(url: string): Promise<string> {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      const buf = Buffer.from(await res.arrayBuffer());
      await sleep(350);
      if (res.status === 404) return "";
      return sjis.decode(buf);
    } catch {
      await sleep(1500);
    }
  }
  return "";
}

function toText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]*\n\s*/g, "\n");
}
const z2h = (t: string) => t.replace(/[０-９Ａ-Ｚａ-ｚ：－（）]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, " ");

function dir(pref: string, ...p: string[]) {
  const d = join(".listing", pref, ...p);
  mkdirSync(d, { recursive: true });
  return d;
}
const readJson = <T,>(f: string, d: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as T) : d);

type Cand = {
  sid: string; name: string; address: string; city: string; rating: number; reviews: number;
  genres: string[]; price: string; hours: string; access: string; phone: string;
  plans: string[]; flags: string[];
};

/** お店のトップのページ（基本情報・FAQ の JSON-LD）から */
async function readSpot(sid: string): Promise<Cand | null> {
  const html = await get(`https://www.jalan.net/kankou/${sid}/`);
  if (!html) return null;
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  type Ld = { "@type"?: string; name?: string; telephone?: string; address?: { addressLocality?: string }; aggregateRating?: { ratingValue?: string; ratingCount?: string }; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] };
  let biz: Ld | null = null, faq: Ld | null = null;
  for (const t of lds) {
    try {
      const j = JSON.parse(t.replace(/[\r\n\t]/g, " "));
      const arr = (Array.isArray(j) ? j : [j]) as Ld[];
      for (const o of arr) {
        if (o["@type"] === "LocalBusiness" || o["@type"] === "TouristAttraction") biz = o;
        if (o["@type"] === "FAQPage") faq = o;
      }
    } catch { /* 壊れた JSON は飛ばす */ }
  }
  const text = toText(html);
  const addrM = text.match(/所在地\n(?:〒[^\n]+\n)?([^\n]+)/);
  const ans = (q: RegExp) => {
    const e = faq?.mainEntity?.find((x) => q.test(x.name));
    return e ? toText(e.acceptedAnswer.text).trim() : "";
  };
  const plans = [...new Set([...html.matchAll(/\/activity\/(l[0-9A-F]{9})\//g)].map((m) => m[1]))];
  const genreBlock = text.slice(text.indexOf("ジャンル\n"), text.indexOf("ジャンル\n") + 400);
  const genres = [...new Set(genreBlock.split("\n").slice(1, 12).filter((g) => g && !g.includes("×") && g.length < 30))];
  const name = z2h((biz?.name ?? text.match(/<title>([^<]+)/)?.[1] ?? "").trim());
  const flags: string[] = [];
  if (/全店|各店|店舗共通/.test(text)) flags.push("全店の表記");
  if (/(\S+店)$/.test(name) && !/工房|農園|果樹園/.test(name)) flags.push("〇〇店（チェーンかも）");
  return {
    sid, name,
    address: z2h(addrM?.[1]?.trim() ?? ""),
    city: biz?.address?.addressLocality ?? "",
    rating: Number(biz?.aggregateRating?.ratingValue ?? 0),
    reviews: Number(biz?.aggregateRating?.ratingCount ?? 0),
    genres,
    price: ans(/料金/),
    hours: ans(/営業時間/),
    access: z2h(ans(/交通アクセス/)),
    phone: biz?.telephone ?? "",
    plans,
    flags,
  };
}

async function listedSids(): Promise<Set<string>> {
  const { data } = await s.from("organizer_claims").select("contact_note").like("contact_note", `${NOTE_PREFIX}%`);
  const set = new Set<string>();
  for (const r of data ?? []) for (const m of String(r.contact_note).matchAll(/spt_guide\d{12}/g)) set.add(m[0]);
  return set;
}

async function discover(pref: string) {
  const sids: string[] = [];
  for (let p = 1; p < 200; p++) {
    const html = await get(`https://www.jalan.net/activity/${pref}/${p === 1 ? "" : `page_${p}/`}`);
    const found = [...new Set([...html.matchAll(/spt_guide\d{12}/g)].map((m) => m[0]))];
    if (!found.length) break;
    for (const f of found) if (!sids.includes(f)) sids.push(f);
    process.stdout.write(`\rページ ${p}・お店 ${sids.length}`);
  }
  console.log();
  const listed = await listedSids();
  const { data: stores } = await s.from("stores").select("name, address");
  const known = (stores ?? []).map((x) => ({ name: z2h(String(x.name)).replace(/\s/g, ""), address: z2h(String(x.address ?? "")).replace(/\s/g, "") }));
  const file = join(dir(pref), "candidates.json");
  const prev = readJson<Cand[]>(file, []);
  const out: Cand[] = [];
  for (const sid of sids) {
    if (listed.has(sid)) continue;
    let c = prev.find((x) => x.sid === sid) ?? null;
    if (!c) c = await readSpot(sid);
    if (!c) continue;
    const n = c.name.replace(/\s/g, "");
    if (known.some((k) => k.name === n || (k.address && c!.address && k.address === c!.address.replace(/\s/g, "")))) {
      if (!c.flags.includes("同じ名前か住所のお店がもうある")) c.flags.push("同じ名前か住所のお店がもうある");
    }
    out.push(c);
    process.stdout.write(`\r候補 ${out.length}/${sids.length - listed.size}`);
  }
  console.log();
  // 同じ名前の頭（「〇〇 川越店」「〇〇 大宮店」）が2つ以上 → チェーンかも
  const head = (n: string) => n.replace(/[\s　].*$/, "").replace(/(店|本店)$/, "");
  for (const c of out) if (out.filter((x) => head(x.name) === head(c.name)).length > 1 && !c.flags.includes("同じ名前が県内にいくつも")) c.flags.push("同じ名前が県内にいくつも");
  out.sort((a, b) => b.reviews - a.reviews);
  writeFileSync(file, JSON.stringify(out, null, 1));
  console.log(`候補 ${out.length} 件（載せ済み ${listed.size} 件は除く）→ ${file}`);
  for (const c of out) console.log(`${c.sid}  ${c.rating.toFixed(1)}(${c.reviews})  ${c.name}  [${c.genres.slice(0, 2).join("・")}]  ${c.city}${c.flags.length ? "  ⚠" + c.flags.join("・") : ""}`);
}

type Plan = { id: string; title: string; price: string; period: string; duration: string; age: string; photos: string[] };
type Spot = Cand & { plans_detail: Plan[]; photos: string[] };

async function gather(pref: string, only: string[]) {
  const cands = readJson<Cand[]>(join(dir(pref), "candidates.json"), []);
  const list = only.length ? cands.filter((c) => only.includes(c.sid)) : cands.filter((c) => !c.flags.length);
  for (const c of list) {
    const out = join(dir(pref, "spots", c.sid), "spot.json");
    if (existsSync(out)) { console.log("済", c.sid, c.name); continue; }
    const ap = await get(`https://www.jalan.net/kankou/${c.sid}/activity_plan/`);
    const ids = [...new Set([...ap.matchAll(/\/activity\/(l[0-9A-F]{9})\//g)].map((m) => m[1]))];
    const plans: Plan[] = [];
    for (const id of ids.slice(0, 8)) {
      const ph = await get(`https://www.jalan.net/kankou/${c.sid}/activity/${id}/`);
      const t = toText(ph);
      const after = (k: string, n = 80) => { const i = t.indexOf(k); return i < 0 ? "" : t.slice(i + k.length, i + k.length + n).replace(/\n/g, " ").trim(); };
      const priceM = t.match(/(大人|一般|お一人様|1名|中学生以上|小学生以上)[^\n]{0,12}\n?([\d,]+円～?)/);
      plans.push({
        id,
        title: z2h((ph.match(/<title>([^<]+)/)?.[1] ?? "").split("｜")[0].split("/")[0].replace(/ - じゃらん.*$/, "").trim()),
        price: priceM ? `${priceM[1]} ${priceM[2]}` : "",
        period: after("開催期間", 70),
        duration: after("所要時間", 30),
        age: after("対象年齢", 30),
        photos: [...new Set([...ph.matchAll(/https:\/\/cdn\.activityboard\.jp\/[A-Za-z0-9]+\/pictures\/[A-Za-z0-9]+\/[A-Za-z0-9]+\.jpg/g)].map((m) => m[0]))],
      });
    }
    const photos = [...new Set(plans.flatMap((p) => p.photos))].slice(0, 30);
    const spot: Spot = { ...c, plans_detail: plans, photos };
    writeFileSync(out, JSON.stringify(spot, null, 1));
    await sheet(join(dir(pref, "spots", c.sid), "sheet.jpg"), photos, `${c.name}`);
    console.log(c.sid, c.name, `プラン${plans.length}・写真${photos.length}`);
  }
}

/** 写真を番号つきで並べた1枚（人が写っていないものを選ぶため） */
async function sheet(file: string, urls: string[], title: string) {
  const W = 200, H = 150, cols = 6;
  const tiles: OverlayOptions[] = [];
  for (let i = 0; i < urls.length; i++) {
    let img: Buffer;
    try {
      const res = await fetch(urls[i], { headers: { "User-Agent": UA } });
      img = await sharp(Buffer.from(await res.arrayBuffer())).resize(W, H, { fit: "cover" }).toBuffer();
    } catch {
      img = await sharp({ create: { width: W, height: H, channels: 3, background: "#888" } }).jpeg().toBuffer();
    }
    const x = (i % cols) * W, y = 28 + Math.floor(i / cols) * H;
    tiles.push({ input: img, left: x, top: y });
    tiles.push({ input: Buffer.from(`<svg width="34" height="22"><rect width="34" height="22" fill="white"/><text x="4" y="17" font-size="16" font-family="sans-serif" fill="red">${String(i).padStart(2, "0")}</text></svg>`), left: x, top: y });
  }
  const rows = Math.max(1, Math.ceil(urls.length / cols));
  const esc = title.replace(/[<&>]/g, "");
  tiles.unshift({ input: Buffer.from(`<svg width="${W * cols}" height="28"><text x="6" y="20" font-size="18" font-family="sans-serif">${esc}</text></svg>`), left: 0, top: 0 });
  await sharp({ create: { width: W * cols, height: 28 + rows * H, channels: 3, background: "white" } }).composite(tiles).jpeg({ quality: 80 }).toFile(file);
}

type EvSpec = { title: string; date: string; end: string; start: string; endTime?: string; price: number; priceNote: string; tags: string[]; desc: string[]; photos?: number[]; childFriendly?: boolean };
type Spec = { sid: string; kind: string; name?: string; tagline: string; body: string[]; access?: string; address?: string; hours?: string; photos: number[]; ev?: EvSpec;
  /** 既定は「体験・教室」。温泉・遊園地・ホテル・公共の施設は「宿・観光」 */
  category?: string;
  /** 既定は「体験を予約する」。温泉の入館券などは「予約する」 */
  bookingLabel?: string;
  noPhotoOk?: boolean;
  /** お店自身のインスタの投稿（公式の埋めこみ）。6件まで */
  instagram?: string[] };

const NOTE_TAIL = "※情報は掲載した時点のものです。空いている日時と最新の料金は、予約のページでご確認ください。";

async function create(pref: string, specFile: string) {
  const specs = JSON.parse(readFileSync(specFile, "utf8")) as Spec[];
  const listed = await listedSids();
  const log = join(dir(pref), "created.json");
  const created = readJson<{ sid: string; name: string; oid: string; storeId: string; eventId: string | null }[]>(log, []);
  for (const sp of specs) {
    if (listed.has(sp.sid)) { console.log("載せ済みなので飛ばす", sp.sid); continue; }
    const spot = readJson<Spot | null>(join(dir(pref, "spots", sp.sid), "spot.json"), null);
    if (!spot) { console.error("gather がまだ", sp.sid); continue; }
    const photos = sp.photos.map((i) => spot.photos[i]).filter(Boolean).slice(0, 10); // 表は10枚まで
    // 人の写っていない写真が1枚もないお店は、写真なし（文字の表紙）で作る。その時は spec に photos: [] と noPhotoOk: true
    if (!photos.length && !sp.noPhotoOk) { console.error("写真がない（文字の表紙でよければ noPhotoOk: true）", sp.sid); continue; }
    const avatar = photos[0] ?? null;
    const name = sp.name ?? spot.name;
    const address = sp.address ?? spot.address;
    const access = sp.access ?? spot.access;
    const prefecture = address.match(/^(北海道|東京都|京都府|大阪府|.{2,3}県)/)?.[1] ?? "";
    const city = spot.city || address.replace(prefecture, "").match(/^(.+?[市町村区])/)?.[1] || "";
    const jalan = `https://www.jalan.net/kankou/${sp.sid}/activity_plan/`;
    const note = `${NOTE_PREFIX}（${sp.kind}・${sp.sid}）`;

    const made = await createProxyOrganizer(s, { name, contactNote: note, adminProfileId: ADMIN, switchTeam: false });
    if (!made.ok) { console.error("主催者を作れない", sp.sid, made.error); continue; }
    const oid = made.organizerId;
    const errs: unknown[] = [];
    const push = (r: { error: unknown }) => { if (r.error) errs.push(r.error); };
    push(await s.from("organizers").update({
      manual_grant_active: true, manual_grant_plan: "team", manual_grant_expires_at: new Date(Date.now() + 90 * 864e5).toISOString(),
      manual_grant_reason: "運営が代わりに作るため（じゃらんの体験ページ・受け取りで外す）", billing_source: "manual", updated_by_admin: ADMIN,
    }).eq("id", oid));
    push(await s.from("organizer_profiles").update({ display_name: name, short_bio: sp.tagline, activity_area: `${prefecture}${city}`, avatar_url: avatar }).eq("organizer_id", oid));
    const { data: org } = await s.from("organizers").select("profile_id").eq("id", oid).single();
    push(await s.from("profiles").update({ avatar_url: avatar, display_name: name }).eq("id", (org as { profile_id: string }).profile_id));

    const howTo = access ? ["", "【行き方】", access] : [];
    const description = [...sp.body, ...howTo, "", NOTE_TAIL].join("\n");
    const { data: store, error: se } = await s.from("stores").insert({
      organizer_id: oid, kind: "store", name, category: sp.category ?? "体験・教室", tagline: sp.tagline, description,
      cover_image_url: null, gallery_images: [], status: "draft", address, access_note: access || null,
      hours_label: sp.hours ?? null, booking_url: VC + encodeURIComponent(jalan), booking_label: sp.bookingLabel ?? "体験を予約する",
    }).select("id").single();
    if (se || !store) { console.error("お店を作れない", sp.sid, se); continue; }
    const storeId = (store as { id: string }).id;
    if (photos.length) push(await s.from("store_partner_photos").upsert({ store_id: storeId, source: "jalan", urls: photos, updated_at: new Date().toISOString() }));

    if (sp.instagram?.length) push(await s.from("store_instagram_posts").upsert({ store_id: storeId, urls: sp.instagram.slice(0, 6), updated_by: ADMIN }));

    let eventId: string | null = null;
    if (sp.ev) {
      const ev = sp.ev;
      const evPhotos = ev.photos ? ev.photos.map((i) => spot.photos[i]).filter(Boolean) : photos;
      const { data: e, error: ee } = await s.from("events").insert({
        organizer_id: oid, status: "draft", title: ev.title, description: [...ev.desc, ...howTo].join("\n"),
        date: ev.date, end_date: ev.end, start_time: ev.start, end_time: ev.endTime ?? null,
        location: name, address, store_id: storeId, price: ev.price, price_note: ev.priceNote,
        access: access || null, child_friendly: ev.childFriendly ?? true, prefecture, city, tags: ev.tags,
        requires_registration: false, participation_mode: "none", organizer_display_name: name,
        image_url: evPhotos[0], gallery_images: evPhotos,
      }).select("id").single();
      if (ee || !e) errs.push(ee); else eventId = (e as { id: string }).id;
    }
    created.push({ sid: sp.sid, name, oid, storeId, eventId });
    writeFileSync(log, JSON.stringify(created, null, 1));
    console.log(JSON.stringify({ name, storeId, eventId, errs }));
  }
}

async function review(pref: string) {
  const created = readJson<{ sid: string; name: string; storeId: string; eventId: string | null }[]>(join(dir(pref), "created.json"), []);
  const ids = created.map((c) => c.storeId);
  const { data: stores } = await s.from("stores").select("id, name, tagline, status, address").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data: ph } = await s.from("store_partner_photos").select("store_id, urls").in("store_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const rows = created.map((c) => {
    const st = stores?.find((x) => x.id === c.storeId);
    const urls = (ph?.find((x) => x.store_id === c.storeId)?.urls as string[] | undefined) ?? [];
    const href = st?.status === "public" ? `${SITE}/stores/${c.storeId}` : `${SITE}/stores/${c.storeId}/preview`;
    return `<tr><td><a href="${href}" target="_blank">${st?.name ?? c.name}</a><br><small>${st?.tagline ?? ""}</small><br><small>${st?.address ?? ""}</small></td>
<td>${st?.status === "public" ? "公開" : "下書き"}${c.eventId ? `<br><a href="${SITE}/events/${c.eventId}" target="_blank">イベント</a>` : ""}</td>
<td>${urls.slice(0, 5).map((u) => `<img src="${u}" loading="lazy">`).join("")}</td></tr>`;
  });
  const html = `<!doctype html><meta charset="utf-8"><title>じゃらんの下書き ${pref}</title>
<style>body{font-family:sans-serif;margin:16px}td{border-bottom:1px solid #ddd;padding:8px;vertical-align:top}img{height:80px;margin-right:4px;border-radius:4px}a{color:#0a58ca}</style>
<h1>じゃらんから作ったお店（${created.length}件）</h1><table>${rows.join("")}</table>`;
  const f = join(dir(pref), "review.html");
  writeFileSync(f, html);
  console.log(f);
}

async function publish(pref: string, only: string[]) {
  const created = readJson<{ storeId: string; eventId: string | null; name: string }[]>(join(dir(pref), "created.json"), []);
  const list = only.length ? created.filter((c) => only.includes(c.storeId)) : created;
  const now = new Date().toISOString();
  for (const c of list) {
    const r1 = await s.from("stores").update({ status: "public", published_at: now }).eq("id", c.storeId).eq("status", "draft").select("id");
    let r2: { error: unknown } = { error: null };
    if (c.eventId) r2 = await s.from("events").update({ status: "published", is_public: true, published_at: now }).eq("id", c.eventId).eq("status", "draft");
    console.log(c.name, r1.data?.length ? "公開" : "（公開済みか見つからない）", r1.error ?? "", r2.error ?? "");
  }
}

type LivePlan = { id: string; title: string; price: string; start: string; end: string; duration: string };

/** じゃらんのいまのプランを読む（プランの一覧 → 各プランのページの見出し・料金・期間・時間）。1日1回までにする（plans.json に置く） */
async function livePlans(pref: string, sid: string, today: string): Promise<LivePlan[] | null> {
  const cache = join(dir(pref, "spots", sid), "plans.json");
  const old = readJson<{ at: string; plans: LivePlan[] } | null>(cache, null);
  if (old?.at === today) return old.plans;
  const ap = await get(`https://www.jalan.net/kankou/${sid}/activity_plan/`);
  if (!ap) return null;
  const ids = [...new Set([...ap.matchAll(/\/activity\/(l[0-9A-F]{9})\//g)].map((m) => m[1]))].slice(0, 12);
  const out: LivePlan[] = [];
  for (const id of ids) {
    const ph = await get(`https://www.jalan.net/kankou/${sid}/activity/${id}/`);
    if (!ph) continue;
    const h1 = ph.match(/<h1 class="basicTitle">([^<]+)/)?.[1] ?? "";
    const title = z2h(h1.replace(/のプラン詳細\s*$/, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim());
    const t = toText(ph);
    const head = t.slice(Math.max(0, t.indexOf("のプラン詳細")));
    const pm = head.match(/\n([^\n]{1,14})\n([\d,]+円[〜～]?)/);
    const days = [...(t.match(/開催期間\n([^\n]{0,60})/)?.[1] ?? "").matchAll(/(\d{4})年(\d{2})月(\d{2})日/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
    const duration = (t.match(/所要時間\n([^\n]{1,20})/)?.[1] ?? "").trim();
    if (title) out.push({ id, title, price: pm ? `${pm[1].trim()} ${pm[2]}`.replace(/～/g, "〜") : "", start: days[0] ?? "", end: days[1] ?? "", duration });
  }
  writeFileSync(cache, JSON.stringify({ at: today, plans: out }, null, 1));
  return out;
}

/** お店のページに並べるプラン：終わったものは外し、同じ名前・料金はまとめる */
function planRows(sid: string, live: LivePlan[], today: string) {
  const seen = new Set<string>();
  const out: { title: string; price: string; duration: string; url: string }[] = [];
  for (const p of live) {
    if (p.end && p.end < today) continue;
    const title = tidyJalanPlanTitle(p.title);
    const key = `${title}|${p.price}`;
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const url = VC + encodeURIComponent(`https://www.jalan.net/kankou/${sid}/activity/${p.id}/`);
    if (isAllowedPlanUrl(url)) out.push({ title, price: p.price.slice(0, 30), duration: p.duration.slice(0, 20), url });
    if (out.length >= MAX_BOOKING_PLANS) break;
  }
  return out;
}

async function plans(pref: string, dry: boolean, jsonOut?: string) {
  const preview: Record<string, unknown> = {};
  const created = readJson<{ sid: string; storeId: string; name: string }[]>(join(dir(pref), "created.json"), []);
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  let n = 0;
  for (const c of created) {
    const live = await livePlans(pref, c.sid, today);
    if (!live) { console.log(c.name, "じゃらんのページが読めない（そのまま）"); continue; }
    const rows = planRows(c.sid, live, today);
    if (jsonOut) { preview[c.storeId] = rows; continue; }
    if (dry) { console.log(c.name, rows.length, rows.map((r) => `${r.title}／${r.price}／${r.duration}`).join(" ｜ ")); continue; }
    const r = await s.from("store_booking_plans").upsert({ store_id: c.storeId, source: "jalan", plans: rows, updated_at: new Date().toISOString() });
    if (r.error) console.log(c.name, r.error); else n++;
  }
  if (jsonOut) { writeFileSync(jsonOut, JSON.stringify(preview, null, 1)); console.log("書き出した", jsonOut); return; }
  if (!dry) console.log(`${n}件 入れた`);
}

const [cmd, pref, ...rest] = process.argv.slice(2);
if (!cmd || !pref) { console.log("使い方はファイルの先頭を見てください"); process.exit(1); }
if (cmd === "discover") await discover(pref);
else if (cmd === "gather") await gather(pref, rest);
else if (cmd === "create") await create(pref, rest[0]);
else if (cmd === "review") await review(pref);
else if (cmd === "publish") await publish(pref, rest);
else if (cmd === "plans") await plans(pref, rest.includes("--dry"), rest.includes("--json") ? rest[rest.indexOf("--json") + 1] : undefined);
else console.log("discover / gather / create / review / publish / plans のどれか");
