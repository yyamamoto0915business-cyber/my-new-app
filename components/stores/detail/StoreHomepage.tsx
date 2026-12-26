"use client";

import { StoreInstagramPosts } from "./StoreInstagramPosts";
import { StoreInquiryButton } from "@/components/stores/detail/StoreInquiryButton";
import { useStoreFavorite } from "@/lib/store-favorites";
import { StoreFollowButton } from "@/components/stores/detail/StoreFollowButton";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  Heart,
  Images,
  Instagram,
  CalendarCheck,
  MessageCircle,
  MapPin,
  Megaphone,
  Navigation,
  Phone,
  Share2,
  Sparkles,
  Store,
  TrainFront,
  Truck,
  Armchair,
  Wifi,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { StoreBookingPlan } from "@/lib/stores/booking-plans";
import { openBookingInApp } from "@/lib/native/open-booking";
import { buildGoogleMapsUrl } from "@/lib/maps-url";
import {
  DEFAULT_BOOKING_LABEL,
  normalizeLinkUrl,
  featureDefsForKind,
  formatStoreDateJa,
  STORE_NEWS_CATEGORY_LABEL,
  type StoreMenuRecord,
  type StoreNewsRecord,
  type StoreRecord,
  type StoreScheduleRecord,
} from "@/lib/stores/types";
import {
  findTodaySchedule,
  formatScheduleLocationOnly,
  formatScheduleTimeRange,
  scheduleDateShortLabel,
  scheduleStatusLabel,
  todayIsoDate,
} from "@/lib/stores/schedule-view";
import type { StoreLinkedEventView } from "@/lib/stores/store-linked-events";
import type { PublicStoreCoupon } from "@/lib/stores/coupon-shared";
import { StoreCoupons } from "@/components/stores/detail/StoreCoupons";

/**
 * お店・キッチンカーの公開ページ（ホームページ型）。
 * ホームページを持たないお店の「公式サイトの代わり」になるよう、タブをやめて1枚のページに並べる。
 * 上から：大きなカバー → すぐ動けるボタン → 見出しの帯（ついてくる）→ 紹介・メニュー・写真・お知らせ・予定・アクセス・運営。
 * PC（900px〜）は右にお店の情報と地図をまとめて置く。
 */

/** 外から借りた写真（Google マップなど）の出典。写真の URL ごとに持つ */
export type StorePhotoCredit = {
  /** 撮った人の名前 */
  author: string;
  /** 撮った人のページ */
  authorUrl?: string | null;
  /** 元の写真・お店を Google マップで開くリンク */
  sourceUrl?: string | null;
  /** 出典の名前（省くと「Google Maps」。null なら出さない＝じゃらんなど、author に出典を書くとき） */
  sourceLabel?: string | null;
};

export type StoreHomepageOrganizer = {
  id: string;
  name: string;
  avatarUrl: string | null;
  shortBio: string | null;
  instagramUrl: string | null;
  /** フォローの相手（運営のアカウント）。ないときはフォローを出さない */
  ownerProfileId?: string | null;
};

type Props = {
  store: StoreRecord;
  news: StoreNewsRecord[];
  menu: StoreMenuRecord[];
  events?: StoreLinkedEventView[];
  schedules?: StoreScheduleRecord[];
  organizer?: StoreHomepageOrganizer | null;
  /** 公開中のクーポン（なければ出さない） */
  coupons?: PublicStoreCoupon[];
  /** プレビュー（公開前）：クーポンは受け取れない */
  preview?: boolean;
  /** 運営が代わりに作り、予約リンクがアフィリエイトのとき：PR を出す（lib/stores/editorial-pr.ts） */
  editorialPr?: boolean;
  /** 外から借りた写真の出典（Google マップの写真は、出すところすべてに出典が要る） */
  photoCredits?: Record<string, StorePhotoCredit>;
  /** お店自身のインスタの投稿（公式の埋めこみで出す。lib/stores/instagram-posts.ts） */
  instagramPosts?: string[];
  /** 体験のプラン（じゃらんなど）。2つ以上あれば予約のボタンはこの欄へ移る（lib/stores/booking-plans.ts） */
  bookingPlans?: StoreBookingPlan[];
};

type SectionId = "plans" | "about" | "menu" | "photos" | "instagram" | "news" | "schedule" | "events" | "access" | "owner";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";


function mapsEmbedUrl(q: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=ja&z=16&output=embed`;
}

function splitChips(label: string | null | undefined): string[] {
  if (!label?.trim()) return [];
  return label
    .split(/[・･、,／/]/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** 「10:00〜18:00」「6:00〜25:00」などから、いま開いているかを出す（読めない書き方なら null） */
function openNow(hours: string | null | undefined, now: Date): boolean | null {
  if (!hours) return null;
  const m = hours.match(/(\d{1,2})[:：](\d{2})\s*[〜~～\-ー–—]\s*(\d{1,2})[:：](\d{2})/);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  let end = Number(m[3]) * 60 + Number(m[4]);
  if (end <= start) end += 24 * 60;
  const jst = new Date(now.getTime() + (now.getTimezoneOffset() + 9 * 60) * 60000);
  const cur = jst.getHours() * 60 + jst.getMinutes();
  return (cur >= start && cur < end) || (cur + 24 * 60 >= start && cur + 24 * 60 < end);
}

function newsTone(category: StoreNewsRecord["category"]): string {
  switch (category) {
    case "sale":
      return "bg-[#FFF1E6] text-[#C45C12]";
    case "new_item":
      return "bg-[#E8F5EC] text-[#2D7A4F]";
    case "coupon":
      return "bg-[#E8F0FA] text-[#2B5A8A]";
    case "business":
      return "bg-[#F0EAF8] text-[#6B4A8A]";
    default:
      return "bg-[#FFF8E8] text-[#9A6B12]";
  }
}

function SectionHead({ en, title, id }: { en: string; title: string; id: string }) {
  return (
    <div className="mb-3.5 tablet:mb-5">
      <p className="flex items-center gap-2 text-[10.5px] font-bold tracking-[0.28em] text-[#b0913f]">
        <span className="h-px w-6 bg-[#d9bc6e]" aria-hidden />
        {en}
      </p>
      <h2 id={id} className="mt-1 text-[20px] font-semibold text-[#173f2c] tablet:text-[24px]" style={{ fontFamily: SERIF }}>
        {title}
      </h2>
    </div>
  );
}

export function StoreHomepage({ store, news, menu, events = [], schedules = [], organizer = null, coupons = [], preview = false, editorialPr = false, photoCredits = {}, instagramPosts = [], bookingPlans = [] }: Props) {
  const isKitchen = store.kind === "kitchen_car";
  const { fav, toggle: toggleFav } = useStoreFavorite(store.id);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [active, setActive] = useState<SectionId>(!isKitchen && bookingPlans.length > 0 ? "plans" : "about");
  const navRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLElement>(null);
  const [showBar, setShowBar] = useState(false);

  useEffect(() => {
    setNow(new Date());
  }, []);

  // 借りた写真（Google マップ）が取れなかったとき（1日の枠を使い切ったなど）は、壊れた画像を出さずに外す
  const [broken, setBroken] = useState<string[]>([]);
  const onPhotoError = (src: string) => {
    if (photoCredits[src]) setBroken((b) => (b.includes(src) ? b : [...b, src]));
  };
  const photos = useMemo(() => {
    const cover = store.coverImageUrl?.trim() || "";
    const gallery = store.galleryImages.filter(Boolean);
    const list = cover ? [cover, ...gallery.filter((u) => u !== cover)] : gallery;
    return broken.length ? list.filter((u) => !broken.includes(u)) : list;
  }, [store.coverImageUrl, store.galleryImages, broken]);
  const cover = photos[0] ?? null;
  const captions = store.photoCaptions ?? {};

  const todaySchedule = isKitchen ? findTodaySchedule(schedules) : null;
  const featuredSchedule = todaySchedule ?? schedules[0] ?? null;
  const mapQuery = isKitchen ? featuredSchedule?.location?.trim() || null : store.address?.trim() || null;
  const mapsUrl = mapQuery ? buildGoogleMapsUrl(mapQuery) : null;
  const isOpen = isKitchen ? (todaySchedule ? true : null) : now ? openNow(store.hoursLabel, now) : null;

  const featureDefs = featureDefsForKind(store.kind);
  const features = store.features.filter((k) => featureDefs.some((d) => d.key === k));
  const payments = splitChips(store.paymentMethods);
  const instagram = organizer?.instagramUrl?.trim() || null;
  const bookingUrl = normalizeLinkUrl(store.bookingUrl);
  /** 予約・LINE のボタンが押されたことを数える（どのページから申し込みに進んだか。プレビューは数えない） */
  const trackLink = (link: "booking" | "line") => {
    if (preview) return;
    const body = JSON.stringify({ storeId: store.id, link });
    try {
      if (navigator.sendBeacon?.("/api/clicks", body)) return;
    } catch {
      /* sendBeacon が使えないときは下で送る */
    }
    void fetch("/api/clicks", { method: "POST", body, keepalive: true }).catch(() => {});
  };
  const lineUrl = normalizeLinkUrl(store.lineUrl);
  const plans = isKitchen ? [] : bookingPlans;
  // プランが2つ以上：予約のボタン（文字はそのまま）はプランの欄へ移り、そこで選ぶ。1つ：そのプランへ直接
  const choosePlan = plans.length >= 2;
  const bookingLabel = store.bookingLabel?.trim() || DEFAULT_BOOKING_LABEL;
  const bookingHref = plans.length === 1 ? plans[0].url : bookingUrl;
  const bookingLinkProps = (extra?: { tabIndex?: number }) =>
    choosePlan
      ? { href: "#sh-plans", ...extra }
      : {
          href: bookingHref ?? undefined,
          target: "_blank",
          rel: "noopener noreferrer",
          onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
            trackLink("booking");
            if (bookingHref) openBookingInApp(e, bookingHref);
          },
          ...extra,
        };
  // プランのカードの写真：表紙のつぎから順に。出典が要る写真（Google マップ）は小さく出せないので使わない
  const planPhotos = useMemo(
    () => photos.filter((src, i) => i > 0 && (!photoCredits[src] || photoCredits[src]!.author.includes("じゃらん"))),
    [photos, photoCredits],
  );
  const category = store.category?.trim()
    ? isKitchen && !store.category.includes("キッチンカー")
      ? `キッチンカー・${store.category}`
      : store.category
    : isKitchen
      ? "キッチンカー"
      : null;

  const menuCount = menu.length;
  const photoCount = photos.length;
  const newsCount = news.length;
  const scheduleCount = schedules.length;
  const eventCount = events.length;
  const igCount = instagramPosts.length;
  const planCount = plans.length;
  const sections = useMemo(() => {
    const list: { id: SectionId; label: string }[] = [];
    if (planCount > 0) list.push({ id: "plans", label: "プラン" });
    list.push({ id: "about", label: "紹介" });
    if (menuCount > 0) list.push({ id: "menu", label: isKitchen ? "メニュー" : "メニュー・料金" });
    if (photoCount > 1) list.push({ id: "photos", label: "写真" });
    if (igCount > 0) list.push({ id: "instagram", label: "インスタ" });
    if (newsCount > 0) list.push({ id: "news", label: "お知らせ" });
    if (isKitchen && scheduleCount > 0) list.push({ id: "schedule", label: "出店予定" });
    if (!isKitchen && eventCount > 0) list.push({ id: "events", label: "イベント" });
    list.push({ id: "access", label: isKitchen ? "出店場所" : "アクセス" });
    return list;
  }, [planCount, menuCount, photoCount, igCount, newsCount, scheduleCount, eventCount, isKitchen]);

  // 見出しの帯：いま見ている場所を光らせる
  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(`sh-${s.id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace("sh-", "") as SectionId);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    // いちばん下まで来たら、最後の見出し（アクセス）を光らせる
    const last = sections[sections.length - 1]!.id;
    const onScroll = () => {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) setActive(last);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [sections]);

  // スマホ：上のボタンが見えなくなったら下に「ルート｜Instagram」の帯を出す（最後の大きなボタンが見えたら隠す）
  useEffect(() => {
    const top = actionsRef.current;
    const end = ctaRef.current;
    if (!top || typeof IntersectionObserver === "undefined") return;
    let topGone = false;
    let endSeen = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === top) topGone = !e.isIntersecting && e.boundingClientRect.top < 0;
        if (e.target === end) endSeen = e.isIntersecting;
      }
      setShowBar(topGone && !endSeen);
    });
    io.observe(top);
    if (end) io.observe(end);
    return () => io.disconnect();
  }, []);

  // 光っている見出しを帯の中で見える位置へ
  useEffect(() => {
    // 帯の中だけを横に動かす（scrollIntoView だとページ全体が縦に動いてしまう）
    const nav = navRef.current;
    const btn = nav?.querySelector<HTMLElement>(`[data-sec="${active}"]`);
    if (nav && btn) {
      const left = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
      nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }, [active]);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: store.name, text: store.tagline ?? undefined, url });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* noop */
    }
  }

  const descStructured = useMemo(() => Boolean(store.description && splitDescription(store.description)), [store.description]);
  const accessLead = (store.accessNote ?? "").split(/[。\n]/)[0]?.trim().slice(0, 60) || null;

  // ひと目で分かる情報：営業時間・場所（市町村まで）・料金の目安・設備
  const area = (() => {
    const src = isKitchen ? (featuredSchedule ? formatScheduleLocationOnly(featuredSchedule) : null) : store.address;
    if (!src) return null;
    const t = src.replace(/〒?\s*\d{3}-?\d{4}\s*/, "").trim();
    const m = t.match(/^(.+?[都道府県])?(.+?[市区町村郡])/);
    return m ? `${m[1] ?? ""}${m[2]}` : t.slice(0, 16);
  })();
  const minPrice = menu.length > 0 ? Math.min(...menu.map((m) => m.priceYen)) : null;
  const facts: { label: string; value: string; icon: React.ReactNode }[] = [];
  if (store.hoursLabel) facts.push({ label: "営業時間", value: store.hoursLabel, icon: <Clock className="size-3.5" aria-hidden /> });
  if (area) facts.push({ label: isKitchen ? "出店場所" : "場所", value: area, icon: <MapPin className="size-3.5" aria-hidden /> });
  if (minPrice != null) facts.push({ label: "料金の目安", value: minPrice === 0 ? "無料〜" : `¥${minPrice.toLocaleString("ja-JP")}〜`, icon: <CreditCard className="size-3.5" aria-hidden /> });
  if (features.length > 0)
    facts.push({
      label: "設備・特徴",
      value: features.slice(0, 3).map((k) => (featureDefs.find((d) => d.key === k)?.label ?? k).replace(/あり$/, "")).join("・"),
      icon: <Wifi className="size-3.5" aria-hidden />,
    });

  // おすすめポイント（お店の入力から自動で3つまで）
  const points: string[] = (() => {
    const out: string[] = [];
    const h = store.hoursLabel?.match(/(\d{1,2})[:：]\d{2}\s*[〜~～\-ー–—]\s*(\d{1,2})[:：]\d{2}/);
    if (h) {
      const start = Number(h[1]);
      const end = Number(h[2]);
      if (start <= 7) out.push(`朝${start}時から使える`);
      else if (end >= 22) out.push("夜遅くまで使える");
    }
    if (/年中無休|無休/.test(store.hoursLabel ?? "")) out.push("年中無休");
    const hasWifi = features.includes("wifi");
    const hasPower = features.includes("power");
    if (hasWifi && hasPower) out.push("Wi-Fi・電源完備");
    else if (hasWifi) out.push("Wi-Fiあり");
    else if (hasPower) out.push("電源あり");
    if (features.includes("parking")) out.push("駐車場あり");
    if (features.includes("child")) out.push("子ども歓迎");
    if (features.includes("takeout")) out.push("テイクアウトOK");
    if (/会議室/.test((store.seatsInfo ?? "") + menu.map((m) => m.name).join(" "))) out.push("会議室あり");
    return out.slice(0, 4);
  })();

  // 営業時間は長くなりがちなので、区切り（／・改行）ごとに行を分けて全部見せる。長いときスマホは横いっぱい
  const hoursLines = (store.hoursLabel ?? "").split(/[／\n]+/).map((t) => t.trim()).filter(Boolean);
  const wideHours = Boolean(store.hoursLabel) && (hoursLines.length > 1 || (store.hoursLabel?.length ?? 0) > 14);

  const actionBase =
    "flex h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[14px] border text-[11px] font-bold leading-none transition active:scale-[0.97] tablet:h-11 tablet:flex-row tablet:gap-1.5 tablet:text-[13px]";

  const infoRows = (
    <dl className="divide-y divide-[#eef1ec] text-[14px]">
      {store.hoursLabel ? (
        <InfoRow icon={<Clock className="size-4" aria-hidden />} label="営業時間">
          {store.hoursLabel}
        </InfoRow>
      ) : null}
      {!isKitchen && store.address ? (
        <InfoRow icon={<MapPin className="size-4" aria-hidden />} label="住所">
          {store.address}
        </InfoRow>
      ) : null}
      {store.seatsInfo ? (
        <InfoRow icon={<Armchair className="size-4" aria-hidden />} label={isKitchen ? "規模" : "席・設備"}>
          {store.seatsInfo}
        </InfoRow>
      ) : null}
      {payments.length > 0 ? (
        <InfoRow icon={<CreditCard className="size-4" aria-hidden />} label="支払い">
          <span className="flex flex-wrap gap-1.5">
            {payments.map((p) => (
              <span key={p} className="rounded-full border border-[#e3e8e2] bg-[#f7f9f6] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#2f4a3b]">
                {p}
              </span>
            ))}
          </span>
        </InfoRow>
      ) : null}
      {store.phone ? (
        <InfoRow icon={<Phone className="size-4" aria-hidden />} label="電話">
          <a href={`tel:${store.phone.replace(/-/g, "")}`} className="font-semibold text-[#1f5e3a] underline-offset-2 hover:underline">
            {store.phone}
          </a>
        </InfoRow>
      ) : null}
      {store.websiteUrl ? (
        <InfoRow icon={<ExternalLink className="size-4" aria-hidden />} label="サイト">
          <a href={store.websiteUrl} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-[#1f5e3a] underline-offset-2 hover:underline">
            {store.websiteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        </InfoRow>
      ) : null}
    </dl>
  );

  const mapBlock = mapQuery ? (
    <div className="relative min-h-[240px] bg-[#eef2ec] tablet:min-h-full">
      <iframe title={`${store.name}の地図`} src={mapsEmbedUrl(mapQuery)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 h-full w-full border-0" />
    </div>
  ) : null;

  return (
    <div className="bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_40%,#f7f9f6_100%)] pb-12 min-[900px]:pb-16">
      {/* ── 写真（スマホは1枚、タブレット・PC は大1枚＋小4枚） ───────────── */}
      <section aria-label={store.name} className="mx-auto w-full max-w-[1120px] tablet:px-5 tablet:pt-4 min-[900px]:px-8 min-[900px]:pt-6">
        <div className="relative">
          {photos.length >= 5 ? (
            <div className="hidden h-[300px] grid-cols-4 grid-rows-2 gap-[3px] overflow-hidden rounded-[28px] shadow-[0_18px_40px_rgba(22,56,40,0.12)] tablet:grid min-[900px]:h-[380px]">
              {photos.slice(0, 5).map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => setLightbox(i)}
                  className={cn("group relative overflow-hidden bg-[#dfe8de]", i === 0 && "col-span-2 row-span-2")}
                  aria-label={`写真${i + 1}を大きく見る`}
                >
                  <Image src={src} alt="" fill priority={i === 0} onError={() => onPhotoError(src)} sizes={i === 0 ? "560px" : "280px"} className="object-cover brightness-[1.04] saturate-[1.06] transition duration-[900ms] ease-out group-hover:scale-[1.05]" unoptimized />
                  <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,250,235,0.10),transparent_45%,rgba(11,33,23,0.10))]" aria-hidden />
                  {captions[src] ? <PhotoCaption text={captions[src]} top={i === 0} /> : null}
                  {photoCredits[src] ? <PhotoCreditTag credit={photoCredits[src]} top={i === 0 || i >= 3} /> : null}
                </button>
              ))}
            </div>
          ) : null}
          <div className={cn("relative h-[min(56vw,260px)] overflow-hidden bg-[#dfe8de] tablet:h-[340px] tablet:rounded-[28px] min-[900px]:h-[380px]", photos.length >= 5 && "tablet:hidden")}>
            {cover ? (
              <button type="button" onClick={() => setLightbox(0)} className="absolute inset-0" aria-label="写真を大きく見る">
                <Image src={cover} alt="" fill priority onError={() => onPhotoError(cover)} sizes="(max-width: 1120px) 100vw, 1120px" className="object-cover" unoptimized />
                {photoCredits[cover] ? <PhotoCreditTag credit={photoCredits[cover]} top /> : null}
              </button>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#f6ebc8_0,transparent_45%),linear-gradient(135deg,#245a3e,#0e2a1d)]">
                {isKitchen ? <Truck className="size-16 text-[#d9bc6e]/70" aria-hidden /> : <Store className="size-16 text-[#d9bc6e]/70" aria-hidden />}
              </div>
            )}
          </div>
          {photos.length > 1 ? (
            <button
              type="button"
              onClick={() => setLightbox(0)}
              className="absolute bottom-10 right-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-bold text-[#173f2c] shadow-[0_2px_10px_rgba(0,0,0,0.18)] backdrop-blur-sm tablet:bottom-auto tablet:right-4 tablet:top-4"
            >
              <Images className="size-3.5" aria-hidden />
              すべての写真（{photos.length}枚）
            </button>
          ) : null}
        </div>

        {/* ── お店のカード（写真に少し重ねる） ───────────── */}
        <div className="relative z-[1] -mt-7 px-3 tablet:-mt-10 tablet:px-6 min-[900px]:px-10">
          <div className="rounded-[22px] border border-[#e6ebe5] bg-white px-4 py-4 shadow-[0_10px_30px_rgba(22,56,40,0.10)] tablet:px-6 tablet:py-5">
            {/* 広い PC（1180px〜）は2列：左に名前と行き方、右に申し込みとボタン（左右の重さをそろえる） */}
            <div className="flex flex-col gap-3 tablet:gap-4 min-[1180px]:grid min-[1180px]:grid-cols-[minmax(0,1fr)_440px] min-[1180px]:items-center min-[1180px]:gap-x-12 min-[1180px]:gap-y-4">
              <div className="flex min-w-0 items-center gap-3.5 tablet:gap-5 min-[1180px]:col-start-1 min-[1180px]:row-start-1">
                {/* インスタのアカウントのように、名前の左に主催者のアイコン（押すと投稿とプロフィール） */}
                {organizer ? (
                  <Link
                    href={`/organizers/${organizer.id}`}
                    aria-label={`${organizer.name}の投稿とプロフィール`}
                    className="group shrink-0 rounded-full bg-gradient-to-br from-[#f6e3a3] via-[#c9a44c] to-[#2f6a4a] p-[2px] shadow-[0_4px_14px_rgba(176,145,63,0.25)] transition active:scale-95"
                  >
                    <span className="relative block size-[58px] overflow-hidden rounded-full border-[3px] border-white bg-[#fbf7ea] tablet:size-[84px] min-[900px]:size-[92px]">
                      {organizer.avatarUrl ? (
                        <Image src={organizer.avatarUrl} alt="" fill sizes="92px" className="object-cover transition duration-500 group-hover:scale-105" unoptimized />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[22px] font-bold text-[#b0913f]" style={{ fontFamily: SERIF }}>{organizer.name.slice(0, 1)}</span>
                      )}
                    </span>
                  </Link>
                ) : null}
              <div className="min-w-0 flex-1">
                {editorialPr ? (
                  <p className="mb-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#d9bc6e] bg-[linear-gradient(110deg,#f6e3a3_0%,#e6c872_35%,#fff6d8_50%,#e6c872_65%,#f6e3a3_100%)] bg-[length:200%_100%] px-2 py-0.5 text-[10.5px] font-bold tracking-[0.12em] text-[#3b2f0b] shadow-[0_2px_8px_rgba(176,145,63,0.3)] motion-safe:animate-[org-badge-shimmer_3.2s_linear_infinite]">
                      <Sparkles className="size-3" aria-hidden />
                      PR
                    </span>
                  </p>
                ) : null}
                {category ? (
                  <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.24em] text-[#b0913f]">
                    <span className="h-px w-7 bg-gradient-to-r from-[#d9bc6e] to-transparent" aria-hidden />
                    {category}
                  </p>
                ) : null}
                <h1
                  className="mt-1 text-[23px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [text-wrap:balance] [word-break:keep-all] tablet:text-[30px] min-[900px]:text-[34px]"
                  style={{ fontFamily: SERIF }}
                >
                  {store.name}
                </h1>
                {store.tagline ? <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#4f6157] [overflow-wrap:anywhere] [word-break:keep-all] tablet:mt-2 tablet:text-[16px]" style={{ fontFamily: SERIF }}>{store.tagline}</p> : null}
                {/* 投稿とプロフィールの横にフォロー（名前の横に置くと、名前が押されて2行になる・PC は右の列とぶつかる） */}
                {organizer ? (
                  <div className="mt-2 flex min-w-0 items-center gap-3 tablet:mt-2.5">
                    {!preview && organizer.ownerProfileId ? <StoreFollowButton targetUserId={organizer.ownerProfileId} /> : null}
                    <Link
                      href={`/organizers/${organizer.id}`}
                      className="inline-flex min-w-0 items-center gap-1 text-[12.5px] font-bold text-[#9a7b2c] underline-offset-4 hover:underline tablet:text-[13px]"
                    >
                      <span className="min-w-0 truncate">
                        {organizer.name.replace(/\s/g, "") === store.name.replace(/\s/g, "") ? "投稿とプロフィール" : `${organizer.name}の投稿とプロフィール`}
                      </span>
                      <ChevronRight className="size-3.5 shrink-0" aria-hidden />
                    </Link>
                  </div>
                ) : null}
              </div>
              </div>
              <div className="flex flex-col gap-3 min-[1180px]:contents">
                <div className={cn("flex min-w-0 flex-wrap items-center gap-2 min-[1180px]:col-start-1 min-[1180px]:row-start-2 min-[1180px]:self-start", organizer && "min-[1180px]:pl-[116px]")}>
                  {isOpen === true ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-[#e6f4ea] px-3 py-1 text-[12px] font-bold text-[#1f6a42]">
                      <span className="relative flex size-2" aria-hidden>
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[#2f9a5a] opacity-60 motion-safe:animate-ping" />
                        <span className="relative inline-flex size-2 rounded-full bg-[#2f9a5a]" />
                      </span>
                      {isKitchen ? "本日出店" : "営業中"}
                    </span>
                  ) : isOpen === false ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f1ee] px-2.5 py-1 text-[12px] font-bold text-[#6b776f]">
                      <span className="size-1.5 rounded-full bg-[#a9b3ac]" aria-hidden />
                      営業時間外
                    </span>
                  ) : null}
                  {isKitchen && featuredSchedule ? (
                    <span className="inline-flex min-w-0 items-center gap-1 text-[13px] font-semibold text-[#2f4a3b]">
                      <MapPin className="size-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                      <span className="truncate">
                        {todaySchedule ? "今日：" : `${scheduleDateShortLabel(featuredSchedule.eventDate)}：`}
                        {formatScheduleLocationOnly(featuredSchedule)}
                      </span>
                    </span>
                  ) : null}
                  {/* 行き方のはじめの一文（最寄り駅から何分か）。名前の下が空かないように */}
                  {!isKitchen && accessLead ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[#2f4a3b]">
                      <TrainFront className="size-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                      <span className="min-w-0">{accessLead}</span>
                    </span>
                  ) : null}
                </div>

              <div className="flex shrink-0 flex-col gap-2 min-[1180px]:col-start-2 min-[1180px]:row-span-2 min-[1180px]:row-start-1">
              {bookingUrl || lineUrl ? (
                <div className="flex gap-2">
                  {bookingUrl ? (
                    <a {...bookingLinkProps()} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#d9bc6e] bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] px-3 text-[13.5px] font-bold text-[#3b2f0b] shadow-[0_3px_10px_rgba(176,145,63,0.25)]">
                      <CalendarCheck className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">{bookingLabel}</span>
                    </a>
                  ) : null}
                  {lineUrl ? (
                    <a href={lineUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackLink("line")} className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-[#bfe3cb] bg-[#f1faf4] px-4 text-[13.5px] font-bold text-[#1a7a43]">
                      <MessageCircle className="size-4" aria-hidden />
                      LINE
                    </a>
                  ) : null}
                </div>
              ) : null}
              {editorialPr && bookingUrl ? (
                <p className="-mt-0.5 text-[11.5px] leading-relaxed text-[#7a857e]">
                  予約は外部のサイトで行います。このリンクから予約されると、まちのはに紹介料が支払われることがあります。
                  {/* 楽天ウェブサービスのデータを出すときのクレジット（規約） */}
                  {/rakuten\.co\.jp/.test(bookingUrl) ? (
                    <>
                      {" "}
                      <a href="https://developers.rakuten.com/" target="_blank" rel="noopener noreferrer" className="underline">
                        Supported by Rakuten Developers
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
              <div ref={actionsRef} className="flex gap-1.5 tablet:gap-2">
                {mapsUrl ? (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={cn(actionBase, "border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8] shadow-[0_3px_10px_rgba(14,42,29,0.18)]")}>
                    <Navigation className="size-4" aria-hidden />
                    ルート
                  </a>
                ) : null}
                {store.phone ? (
                  <a href={`tel:${store.phone.replace(/-/g, "")}`} className={cn(actionBase, "border-[#dbe5dd] bg-white text-[#173f2c]")}>
                    <Phone className="size-4" aria-hidden />
                    電話
                  </a>
                ) : null}
                {instagram ? (
                  <a href={instagram} target="_blank" rel="noopener noreferrer" className={cn(actionBase, "border-[#dbe5dd] bg-white text-[#173f2c]")}>
                    <Instagram className="size-4" aria-hidden />
                    Instagram
                  </a>
                ) : null}
                {/* ♡・共有・チャットは、ひとつにまとめた小さな帯（文字のボタンとの大きさのバランスをとる） */}
                <div className="flex min-h-11 shrink-0 items-stretch overflow-hidden rounded-[14px] border border-[#dbe5dd] bg-white">
                  {!preview && store.organizerId ? (
                    <StoreInquiryButton
                      organizerId={store.organizerId}
                      storeName={store.name}
                      isKitchen={store.kind === "kitchen_car"}
                      iconOnly
                      label={store.kind === "kitchen_car" ? "キッチンカーに問い合わせる" : "お店に問い合わせる"}
                      className="flex w-9 tablet:w-10 items-center justify-center text-[#173f2c] transition active:bg-[#f3f9f5]"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={toggleFav}
                    aria-pressed={fav}
                    aria-label={fav ? "お気に入り解除" : "お気に入りに追加"}
                    className={cn("flex w-9 tablet:w-10 items-center justify-center transition active:bg-[#f3f9f5]", store.organizerId && !preview && "border-l border-[#e8eee9]", fav ? "text-[#d0567a]" : "text-[#173f2c]")}
                  >
                    <Heart className="size-[18px]" fill={fav ? "currentColor" : "none"} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => void share()}
                    aria-label="このページを共有"
                    className="flex w-9 tablet:w-10 items-center justify-center border-l border-[#e8eee9] text-[#173f2c] transition active:bg-[#f3f9f5]"
                  >
                    {copied ? <Check className="size-[18px] text-[#2f9a5a]" aria-hidden /> : <Share2 className="size-[18px]" aria-hidden />}
                  </button>
                </div>
              </div>
              </div>
              </div>
            </div>
            {copied ? <p className="mt-1.5 text-right text-[12px] font-bold text-[#2f9a5a]">ページのURLをコピーしました</p> : null}


            {/* ── ひと目で分かる情報 ───────────── */}
            {facts.length > 0 ? (
              <dl className={cn("mt-4 grid border-t border-[#efe8d6] tablet:mt-5 tablet:pt-1", facts.length >= 3 ? "grid-cols-2 tablet:grid-cols-4" : "grid-cols-2")}>
                {facts.map((f, i) => {
                  const isHours = i === 0 && Boolean(store.hoursLabel);
                  // スマホの2列の中の位置（横いっぱいの営業時間は2つ分）
                  const pos = wideHours && i > 0 ? i + 1 : i;
                  return (
                    <div
                      key={f.label}
                      className={cn(
                        "min-w-0 px-1 py-3 tablet:px-4 tablet:py-3.5",
                        pos % 2 === 1 && "border-l border-[#efe8d6] pl-3.5",
                        pos >= 2 && "border-t border-[#efe8d6] tablet:border-t-0",
                        i >= 1 && "tablet:border-l tablet:border-[#efe8d6] tablet:pl-4",
                        i === 0 && "tablet:pl-0",
                        isHours && wideHours && "col-span-2 tablet:col-span-1",
                      )}
                    >
                      <dt className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-[0.08em] text-[#9a8550]">
                        <span className="flex size-6 items-center justify-center rounded-full bg-[#fbf3dc] text-[#b0913f]">{f.icon}</span>
                        {f.label}
                      </dt>
                      <dd className={cn("mt-1 text-[14.5px] tablet:mt-1.5 font-bold leading-snug text-[#163828] tablet:text-[16px]", !isHours && "line-clamp-2")} title={f.value}>
                        {isHours ? hoursLines.map((line, n) => <span key={n} className="block">{line}</span>) : f.value}
                      </dd>
                    </div>
                );
                })}
              </dl>
            ) : null}
          </div>
        </div>
      </section>

      {/* ── おすすめポイント ───────────── */}
      {points.length > 0 ? (
        <ul className="mx-auto mt-4 flex max-w-[1120px] flex-wrap justify-center gap-x-4 tablet:mt-5 tablet:gap-x-5 gap-y-2 px-4 tablet:px-5 min-[900px]:px-8">
          {points.map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#2f4a3b] tablet:text-[14px]">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#173f2c] text-[#e9d495]">
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>
              {t}
            </li>
          ))}
        </ul>
      ) : null}

      {/* ── クーポン（あるときだけ） ───────────── */}
      <StoreCoupons storeId={store.id} storeName={store.name} coupons={coupons} preview={preview || store.status !== "public"} />

      {/* ── 見出しの帯（ついてくる） ───────────────── */}
      <div className="sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-30 mt-5 border-y border-[#ece7d8] bg-[#faf8f2]/95 backdrop-blur-md min-[900px]:top-[var(--mg-pc-top-nav-h)]">
        <div ref={navRef} className="mx-auto flex max-w-[1120px] gap-1 overflow-x-auto px-3 [scrollbar-width:none] tablet:px-5 min-[900px]:px-8 [&::-webkit-scrollbar]:hidden">
          {sections.map((s) => (
            <a
              key={s.id}
              data-sec={s.id}
              href={`#sh-${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(`sh-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                setActive(s.id);
              }}
              className={cn(
                "relative shrink-0 whitespace-nowrap px-3 py-3 text-[13px] font-bold transition-colors",
                active === s.id ? "text-[#173f2c]" : "text-[#8a968c]",
              )}
            >
              {s.label}
              <span className={cn("absolute inset-x-3 bottom-0 h-[2.5px] rounded-full transition-opacity", active === s.id ? "bg-[#c9a54e] opacity-100" : "opacity-0")} />
            </a>
          ))}
        </div>
      </div>

      {/* ── 中身 ─────────────────────────────── */}
      <div className="mx-auto mt-7 max-w-[880px] px-4 tablet:mt-8 tablet:px-6 min-[900px]:mt-10">
        <div className="min-w-0 space-y-11 tablet:space-y-16">
          {/* 体験のプラン（じゃらんなど）：選んでから、そのプランの予約ページへ */}
          {plans.length > 0 ? (
            <section id="sh-plans" aria-labelledby="sh-plans-h" className="scroll-mt-[120px]">
              <SectionHead en="PLANS" title="体験のプラン" id="sh-plans-h" />
              <p className="-mt-1 mb-3 text-[12.5px] leading-relaxed text-[#6b776f]">
                料金と時間を見てから選べます。予約と支払いは、じゃらん 遊び・体験予約で行います。
              </p>
              <ul className="grid gap-2.5 tablet:grid-cols-2 tablet:gap-3">
                {plans.map((p, i) => {
                  const img = planPhotos.length ? planPhotos[i % planPhotos.length] : null;
                  return (
                    <li key={p.url + i}>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          trackLink("booking");
                          openBookingInApp(e, p.url);
                        }}
                        className="group flex h-full gap-3 rounded-[16px] border border-[#ece6d6] bg-white p-2.5 transition-colors hover:border-[#d9bc6e]"
                      >
                        {img ? (
                          <span className="relative size-[88px] shrink-0 overflow-hidden rounded-[11px] bg-[#eef3ef] tablet:size-[96px]">
                            <Image src={img} alt="" fill sizes="96px" className="object-cover" unoptimized />
                          </span>
                        ) : null}
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="line-clamp-2 text-[13.5px] font-bold leading-snug text-[#1a2a20] [overflow-wrap:anywhere]">{p.title}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-[#6b776f]">
                            {p.price ? <span className="font-bold text-[#9a5b1e]">{p.price}</span> : null}
                            {p.duration ? (
                              <span className="inline-flex items-center gap-0.5">
                                <Clock className="size-3" aria-hidden />
                                {p.duration}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-auto inline-flex items-center gap-0.5 self-start pt-2 text-[12.5px] font-bold text-[#7a5f1c] group-hover:underline">
                            このプランを予約
                            <ChevronRight className="size-3.5" aria-hidden />
                          </span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
              {planPhotos.some((src) => photoCredits[src]) ? (
                <p className="mt-2 text-[11px] text-[#8a968c]">写真：じゃらん 遊び・体験予約</p>
              ) : null}
            </section>
          ) : null}

          {/* 紹介 */}
          <section id="sh-about" aria-labelledby="sh-about-h" className="scroll-mt-[120px]">
            <SectionHead en="ABOUT" title={isKitchen ? "このキッチンカーについて" : "このお店について"} id="sh-about-h" />
            {store.description && descStructured ? (
              <ExpandableText
                text={store.description}
                aside={
                  photos[1] ? (
                    <button type="button" onClick={() => setLightbox(1)} className="relative aspect-[4/3] overflow-hidden rounded-[18px]">
                      <Image src={photos[1]} alt="" fill sizes="280px" className="object-cover" unoptimized />
                      {photoCredits[photos[1]] ? <PhotoCreditTag credit={photoCredits[photos[1]]!} /> : null}
                    </button>
                  ) : null
                }
              />
            ) : (
            <div className={cn("grid gap-4", photos[1] && "tablet:grid-cols-[minmax(0,1fr)_260px] tablet:gap-7")}>
              {store.description ? (
                <ExpandableText text={store.description} />
              ) : (
                <p className="text-[14px] text-[#8a968c]">紹介文はまだありません。</p>
              )}
              {photos[1] ? (
                <button type="button" onClick={() => setLightbox(1)} className="relative hidden aspect-[4/3] self-start overflow-hidden rounded-[18px] tablet:block">
                  <Image src={photos[1]} alt="" fill sizes="260px" className="object-cover" unoptimized />
                  {photoCredits[photos[1]] ? <PhotoCreditTag credit={photoCredits[photos[1]]!} /> : null}
                </button>
              ) : null}
            </div>
            )}
          </section>

          {/* メニュー・料金 */}
          {menu.length > 0 ? (
            <section id="sh-menu" aria-labelledby="sh-menu-h" className="scroll-mt-[120px]">
              <SectionHead en="MENU" title={isKitchen ? "メニュー" : "メニュー・料金"} id="sh-menu-h" />
              <MenuList items={menu} />
            </section>
          ) : null}

          {/* 写真（上で見せていない写真だけ。スマホは上が1枚なので2枚目から） */}
          {photos.length > 1 ? (
            <section id="sh-photos" aria-labelledby="sh-photos-h" className="scroll-mt-[120px]">
              <SectionHead en="GALLERY" title="写真" id="sh-photos-h" />
              <div className="grid grid-cols-2 gap-2 tablet:grid-cols-3">
                {photos.map((src, i) =>
                  i === 0 ? null : (
                    <button
                      key={src + i}
                      type="button"
                      onClick={() => setLightbox(i)}
                      className={cn(
                        "group relative aspect-[4/3] overflow-hidden rounded-[16px] bg-[#eef2ec]",
                        photos.length >= 5 && i < 5 && "tablet:hidden",
                      )}
                      aria-label={`写真${i + 1}を大きく見る`}
                    >
                      <Image src={src} alt={captions[src] ?? ""} fill onError={() => onPhotoError(src)} sizes="(max-width: 600px) 50vw, 290px" className="object-cover transition duration-[900ms] ease-out group-hover:scale-[1.05]" unoptimized />
                      {captions[src] ? <PhotoCaption text={captions[src]} /> : null}
                      {photoCredits[src] ? <PhotoCreditTag credit={photoCredits[src]} /> : null}
                    </button>
                  ),
                )}
                {photos.length >= 5 ? (
                  <button
                    type="button"
                    onClick={() => setLightbox(0)}
                    className="group relative hidden aspect-[4/3] overflow-hidden rounded-[16px] bg-[#173f2c] tablet:block"
                  >
                    <Image src={photos[0]!} alt="" fill sizes="290px" className="object-cover opacity-40 transition duration-[900ms] group-hover:scale-[1.05]" unoptimized />
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-white">
                      <Images className="size-6 text-[#e9d495]" aria-hidden />
                      <span className="text-[14px] font-bold">すべての写真</span>
                      <span className="text-[12px] text-white/80">{photos.length}枚</span>
                    </span>
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setLightbox(0)}
                className={cn(
                  "mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border border-[#e1dccb] bg-white text-[13.5px] font-bold text-[#173f2c] hover:border-[#c9a54e]",
                  "tablet:hidden",
                )}
              >
                <Images className="size-4" aria-hidden />
                すべての写真を見る（{photos.length}枚）
              </button>
            </section>
          ) : null}

          {/* お店のインスタ（公式の埋めこみ） */}
          {igCount > 0 ? (
            <section id="sh-instagram" aria-labelledby="sh-instagram-h" className="scroll-mt-[120px]">
              <SectionHead en="INSTAGRAM" title="お店のインスタから" id="sh-instagram-h" />
              <StoreInstagramPosts urls={instagramPosts} />
            </section>
          ) : null}

          {/* お知らせ */}
          {news.length > 0 ? (
            <section id="sh-news" aria-labelledby="sh-news-h" className="scroll-mt-[120px]">
              <SectionHead en="NEWS" title="お知らせ" id="sh-news-h" />
              <NewsList items={news} />
            </section>
          ) : null}

          {/* 出店予定（キッチンカー） */}
          {isKitchen && schedules.length > 0 ? (
            <section id="sh-schedule" aria-labelledby="sh-schedule-h" className="scroll-mt-[120px]">
              <SectionHead en="SCHEDULE" title="出店予定" id="sh-schedule-h" />
              <ScheduleList items={schedules} />
            </section>
          ) : null}

          {/* イベント（お店） */}
          {!isKitchen && events.length > 0 ? (
            <section id="sh-events" aria-labelledby="sh-events-h" className="scroll-mt-[120px]">
              <SectionHead en="EVENTS" title="開催予定のイベント" id="sh-events-h" />
              <ul className="space-y-2">
                {events.slice(0, 6).map((ev) => (
                  <li key={ev.id}>
                    <Link href={ev.href} className="flex items-center gap-3 rounded-[16px] border border-[#e3e8e2] bg-white px-4 py-3 transition hover:border-[#c9a54e]">
                      <span className="shrink-0 rounded-[10px] bg-[#f6ebc8] px-2.5 py-1.5 text-[12px] font-bold text-[#7a5f1c]">{ev.dateLabel}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[#163828]">{ev.title}</span>
                      <ChevronRight className="size-4 shrink-0 text-[#b9c4bc]" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* アクセス・お店の情報（ここ1か所にまとめる） */}
          <section id="sh-access" aria-labelledby="sh-access-h" className="scroll-mt-[120px]">
            <SectionHead en="ACCESS" title={isKitchen ? "出店場所・情報" : "アクセス・店舗情報"} id="sh-access-h" />
            <div className="overflow-hidden rounded-[22px] border border-[#e6e1d2] bg-white shadow-[0_6px_22px_rgba(22,56,40,0.05)] tablet:grid tablet:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              {mapBlock ?? (
                <p className="flex min-h-[180px] items-center justify-center bg-[#f7f6f0] px-4 py-6 text-center text-[13px] text-[#8a968c]">
                  {isKitchen ? "出店場所は、予定が公開されるとここに出ます。" : "住所はまだ登録されていません。"}
                </p>
              )}
              <div className="px-5 py-2 tablet:px-6">
                {infoRows}
                {store.accessNote ? <p className="border-t border-[#eef1ec] py-3 text-[12.5px] leading-relaxed text-[#56645b]">{store.accessNote}</p> : null}
              </div>
            </div>
          </section>

          {/* 運営 */}
          {organizer && organizer.name.replace(/\s/g, "") !== store.name.replace(/\s/g, "") ? (
            <section aria-label="運営" className="rounded-[20px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-4 tablet:p-5">
              <p className="text-[10.5px] font-bold tracking-[0.22em] text-[#b0913f]">ORGANIZER</p>
              <Link href={`/organizers/${organizer.id}`} className="mt-2 flex items-center gap-3">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-full border border-[#ecdcae] bg-white">
                  {organizer.avatarUrl ? (
                    <Image src={organizer.avatarUrl} alt="" fill sizes="48px" className="object-cover" unoptimized />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[18px] font-bold text-[#b0913f]">{organizer.name.slice(0, 1)}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-[#163828]">{organizer.name}</span>
                  {organizer.shortBio ? <span className="mt-0.5 block truncate text-[12.5px] text-[#6b776f]">{organizer.shortBio}</span> : null}
                </span>
                <span className="shrink-0 text-[12.5px] font-bold text-[#1f5e3a]">ページを見る ›</span>
              </Link>
            </section>
          ) : null}
        </div>

      </div>

      {/* ── 最後のひと押し ───────────── */}
      {mapsUrl || instagram ? (
        <section ref={ctaRef} className="mx-auto mt-10 max-w-[1120px] tablet:mt-14 px-4 tablet:px-5 min-[900px]:px-8">
          <div className="relative overflow-hidden rounded-[28px] bg-[#173f2c] px-5 py-8 text-center tablet:px-6 tablet:py-14">
            {/* 借りた写真（出典が要る）は飾りの背景には使わない */}
            {cover && !photoCredits[cover] ? <Image src={cover} alt="" fill sizes="1120px" className="object-cover opacity-35" unoptimized /> : null}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(217,188,110,0.25),transparent_60%),linear-gradient(180deg,rgba(14,42,29,0.55),rgba(14,42,29,0.85))]" aria-hidden />
            <div className="relative">
              <p className="text-[11px] font-bold tracking-[0.3em] text-[#e9d495]">VISIT</p>
              <p className="mt-2 text-[22px] font-semibold leading-snug text-white [text-wrap:balance] [word-break:keep-all] tablet:text-[28px]" style={{ fontFamily: SERIF }}>
                {store.name}へ、行ってみよう
              </p>
              {store.hoursLabel ? <p className="mt-2 text-[13px] text-white/80">{store.hoursLabel}</p> : null}
              <div className="mx-auto mt-6 flex max-w-[420px] flex-col gap-2.5 tablet:flex-row">
                {bookingUrl ? (
                  <a {...bookingLinkProps()} className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[14px] bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] px-4 tablet:flex-1 text-[14px] font-bold text-[#3b2f0b] shadow-[0_6px_18px_rgba(0,0,0,0.2)]">
                    <CalendarCheck className="size-4" aria-hidden />
                    {bookingLabel}
                  </a>
                ) : null}
                {lineUrl && !bookingUrl ? (
                  <a href={lineUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackLink("line")} className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-white/40 tablet:flex-1 text-[14px] font-bold text-white backdrop-blur-sm hover:bg-white/10">
                    <MessageCircle className="size-4" aria-hidden />
                    LINE
                  </a>
                ) : null}
                {mapsUrl ? (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[14px] bg-[#f6ebc8] tablet:flex-1 text-[14px] font-bold text-[#173f2c] shadow-[0_6px_18px_rgba(0,0,0,0.2)]">
                    <Navigation className="size-4" aria-hidden />
                    ルートを見る
                  </a>
                ) : null}
                {instagram && !bookingUrl && !lineUrl ? (
                  <a href={instagram} target="_blank" rel="noopener noreferrer" className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-white/40 tablet:flex-1 text-[14px] font-bold text-white backdrop-blur-sm hover:bg-white/10">
                    <Instagram className="size-4" aria-hidden />
                    Instagram
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── スマホ：スクロール中も押せる帯（下のメニューの上） ───────────── */}
      {mapsUrl || instagram || store.phone || bookingUrl || lineUrl ? (
        <div
          aria-hidden={!showBar}
          className={cn(
            "fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-40 transition-all duration-300 tablet:hidden",
            showBar ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
          )}
        >
          <div className="flex items-center gap-2 rounded-[18px] border border-[#e6e1d2] bg-white/95 p-1.5 shadow-[0_8px_24px_rgba(22,56,40,0.16)] backdrop-blur-md">
            {bookingUrl ? (
              <a {...bookingLinkProps({ tabIndex: showBar ? 0 : -1 })} className="flex h-10 flex-[1.6] items-center justify-center gap-1.5 rounded-[13px] bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] text-[13px] font-bold text-[#3b2f0b]">
                <CalendarCheck className="size-4" aria-hidden />
                <span className="truncate">{bookingLabel}</span>
              </a>
            ) : lineUrl ? (
              <a href={lineUrl} target="_blank" rel="noopener noreferrer" tabIndex={showBar ? 0 : -1} className="flex h-10 flex-[1.6] items-center justify-center gap-1.5 rounded-[13px] bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] text-[13px] font-bold text-[#3b2f0b]">
                {bookingUrl ? <CalendarCheck className="size-4" aria-hidden /> : <MessageCircle className="size-4" aria-hidden />}
                <span className="truncate">{bookingUrl ? bookingLabel : "LINE"}</span>
              </a>
            ) : null}
            {mapsUrl ? (
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" tabIndex={showBar ? 0 : -1} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[13px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[13px] font-bold text-[#f6ebc8]">
                <Navigation className="size-4" aria-hidden />
                ルート
              </a>
            ) : null}
            {store.phone ? (
              <a href={`tel:${store.phone.replace(/-/g, "")}`} tabIndex={showBar ? 0 : -1} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[13px] border border-[#dbe5dd] text-[13px] font-bold text-[#173f2c]">
                <Phone className="size-4" aria-hidden />
                電話
              </a>
            ) : null}
            {instagram && !bookingUrl && !lineUrl ? (
              <a href={instagram} target="_blank" rel="noopener noreferrer" tabIndex={showBar ? 0 : -1} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[13px] border border-[#dbe5dd] text-[13px] font-bold text-[#173f2c]">
                <Instagram className="size-4" aria-hidden />
                Instagram
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {lightbox !== null && photos.length > 0 ? (
        <Lightbox photos={photos} captions={captions} credits={photoCredits} index={lightbox} onChange={setLightbox} onClose={() => setLightbox(null)} />
      ) : null}
    </div>
  );
}

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <dt className="flex w-[84px] shrink-0 items-start gap-1.5 pt-0.5 text-[12.5px] font-bold text-[#8a7a55]">
        <span className="text-[#b0913f]">{icon}</span>
        {label}
      </dt>
      <dd className="min-w-0 flex-1 leading-relaxed text-[#1f2f26]">{children}</dd>
    </div>
  );
}

/**
 * 紹介文を【見出し】ごとに分ける（見出しがなければ null＝これまでどおりの文章）。
 * 「・項目：中身」は線だけの表、「・」は印つきの箇条書き、「※」は小さな注意書き
 */
type DescBlock = { title: string | null; lines: string[] };
function splitDescription(text: string): DescBlock[] | null {
  if (!/^【[^】\n]{1,40}】\s*$/m.test(text)) return null;
  const blocks: DescBlock[] = [];
  let cur: DescBlock = { title: null, lines: [] };
  const push = () => {
    let a = 0;
    let z = cur.lines.length;
    while (a < z && !cur.lines[a]) a++;
    while (z > a && !cur.lines[z - 1]) z--;
    const lines = cur.lines.slice(a, z);
    if (cur.title || lines.length > 0) blocks.push({ title: cur.title, lines });
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const h = line.match(/^【([^】]{1,40})】$/);
    if (h) {
      push();
      cur = { title: h[1]!, lines: [] };
    } else if (line.startsWith("※") && cur.title) {
      push();
      cur = { title: null, lines: [line] };
    } else cur.lines.push(line);
  }
  push();
  return blocks;
}

function DescBody({ lines }: { lines: string[] }) {
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line) {
      i++;
      continue;
    }
    if (line.startsWith("・")) {
      const items: string[] = [];
      while (i < lines.length && lines[i]!.startsWith("・")) items.push(lines[i++]!.slice(1).trim());
      out.push(
        <ul key={i} className="divide-y divide-dashed divide-[#e6dcc0] rounded-[14px] bg-white/70 px-4 ring-1 ring-[#ece5d2]">
          {items.map((t, j) => {
            const m = t.match(/^([^：:]{1,8})[：:]\s*(.+)$/);
            return m ? (
              <li key={j} className="grid grid-cols-[4.8em_minmax(0,1fr)] gap-3 py-2.5 tablet:grid-cols-[6em_minmax(0,1fr)]">
                <span className="text-[12px] font-bold leading-[1.9] tracking-[0.08em] text-[#9a7b2c] tablet:text-[12.5px]">{m[1]}</span>
                <span className="text-[14px] font-semibold leading-[1.75] text-[#1f3428] tablet:text-[15.5px]">{m[2]}</span>
              </li>
            ) : (
              <li key={j} className="flex gap-2.5 py-2.5 text-[14px] leading-[1.75] text-[#2b3a31] tablet:text-[15px]">
                <Check className="mt-[5px] size-3.5 shrink-0 text-[#b0913f]" strokeWidth={3} aria-hidden />
                <span>{t}</span>
              </li>
            );
          })}
        </ul>,
      );
      continue;
    }
    // 「○○先生・△△先生・…」のような名前の並びは札にする
    const names = line.replace(/\s*ほか$/, "").split("・");
    if (names.length >= 3 && !/[。、]/.test(line) && names.every((n) => n.length > 0 && n.length <= 10)) {
      out.push(
        <div key={i} className="flex flex-wrap gap-2">
          {names.map((n) => (
            <span key={n} className="rounded-full border border-[#e3d7b4] bg-[#fbf7ea] px-3 py-1 text-[13.5px] font-semibold text-[#3a4a3f]">
              {n}
            </span>
          ))}
          {/ほか$/.test(line) ? <span className="self-center text-[13px] text-[#8a968c]">ほか</span> : null}
        </div>,
      );
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i] && !lines[i]!.startsWith("・")) para.push(lines[i++]!);
    out.push(
      <p key={i} className="whitespace-pre-line text-[14.5px] leading-[1.95] text-[#2b3a31] tablet:text-[15.5px] tablet:leading-[2]">
        {para.join("\n")}
      </p>,
    );
  }
  return <div className="space-y-3">{out}</div>;
}

function ExpandableText({ text, aside }: { text: string; aside?: React.ReactNode }) {
  const blocks = useMemo(() => splitDescription(text), [text]);
  const long = text.length > 160;
  const [open, setOpen] = useState(false);
  if (!blocks) {
    return (
      <div>
        <p className={cn("whitespace-pre-line text-[15px] leading-[1.95] text-[#2b3a31]", long && !open && "line-clamp-5 tablet:line-clamp-none")}>{text}</p>
        {long ? (
          <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1.5 text-[13px] font-bold text-[#1f5e3a] tablet:hidden">
            {open ? "閉じる" : "続きを読む"}
          </button>
        ) : null}
      </div>
    );
  }
  // スマホはこれまでどおりの文章。タブレット・PC は見出しと表で読みやすく
  return (
    <div>
      {/* スマホ：見出しの下に中身。途中まで見せて下をぼかし「続きを読む」 */}
      <div className="tablet:hidden">
        <div className={cn("relative", long && !open && "max-h-[360px] overflow-hidden")}>
          <div className="space-y-6">
            {blocks.map((b, i) =>
              b.title ? (
                <section key={i} className={cn(i > 0 && "border-t border-[#ece5d2] pt-5")}>
                  <h3 className="mb-2.5 flex items-center gap-2 text-[16px] font-bold tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: SERIF }}>
                    <span className="h-px w-4 bg-[#c9a44c]" aria-hidden />
                    {b.title}
                  </h3>
                  <DescBody lines={b.lines} />
                </section>
              ) : i === 0 && !b.lines[0]?.startsWith("※") ? (
                <p key={i} className="whitespace-pre-line text-[15.5px] leading-[2] text-[#1f3428]" style={{ fontFamily: SERIF }}>
                  {b.lines.join("\n")}
                </p>
              ) : (
                <p key={i} className="whitespace-pre-line text-[12px] leading-relaxed text-[#7a857e]">
                  {b.lines.join("\n")}
                </p>
              ),
            )}
          </div>
          {long && !open ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#faf8f2] to-transparent" aria-hidden /> : null}
        </div>
        {long ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-3 inline-flex items-center gap-1 rounded-full border border-[#d9cfae] bg-white px-4 py-2 text-[13px] font-bold text-[#1f5e3a]"
          >
            {open ? "閉じる" : "続きを読む"}
            <ChevronRight className={cn("size-3.5 transition", open ? "-rotate-90" : "rotate-90")} aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="hidden tablet:block">
        {(() => {
          const leadBlock = blocks[0] && !blocks[0].title && !blocks[0].lines[0]?.startsWith("※") ? blocks[0] : null;
          const rest = leadBlock ? blocks.slice(1) : blocks;
          return (
            <>
              {leadBlock || aside ? (
                <div className={cn("grid gap-7", aside && "grid-cols-[minmax(0,1fr)_280px] items-center")}>
                  {leadBlock ? (
                    <p className="whitespace-pre-line text-[17px] leading-[2.05] text-[#1f3428]" style={{ fontFamily: SERIF }}>
                      {leadBlock.lines.join("\n")}
                    </p>
                  ) : <div />}
                  {aside}
                </div>
              ) : null}
              <div className="mt-8 border-t border-[#e6dcc0]">
                {rest.map((b, i) =>
                  b.title ? (
                    <section key={i} className="grid grid-cols-[150px_minmax(0,1fr)] gap-8 border-b border-[#ece5d2] py-6 min-[900px]:grid-cols-[180px_minmax(0,1fr)]">
                      <h3 className="flex items-start gap-2.5 pt-0.5 text-[17px] font-bold leading-snug tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: SERIF }}>
                        <span className="mt-[11px] h-px w-4 shrink-0 bg-[#c9a44c]" aria-hidden />
                        {b.title}
                      </h3>
                      <DescBody lines={b.lines} />
                    </section>
                  ) : (
                    <p key={i} className="mt-5 whitespace-pre-line text-[12.5px] leading-relaxed text-[#7a857e]">
                      {b.lines.join("\n")}
                    </p>
                  ),
                )}
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}

/** 料金・メニューを名前から分ける（「月額」「回数券」など）。分けられないときは1つのまま */
function groupMenu(items: StoreMenuRecord[]): { title: string | null; items: StoreMenuRecord[] }[] {
  const rules: { title: string; re: RegExp }[] = [
    { title: "月額プラン", re: /^月額|月会員|マンスリー/ },
    { title: "回数券・チケット", re: /回数券|チケット|パス/ },
  ];
  const groups = new Map<string, StoreMenuRecord[]>();
  for (const m of items) {
    const hit = rules.find((r) => r.re.test(m.name));
    const key = hit?.title ?? "__base";
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  if (groups.size <= 1) return [{ title: null, items }];
  const order = ["__base", ...rules.map((r) => r.title)];
  return order
    .filter((k) => groups.has(k))
    .map((k) => ({ title: k === "__base" ? "時間・1回の利用" : k, items: groups.get(k)! }));
}

function MenuList({ items }: { items: StoreMenuRecord[] }) {
  const withPhotos = items.filter((m) => m.imageUrl).length >= Math.ceil(items.length / 2);
  if (withPhotos) {
    return (
      <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-3 tablet:gap-3">
        {items.map((m) => (
          <article key={m.id} className="overflow-hidden rounded-[18px] border border-[#e3e8e2] bg-white">
            <div className="relative aspect-[4/3] bg-[#eef2ec]">
              {m.imageUrl ? <Image src={m.imageUrl} alt="" fill sizes="(max-width: 600px) 50vw, 280px" className="object-cover" unoptimized /> : null}
            </div>
            <div className="p-3">
              <h3 className="line-clamp-2 text-[14px] font-bold leading-snug text-[#163828]">{m.name}</h3>
              {m.description ? <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#6b776f]">{m.description}</p> : null}
              <p className="mt-1.5 text-[15px] font-bold tabular-nums text-[#7a5f1c]">{m.priceYen === 0 ? "無料" : `¥${m.priceYen.toLocaleString("ja-JP")}`}</p>
            </div>
          </article>
        ))}
      </div>
    );
  }
  const groups = groupMenu(items);
  return (
    <div className="space-y-5 tablet:space-y-7">
      {groups.map((g) => (
        <div key={g.title ?? "all"}>
          {g.title ? (
            <h3 className="mb-2.5 flex items-center gap-2 text-[13.5px] tablet:mb-3 font-bold text-[#7a5f1c]">
              {g.title}
              <span className="h-px flex-1 bg-[#ebe3cc]" aria-hidden />
            </h3>
          ) : null}
          <ul className="grid divide-y divide-[#efe9d8] overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white shadow-[0_2px_10px_rgba(22,56,40,0.04)] tablet:gap-2.5 tablet:divide-y-0 tablet:overflow-visible tablet:rounded-none tablet:border-0 tablet:bg-transparent tablet:shadow-none tablet:grid-cols-2">
            {g.items.map((m) => {
              const strip = g.title ? m.name.replace(/^月額\s*/, "") : m.name;
              return (
                <li key={m.id} className="flex gap-3 px-4 py-3 tablet:flex-col tablet:gap-0 tablet:rounded-[18px] tablet:border tablet:border-[#e6e1d2] tablet:bg-white tablet:py-3.5 tablet:shadow-[0_2px_10px_rgba(22,56,40,0.04)]">
                  {m.imageUrl ? (
                    <span className="relative size-11 shrink-0 overflow-hidden rounded-[10px] bg-[#eef2ec] tablet:hidden">
                      <Image src={m.imageUrl} alt="" fill sizes="44px" className="object-cover" unoptimized />
                    </span>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3 tablet:items-start">
                      <p className="min-w-0 text-[14px] font-bold leading-snug text-[#163828]">{strip}</p>
                      <p className="shrink-0 text-[17px] font-bold leading-none tabular-nums text-[#173f2c] tablet:hidden" style={{ fontFamily: SERIF }}>
                        {m.priceYen === 0 ? "無料" : <><span className="mr-0.5 text-[12px]">¥</span>{m.priceYen.toLocaleString("ja-JP")}</>}
                        {g.title === "月額プラン" ? <span className="ml-0.5 text-[11px] font-semibold text-[#8a968c]">/月</span> : null}
                      </p>
                      {m.imageUrl ? (
                        <span className="relative hidden size-11 shrink-0 overflow-hidden rounded-[10px] bg-[#eef2ec] tablet:block">
                          <Image src={m.imageUrl} alt="" fill sizes="44px" className="object-cover" unoptimized />
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 hidden text-[22px] font-bold leading-none tabular-nums text-[#173f2c] tablet:block" style={{ fontFamily: SERIF }}>
                      {m.priceYen === 0 ? "無料" : <><span className="mr-0.5 text-[14px]">¥</span>{m.priceYen.toLocaleString("ja-JP")}</>}
                      {g.title === "月額プラン" ? <span className="ml-0.5 text-[12px] font-semibold text-[#8a968c]">/月</span> : null}
                    </p>
                    {m.description ? <p className="mt-1 text-[12px] leading-relaxed text-[#6b776f] tablet:mt-2 tablet:border-t tablet:border-dashed tablet:border-[#ebe3cc] tablet:pt-2">{m.description}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function NewsList({ items }: { items: StoreNewsRecord[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 3);
  return (
    <div>
      <ul className="space-y-2.5">
        {shown.map((n) => {
          const period = [n.periodStart ? formatStoreDateJa(n.periodStart) : null, n.periodEnd ? formatStoreDateJa(n.periodEnd) : null].filter(Boolean).join(" ～ ");
          return (
            <li key={n.id} className="flex gap-3 rounded-[18px] border border-[#e3e8e2] bg-white p-3">
              {n.thumbnailUrl ? (
                <span className="relative size-20 shrink-0 overflow-hidden rounded-[12px] bg-[#eef2ec] tablet:size-24">
                  <Image src={n.thumbnailUrl} alt="" fill sizes="96px" className="object-cover" unoptimized />
                </span>
              ) : (
                <span className="flex size-20 shrink-0 items-center justify-center rounded-[12px] bg-[#f6ebc8] text-[#b0913f] tablet:size-24">
                  <Megaphone className="size-6" aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-bold", newsTone(n.category))}>{STORE_NEWS_CATEGORY_LABEL[n.category]}</span>
                <h3 className="mt-1 line-clamp-2 text-[14.5px] font-bold leading-snug text-[#163828]">{n.title}</h3>
                {n.excerpt ? <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-relaxed text-[#6b776f]">{n.excerpt}</p> : null}
                {period ? <time className="mt-1 block text-[11.5px] text-[#8a968c]">{period}</time> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length > 3 ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 flex h-11 w-full items-center justify-center rounded-[14px] border border-[#dbe5dd] bg-white text-[13.5px] font-bold text-[#173f2c]">
          {all ? "閉じる" : `すべて見る（${items.length}件）`}
        </button>
      ) : null}
    </div>
  );
}

function ScheduleList({ items }: { items: StoreScheduleRecord[] }) {
  const [all, setAll] = useState(false);
  const today = todayIsoDate();
  const shown = all ? items : items.slice(0, 4);
  return (
    <div>
      <ul className="space-y-2">
        {shown.map((s) => {
          const isToday = s.eventDate === today;
          const time = formatScheduleTimeRange(s.startTime, s.endTime);
          return (
            <li key={s.id} className={cn("flex items-center gap-3 rounded-[16px] border bg-white px-4 py-3", isToday ? "border-[#9fd0b0]" : "border-[#e3e8e2]")}>
              <span className={cn("shrink-0 rounded-[10px] px-2.5 py-1.5 text-center text-[12px] font-bold", isToday ? "bg-[#e6f4ea] text-[#1f6a42]" : "bg-[#f6ebc8] text-[#7a5f1c]")}>
                {isToday ? "本日" : scheduleDateShortLabel(s.eventDate)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold text-[#163828]">{formatScheduleLocationOnly(s)}</span>
                <span className="block truncate text-[12px] text-[#6b776f]">
                  {s.eventName}
                  {time ? `・${time}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-[11.5px] font-bold text-[#8a968c]">{isToday ? "出店中" : scheduleStatusLabel(s.status)}</span>
            </li>
          );
        })}
      </ul>
      {items.length > 4 ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 flex h-11 w-full items-center justify-center rounded-[14px] border border-[#dbe5dd] bg-white text-[13.5px] font-bold text-[#173f2c]">
          {all ? "閉じる" : `すべて見る（${items.length}件）`}
        </button>
      ) : null}
    </div>
  );
}

/** 写真の一言。大きい写真はお店のカードが下に重なるので、上に出す */
function PhotoCaption({ text, top = false }: { text: string; top?: boolean }) {
  if (top) {
    return (
      <span className="pointer-events-none absolute left-4 top-4 max-w-[70%] rounded-full bg-black/45 px-3 py-1.5 text-left backdrop-blur-sm">
        <span className="block truncate text-[12.5px] font-bold text-white">{text}</span>
      </span>
    );
  }
  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-3 pb-2.5 pt-8 text-left">
      <span className="block truncate text-[12.5px] font-bold text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.4)]">{text}</span>
    </span>
  );
}

/** 写真の右下の小さな出典（押せる部品の中に置くのでリンクにはしない。リンクは大きく見る画面で） */
function PhotoCreditTag({ credit, top = false }: { credit: StorePhotoCredit; top?: boolean }) {
  // 上の大きな写真は下側がお店の情報の枠に隠れるので、左上に出す
  return (
    <span className={cn("pointer-events-none absolute max-w-[calc(100%-12px)]", top ? "left-2 top-2" : "bottom-1.5 right-1.5")}>
      <span className="flex items-center rounded-full bg-black/40 px-2 py-[3px] text-[10px] font-semibold leading-none text-white/95 backdrop-blur-[2px]">
        {/* 撮った人の名前は長ければ省くが、「Google Maps」は決まりで省略・翻訳しない */}
        <span className="min-w-0 truncate">写真：{credit.author}</span>
        {credit.sourceLabel !== null ? (
          <span className="shrink-0 whitespace-nowrap">
            {"\u00a0·\u00a0"}
            <span translate="no">{credit.sourceLabel ?? "Google Maps"}</span>
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** 大きく見る画面の出典（撮った人と元の写真へのリンク） */
function PhotoCreditLine({ credit }: { credit: StorePhotoCredit }) {
  const link = "underline decoration-white/40 underline-offset-2 hover:decoration-white";
  return (
    <p className="px-4 pt-1 text-center text-[11.5px] text-white/75">
      写真：
      {credit.authorUrl ? (
        <a href={credit.authorUrl} target="_blank" rel="noopener noreferrer" className={link}>
          {credit.author}
        </a>
      ) : (
        credit.author
      )}
      {credit.sourceLabel !== null ? (
        <>
          {" · "}
          {credit.sourceUrl ? (
            <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className={link} translate="no">
              {credit.sourceLabel ?? "Google Maps"}
            </a>
          ) : (
            <span translate="no">{credit.sourceLabel ?? "Google Maps"}</span>
          )}
        </>
      ) : null}
    </p>
  );
}

function Lightbox({
  photos,
  captions = {},
  credits = {},
  index,
  onChange,
  onClose,
}: {
  photos: string[];
  captions?: Record<string, string>;
  credits?: Record<string, StorePhotoCredit>;
  index: number;
  onChange: (i: number) => void;
  onClose: () => void;
}) {
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onChange((index + 1) % photos.length);
      if (e.key === "ArrowLeft") onChange((index - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, photos.length, onChange, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="写真"
      className="fixed inset-0 z-[200] flex flex-col bg-black/92"
      onTouchStart={(e) => (startX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (startX.current == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? startX.current) - startX.current;
        if (Math.abs(dx) > 50) onChange(dx < 0 ? (index + 1) % photos.length : (index - 1 + photos.length) % photos.length);
        startX.current = null;
      }}
    >
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(12px+env(safe-area-inset-top,0px))] text-white">
        <span className="text-[13px] font-bold tabular-nums">
          {index + 1} / {photos.length}
        </span>
        <button type="button" onClick={onClose} aria-label="閉じる" className="flex size-10 items-center justify-center rounded-full bg-white/10">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Image src={photos[index]!} alt={captions[photos[index]!] ?? ""} fill sizes="100vw" className="object-contain" unoptimized />
        {photos.length > 1 ? (
          <>
            <button type="button" onClick={() => onChange((index - 1 + photos.length) % photos.length)} aria-label="前の写真" className="absolute left-3 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white tablet:flex">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => onChange((index + 1) % photos.length)} aria-label="次の写真" className="absolute right-3 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white tablet:flex">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>
      <p className="min-h-[1.6em] px-4 pt-3 text-center text-[14px] font-bold text-white" aria-live="polite">
        {captions[photos[index]!] ?? ""}
      </p>
      {credits[photos[index]!] ? <PhotoCreditLine credit={credits[photos[index]!]!} /> : null}
      <div className="flex justify-center gap-1.5 overflow-x-auto px-4 pb-[calc(14px+env(safe-area-inset-bottom,0px))] pt-2">
        {photos.map((src, i) => (
          <button key={src + i} type="button" onClick={() => onChange(i)} aria-label={`写真${i + 1}`} className={cn("relative size-12 shrink-0 overflow-hidden rounded-[8px] border-2", i === index ? "border-[#d9bc6e]" : "border-transparent opacity-60")}>
            <Image src={src} alt="" fill sizes="48px" className="object-cover" unoptimized />
          </button>
        ))}
      </div>
    </div>
  );
}
