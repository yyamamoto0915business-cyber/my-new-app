"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Baby,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  CloudRain,
  HandHeart,
  Images,
  MapPin,
  MessageCircle,
  Navigation,
  Share2,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import type { Event } from "@/lib/db/types";
import { cn } from "@/lib/utils";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import { getEventStatus } from "@/lib/events";
import { getPrimaryCategory } from "@/lib/inferCategory";
import { CATEGORY_LABELS } from "@/lib/categories";
import { formatEventScheduleLabel } from "@/lib/event-recurrence";
import { buildGoogleMapsUrl } from "@/lib/maps-url";
import { isBookmarked, toggleBookmark } from "@/lib/bookmark-storage";
import { EventQnASection } from "@/components/event-qna-section";
import { useEventVolunteerRecruitment } from "@/hooks/use-event-volunteer-recruitment";
import { useEventOrganizerConsult } from "@/app/events/[id]/event-organizer-consult-provider";

/**
 * イベントの公開ページ。お店・ボランティア募集のページと同じ「1枚のホームページ」の作り。
 * 上から：大きなカバー → 写真に重ねたイベントのカード（申し込み・相談・保存・共有、ひと目で分かる4つ）
 * → 見出しの帯（ついてくる）→ 概要・ゲーム・手伝い・参加方法・会場・Q&A・主催者・応援 → 最後のひと押し。
 * 申し込みなどの動く部品は、サーバー側で作って slot として受け取り、カードの中に置く（動きは変えない）。
 */

type SectionId = "about" | "games" | "volunteer" | "join" | "access" | "qna" | "organizer" | "support";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

type Props = {
  eventId: string;
  event: Event;
  shareUrl: string;
  organizerId?: string;
  organizerAvatarUrl?: string;
  organizerRegion?: string;
  organizerBio?: string;
  organizerName: string;
  /** 申し込み・参加のボタン一式（受付中のときだけ。ゲームに参加するボタンを含む） */
  primaryActionsSlot: React.ReactNode;
  /** このイベントで遊べるゲームの欄（なければ null） */
  gamesSlot?: React.ReactNode;
  /** 応援・協賛の欄 */
  supportSlot?: React.ReactNode;
  /** ひもづいたお店のカード（お店のページと予約ボタンへ） */
  linkedStoreSlot?: React.ReactNode;
  receptionLabel: string;
  participationReception: string;
};

function mapsEmbedUrl(q: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=ja&z=16&output=embed`;
}

function buildCalendarUrl(title: string, date: string, startTime: string, endTime?: string, place?: string): string {
  const pad = (s: string | undefined) => (s ?? "").replace(/-/g, "").replace(/:/g, "");
  const start = `${pad(date)}T${pad(startTime || "00:00")}00`;
  const end = endTime ? `${pad(date)}T${pad(endTime)}00` : start;
  const params = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${start}/${end}`, ctz: "Asia/Tokyo" });
  if (place) params.set("location", place);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function SectionHead({ en, title, id }: { en: string; title: string; id: string }) {
  return (
    <div className="mb-2.5 tablet:mb-5">
      <p className="flex items-center gap-2 text-[10.5px] font-bold tracking-[0.28em] text-[#b0913f]">
        <span className="h-px w-6 bg-[#d9bc6e]" aria-hidden />
        {en}
      </p>
      <h2 id={id} className="mt-0.5 text-[18px] font-semibold text-[#173f2c] tablet:mt-1 tablet:text-[24px]" style={{ fontFamily: SERIF }}>
        {title}
      </h2>
    </div>
  );
}

export function EventHomepage({
  eventId,
  event,
  shareUrl,
  organizerId,
  organizerAvatarUrl,
  organizerRegion,
  organizerBio,
  organizerName,
  primaryActionsSlot,
  gamesSlot,
  supportSlot,
  linkedStoreSlot,
  receptionLabel,
  participationReception,
}: Props) {
  const { openConsult, opening: consulting } = useEventOrganizerConsult();
  const { recruitment, hasRecruitment } = useEventVolunteerRecruitment(eventId);
  const status = getEventStatus(event);
  const isAvailable = status === "available";
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [active, setActive] = useState<SectionId>("about");
  const [showBar, setShowBar] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setSaved(isBookmarked(eventId));
  }, [eventId]);

  const photos = useMemo(() => {
    const cover = event.imageUrl?.trim() || "";
    const gallery = (event.galleryImages ?? []).filter(Boolean);
    return cover ? [cover, ...gallery.filter((u) => u !== cover)] : gallery;
  }, [event.imageUrl, event.galleryImages]);
  const cover = photos[0] ?? null;

  const category = getPrimaryCategory(event);
  const categoryLabel = category ? CATEGORY_LABELS[category] : null;
  const dateLine = formatEventScheduleLabel(event.date, event.startTime, event.endTime, event.recurrence ?? "none", event.recurrenceCount, event.endDate);
  const priceMain = (event.price ?? 0) === 0 ? "無料" : `¥${Number(event.price).toLocaleString("ja-JP")}`;
  const placeLine = [event.location, event.address].filter(Boolean).join("　");
  const mapQuery =
    event.latitude != null && event.longitude != null ? `${event.latitude},${event.longitude}` : event.address || event.location || null;
  const mapsUrl = mapQuery ? buildGoogleMapsUrl(event.address || event.location || mapQuery) : null;
  const participationMode = event.participationMode ?? (event.requiresRegistration ? "required" : "none");
  const bringItems = (event.itemsToBring ?? []).filter(Boolean);
  const description = event.description ?? "";

  const statusChip =
    status === "ended"
      ? { text: "終了", tone: "gray" as const }
      : status === "full"
        ? { text: "満員", tone: "gray" as const }
        : { text: receptionLabel, tone: "green" as const };

  const points = useMemo(() => {
    const out: string[] = [];
    if ((event.price ?? 0) === 0) out.push("参加無料");
    if (participationMode !== "required") out.push("申し込み不要");
    if (event.childFriendly) out.push("子ども連れOK");
    if (event.eventFormat === "online") out.push("オンライン開催");
    else if (event.eventFormat === "hybrid") out.push("オンライン参加もOK");
    if (event.englishGuideAvailable) out.push("英語の案内あり");
    return out.slice(0, 4);
  }, [event.price, participationMode, event.childFriendly, event.eventFormat, event.englishGuideAvailable]);

  const sections = useMemo(() => {
    const list: { id: SectionId; label: string }[] = [{ id: "about", label: "概要" }];
    if (gamesSlot) list.push({ id: "games", label: "ゲーム" });
    if (hasRecruitment) list.push({ id: "volunteer", label: "お手伝い" });
    list.push({ id: "join", label: "参加方法" });
    list.push({ id: "access", label: "会場" });
    list.push({ id: "qna", label: "Q&A" });
    list.push({ id: "organizer", label: "主催者" });
    if (supportSlot) list.push({ id: "support", label: "応援" });
    return list;
  }, [gamesSlot, hasRecruitment, supportSlot]);

  // 見出しの帯：いま見ている場所を光らせる
  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(`ev-${s.id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace("ev-", "") as SectionId);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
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

  useEffect(() => {
    const nav = navRef.current;
    const btn = nav?.querySelector<HTMLElement>(`[data-sec="${active}"]`);
    if (nav && btn) {
      const left = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
      nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }, [active]);

  // スマホ：上の申し込みのボタンが見えなくなったら、下に「申し込みへ」の帯を出す（最後の大きなカードが見えたら隠す）
  useEffect(() => {
    const top = actionsRef.current;
    const end = ctaRef.current;
    if (!top || !isAvailable || typeof IntersectionObserver === "undefined") return;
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
  }, [isAvailable]);

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, url: shareUrl });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* noop */
    }
  }

  const calendarUrl = buildCalendarUrl(event.title, event.date, event.startTime, event.endTime, placeLine);
  const facts = [
    { label: "日時", value: dateLine, icon: <CalendarDays className="size-3.5" aria-hidden /> },
    { label: "場所", value: event.location || event.address || "—", icon: <MapPin className="size-3.5" aria-hidden /> },
    { label: "参加費", value: priceMain, sub: event.priceNote ?? null, icon: <Wallet className="size-3.5" aria-hidden /> },
    { label: "受付", value: participationReception, icon: <Ticket className="size-3.5" aria-hidden /> },
  ];

  const roundBtn =
    "flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-[#dbe5dd] bg-white text-[#173f2c] transition active:scale-[0.95]";

  return (
    <div className="bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_40%,#f7f9f6_100%)] pb-12 min-[900px]:pb-16">
      {/* 戻る：スマホは時計の表示（画面の一番上）と重ならないよう下げ、押しやすい大きさに */}
      <div className="mx-auto max-w-[1120px] px-3 pb-2 pt-[calc(8px+env(safe-area-inset-top,0px))] tablet:px-5 min-[900px]:px-8 min-[900px]:pt-2">
        <Link
          href="/events"
          className="inline-flex h-10 items-center gap-1 rounded-full border border-[#dfe7e0] bg-white pl-2.5 pr-4 text-[14px] font-bold text-[#1f5e3a] shadow-[0_1px_4px_rgba(22,56,40,0.06)] active:bg-[#f3f7f4] min-[900px]:h-auto min-[900px]:border-0 min-[900px]:bg-transparent min-[900px]:p-0 min-[900px]:text-[13px] min-[900px]:shadow-none"
        >
          <ChevronLeft className="size-[18px] min-[900px]:size-4" aria-hidden />
          イベント一覧
        </Link>
      </div>

      {/* ── カバー（縦長のチラシも切れないよう、ぼかした背景の上に全体を置く） ───────────── */}
      <section aria-label={event.title} className="mx-auto w-full max-w-[1120px] tablet:px-5 min-[900px]:px-8">
        <div className="relative h-[min(62vw,290px)] overflow-hidden bg-[#173f2c] tablet:h-[360px] tablet:rounded-[28px] min-[900px]:h-[400px]">
          {cover ? (
            <button type="button" onClick={() => setLightbox(0)} className="absolute inset-0" aria-label="写真を大きく見る">
              <Image src={cover} alt="" fill sizes="1120px" className="scale-110 object-cover opacity-70 blur-2xl" unoptimized aria-hidden />
              <Image src={cover} alt={event.title} fill priority sizes="(max-width: 1120px) 100vw, 1120px" className="object-contain" unoptimized />
            </button>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_25%_15%,rgba(246,235,200,0.22)_0,transparent_45%),linear-gradient(135deg,#245a3e,#0e2a1d)] text-center">
              <CalendarDays className="size-11 text-[#d9bc6e]/80" aria-hidden />
              <p className="mt-2 text-[11px] font-bold tracking-[0.42em] text-[#e9d495]/80">EVENT</p>
            </div>
          )}
          {/* 提携先（じゃらん 遊び・体験予約）の写真は出典を添える（お店のページと同じ決まり） */}
          {isPartnerImageUrl(cover) ? (
            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-semibold text-white tablet:left-4 tablet:top-4">
              写真：じゃらん 遊び・体験予約
            </span>
          ) : null}
          {photos.length > 1 ? (
            <button
              type="button"
              onClick={() => setLightbox(0)}
              className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-bold text-[#173f2c] shadow-[0_2px_10px_rgba(0,0,0,0.18)] tablet:right-4 tablet:top-4"
            >
              <Images className="size-3.5" aria-hidden />
              写真（{photos.length}枚）
            </button>
          ) : null}
        </div>

        {/* ── イベントのカード（写真に少し重ねる） ───────────── */}
        <div className="relative z-[1] -mt-7 px-3 tablet:-mt-10 tablet:px-6 min-[900px]:px-10">
          <div className="rounded-[22px] border border-[#e6ebe5] bg-white px-4 py-4 shadow-[0_10px_30px_rgba(22,56,40,0.10)] tablet:px-6 tablet:py-5">
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.24em] text-[#b0913f]">
              <span className="h-px w-7 bg-gradient-to-r from-[#d9bc6e] to-transparent" aria-hidden />
              {categoryLabel ?? "イベント"}
            </p>
            <h1
              className="mt-1 text-[23px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [text-wrap:balance] [word-break:keep-all] tablet:text-[30px] min-[900px]:text-[34px]"
              style={{ fontFamily: SERIF }}
            >
              {event.title}
            </h1>
            {organizerName ? <p className="mt-1.5 text-[13px] text-[#4f6157] tablet:text-[14.5px]">主催：{organizerName}</p> : null}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {statusChip.tone === "green" ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-[#e6f4ea] px-3 py-1 text-[12px] font-bold text-[#1f6a42]">
                  <span className="relative flex size-2" aria-hidden>
                    <span className="absolute inline-flex h-full w-full rounded-full bg-[#2f9a5a] opacity-60 motion-safe:animate-ping" />
                    <span className="relative inline-flex size-2 rounded-full bg-[#2f9a5a]" />
                  </span>
                  {statusChip.text}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f1ee] px-2.5 py-1 text-[12px] font-bold text-[#6b776f]">
                  <span className="size-1.5 rounded-full bg-[#a9b3ac]" aria-hidden />
                  {statusChip.text}
                </span>
              )}
              {event.registrationDeadline && isAvailable ? (
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2f4a3b]">
                  <Clock className="size-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                  申込しめきり {event.registrationDeadline}
                </span>
              ) : null}
            </div>

            {/* 申し込み・参加のボタン（動きはこれまでと同じ部品） */}
            {primaryActionsSlot ? (
              <div ref={actionsRef} className="mg-event-detail mt-3 min-[900px]:max-w-[520px]">
                {primaryActionsSlot}
              </div>
            ) : (
              <div ref={actionsRef} />
            )}

            {/* 相談・予定に追加・保存・共有 */}
            <div className="mt-2.5 flex gap-2 min-[900px]:max-w-[520px]">
              <button
                type="button"
                onClick={() => openConsult("question")}
                disabled={consulting}
                className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#dbe5dd] bg-white text-[13.5px] font-bold text-[#173f2c] transition active:scale-[0.97] disabled:opacity-60"
              >
                <MessageCircle className="size-4" aria-hidden />
                {consulting ? "…" : "主催者に相談"}
              </button>
              <a href={calendarUrl} target="_blank" rel="noopener noreferrer" aria-label="予定に追加" title="予定に追加" className={roundBtn}>
                <CalendarPlus className="size-[18px]" aria-hidden />
              </a>
              <button
                type="button"
                onClick={() => setSaved(toggleBookmark(eventId))}
                aria-pressed={saved}
                aria-label={saved ? "保存を解除" : "保存"}
                className={cn(roundBtn, saved && "border-[#bcd9c5] text-[#2f8f57]")}
              >
                {saved ? <BookmarkCheck className="size-[18px]" aria-hidden /> : <Bookmark className="size-[18px]" aria-hidden />}
              </button>
              <button type="button" onClick={() => void share()} aria-label="このページを共有" className={roundBtn}>
                {copied ? <Check className="size-[18px] text-[#2f9a5a]" aria-hidden /> : <Share2 className="size-[18px]" aria-hidden />}
              </button>
            </div>
            {copied ? <p className="mt-1.5 text-right text-[12px] font-bold text-[#2f9a5a]">ページのURLをコピーしました</p> : null}

            {linkedStoreSlot}

            {/* ── ひと目で分かる情報 ───────────── */}
            <dl className="mt-4 grid grid-cols-2 border-t border-[#efe8d6] tablet:mt-5 tablet:grid-cols-4 tablet:pt-1">
              {facts.map((f, i) => (
                <div
                  key={f.label}
                  className={cn(
                    "min-w-0 px-1 py-3 tablet:px-4 tablet:py-3.5",
                    i % 2 === 1 && "border-l border-[#efe8d6] pl-3.5",
                    i >= 2 && "border-t border-[#efe8d6] tablet:border-t-0",
                    i >= 1 && "tablet:border-l tablet:border-[#efe8d6] tablet:pl-4",
                    i === 0 && "tablet:pl-0",
                  )}
                >
                  <dt className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-[0.08em] text-[#9a8550]">
                    <span className="flex size-6 items-center justify-center rounded-full bg-[#fbf3dc] text-[#b0913f]">{f.icon}</span>
                    {f.label}
                  </dt>
                  <dd className="mt-1 line-clamp-3 text-[14px] font-bold leading-snug text-[#163828] tablet:mt-1.5 tablet:text-[15.5px]" title={f.value}>
                    {f.value}
                  </dd>
                  {f.sub ? <dd className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[#6b776f]">{f.sub}</dd> : null}
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── おすすめポイント ───────────── */}
      {points.length > 0 ? (
        <ul className="mx-auto mt-4 flex max-w-[1120px] flex-wrap justify-center gap-x-4 gap-y-2 px-4 tablet:mt-5 tablet:gap-x-5 tablet:px-5 min-[900px]:px-8">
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

      {/* ── 見出しの帯（ついてくる） ───────────── */}
      <div className="sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-30 mt-5 border-y border-[#ece7d8] bg-[#faf8f2]/95 backdrop-blur-md min-[900px]:top-[var(--mg-pc-top-nav-h)]">
        <div ref={navRef} className="mx-auto flex max-w-[1120px] gap-1 overflow-x-auto px-3 [scrollbar-width:none] tablet:px-5 min-[900px]:px-8 [&::-webkit-scrollbar]:hidden">
          {sections.map((s) => (
            <a
              key={s.id}
              data-sec={s.id}
              href={`#ev-${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(`ev-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                setActive(s.id);
              }}
              className={cn("relative shrink-0 whitespace-nowrap px-3 py-3 text-[13px] font-bold transition-colors", active === s.id ? "text-[#173f2c]" : "text-[#8a968c]")}
            >
              {s.label}
              <span className={cn("absolute inset-x-3 bottom-0 h-[2.5px] rounded-full transition-opacity", active === s.id ? "bg-[#c9a54e] opacity-100" : "opacity-0")} />
            </a>
          ))}
        </div>
      </div>

      {/* ── 中身 ───────────── */}
      <div className="mx-auto mt-6 max-w-[880px] px-4 tablet:mt-8 tablet:px-6 min-[900px]:mt-10">
        <div className="min-w-0 space-y-8 tablet:space-y-16">
          {/* 概要 */}
          <section id="ev-about" aria-labelledby="ev-about-h" className="scroll-mt-[120px]">
            <SectionHead en="ABOUT" title="イベントについて" id="ev-about-h" />
            <div className={cn("grid gap-4", photos[1] && "tablet:grid-cols-[minmax(0,1fr)_260px] tablet:gap-7")}>
              <div>
                <p className={cn("whitespace-pre-line text-[15px] leading-[1.95] text-[#2b3a31]", description.length > 160 && !aboutOpen && "line-clamp-5 tablet:line-clamp-none")}>
                  {description || "イベントの説明はまだありません。"}
                </p>
                {description.length > 160 ? (
                  <button type="button" onClick={() => setAboutOpen((o) => !o)} className="mt-1.5 text-[13px] font-bold text-[#1f5e3a] tablet:hidden">
                    {aboutOpen ? "閉じる" : "続きを読む"}
                  </button>
                ) : null}
              </div>
              {photos[1] ? (
                <button type="button" onClick={() => setLightbox(1)} className="relative hidden aspect-[4/3] self-start overflow-hidden rounded-[18px] tablet:block">
                  <Image src={photos[1]} alt="" fill sizes="260px" className="object-cover" unoptimized />
                </button>
              ) : null}
            </div>
          </section>

          {gamesSlot ? (
            <section id="ev-games" className="scroll-mt-[120px]">
              {gamesSlot}
            </section>
          ) : null}

          {hasRecruitment ? (
            <section id="ev-volunteer" aria-labelledby="ev-volunteer-h" className="scroll-mt-[120px]">
              <SectionHead en="VOLUNTEER" title="お手伝いを募集しています" id="ev-volunteer-h" />
              <div className="flex items-center gap-3 rounded-[18px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#173f2c] text-[#e9d495]">
                  <HandHeart className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-bold text-[#163828]">{recruitment?.title ?? "ボランティア募集"}</span>
                  <span className="mt-0.5 block text-[12.5px] text-[#6b776f]">このイベントを、いっしょに支えてくれる人を探しています</span>
                </span>
                <Link
                  href={recruitment?.id ? `/recruitments/${recruitment.id}` : `/recruitments?event=${eventId}`}
                  className="shrink-0 rounded-full bg-[#173f2c] px-3.5 py-2 text-[12.5px] font-bold text-[#f6ebc8]"
                >
                  見てみる
                </Link>
              </div>
            </section>
          ) : null}

          {/* 参加方法 */}
          <section id="ev-join" aria-labelledby="ev-join-h" className="scroll-mt-[120px]">
            <SectionHead en="HOW TO JOIN" title="参加方法" id="ev-join-h" />
            <div className="overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white">
              <dl className="divide-y divide-[#efe9d8]">
                <InfoRow icon={<Ticket className="size-4" aria-hidden />} label="受付">
                  {participationReception}
                </InfoRow>
                <InfoRow icon={<Wallet className="size-4" aria-hidden />} label="参加費">
                  {priceMain}
                  {event.priceNote ? <span className="ml-1.5 text-[12.5px] text-[#6b776f]">（{event.priceNote}）</span> : null}
                </InfoRow>
                {event.capacity ? (
                  <InfoRow icon={<Users className="size-4" aria-hidden />} label="定員">
                    {event.capacity}名
                  </InfoRow>
                ) : null}
                {event.registrationDeadline ? (
                  <InfoRow icon={<Clock className="size-4" aria-hidden />} label="しめきり">
                    {event.registrationDeadline}
                  </InfoRow>
                ) : null}
                {event.childFriendly ? (
                  <InfoRow icon={<Baby className="size-4" aria-hidden />} label="お子さま">
                    子ども連れでも参加できます
                  </InfoRow>
                ) : null}
                {event.rainPolicy ? (
                  <InfoRow icon={<CloudRain className="size-4" aria-hidden />} label="雨天時">
                    {event.rainPolicy}
                  </InfoRow>
                ) : null}
                {event.registrationNote ? (
                  <InfoRow icon={<ClipboardList className="size-4" aria-hidden />} label="申込について">
                    <span className="whitespace-pre-wrap">{event.registrationNote}</span>
                  </InfoRow>
                ) : null}
              </dl>
            </div>
            {bringItems.length > 0 ? (
              <div className="mt-3 rounded-[18px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-4">
                <p className="text-[13.5px] font-bold text-[#163828]">持ち物</p>
                <ul className="mt-2.5 flex flex-wrap gap-1.5">
                  {bringItems.map((t) => (
                    <li key={t} className="rounded-full border border-[#ecdcae] bg-white px-2.5 py-1 text-[12.5px] font-semibold text-[#7a5f1c]">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* 会場 */}
          <section id="ev-access" aria-labelledby="ev-access-h" className="scroll-mt-[120px]">
            <SectionHead en="ACCESS" title="会場" id="ev-access-h" />
            <div className="overflow-hidden rounded-[22px] border border-[#e6e1d2] bg-white shadow-[0_6px_22px_rgba(22,56,40,0.05)] tablet:grid tablet:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              {mapQuery ? (
                <div className="relative min-h-[170px] bg-[#eef2ec] tablet:min-h-full">
                  <iframe title="会場の地図" src={mapsEmbedUrl(mapQuery)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 h-full w-full border-0" />
                </div>
              ) : (
                <p className="flex min-h-[160px] items-center justify-center bg-[#f7f6f0] px-4 py-6 text-center text-[13px] text-[#8a968c]">
                  場所は、主催者からのお知らせをご確認ください。
                </p>
              )}
              <dl className="divide-y divide-[#eef1ec] px-5 py-2 text-[14px] tablet:px-6">
                <InfoRow icon={<CalendarDays className="size-4" aria-hidden />} label="日時">
                  {dateLine}
                </InfoRow>
                <InfoRow icon={<MapPin className="size-4" aria-hidden />} label="場所">
                  {placeLine || "—"}
                  {mapsUrl ? (
                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-[12.5px] font-bold text-[#1f5e3a]">
                      <Navigation className="size-3.5" aria-hidden />
                      ルート
                    </a>
                  ) : null}
                </InfoRow>
                {event.access ? (
                  <InfoRow icon={<ClipboardList className="size-4" aria-hidden />} label="アクセス">
                    <span className="whitespace-pre-wrap">{event.access}</span>
                  </InfoRow>
                ) : null}
              </dl>
            </div>
          </section>

          {/* Q&A */}
          <section id="ev-qna" aria-labelledby="ev-qna-h" className="scroll-mt-[120px]">
            <SectionHead en="Q&A" title="よくある質問" id="ev-qna-h" />
            <EventQnASection eventId={eventId} />
          </section>

          {/* 主催者 */}
          <section id="ev-organizer" aria-labelledby="ev-organizer-h" className="scroll-mt-[120px]">
            <SectionHead en="ORGANIZER" title="主催者" id="ev-organizer-h" />
            <div className="rounded-[20px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-4 tablet:p-5">
              <div className="flex items-center gap-3">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-full border border-[#ecdcae] bg-white">
                  {organizerAvatarUrl ? (
                    <Image src={organizerAvatarUrl} alt="" fill sizes="48px" className="object-cover" unoptimized />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[18px] font-bold text-[#b0913f]">{organizerName.slice(0, 1)}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-[#163828]">{organizerName}</span>
                  {organizerRegion ? <span className="mt-0.5 block truncate text-[12.5px] text-[#6b776f]">{organizerRegion}</span> : null}
                </span>
                {organizerId ? (
                  <Link href={`/organizers/${organizerId}`} className="shrink-0 text-[12.5px] font-bold text-[#1f5e3a]">
                    ページを見る ›
                  </Link>
                ) : null}
              </div>
              {organizerBio ? <p className="mt-3 line-clamp-4 text-[13.5px] leading-relaxed text-[#3c4a40]">{organizerBio}</p> : null}
            </div>
          </section>

          {supportSlot ? (
            <section id="ev-support" className="scroll-mt-[120px]">
              {supportSlot}
            </section>
          ) : null}
        </div>
      </div>

      {/* ── 最後のひと押し ───────────── */}
      {isAvailable ? (
        <section ref={ctaRef} className="mx-auto mt-8 max-w-[1120px] px-4 tablet:mt-14 tablet:px-5 min-[900px]:px-8">
          <div className="relative overflow-hidden rounded-[24px] bg-[#173f2c] px-5 py-6 text-center tablet:rounded-[28px] tablet:px-6 tablet:py-14">
            {cover ? <Image src={cover} alt="" fill sizes="1120px" className="object-cover opacity-30 blur-sm" unoptimized aria-hidden /> : null}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(217,188,110,0.25),transparent_60%),linear-gradient(180deg,rgba(14,42,29,0.55),rgba(14,42,29,0.85))]" aria-hidden />
            <div className="relative">
              <p className="text-[11px] font-bold tracking-[0.3em] text-[#e9d495]">JOIN US</p>
              <p className="mt-1.5 text-[20px] font-semibold leading-snug text-white [text-wrap:balance] [word-break:keep-all] tablet:text-[28px]" style={{ fontFamily: SERIF }}>
                {event.title}へ、行ってみよう
              </p>
              <p className="mt-2 text-[13px] text-white/80">{dateLine}</p>
              <div className="mx-auto mt-4 flex max-w-[420px] gap-2 tablet:mt-6 tablet:gap-2.5">
                <button
                  type="button"
                  onClick={() => actionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
                  className="flex h-12 flex-[1.4] items-center justify-center gap-1.5 rounded-[14px] bg-[#f6ebc8] text-[14px] font-bold text-[#173f2c] shadow-[0_6px_18px_rgba(0,0,0,0.2)] tablet:flex-1"
                >
                  <Ticket className="size-4" aria-hidden />
                  参加のボタンへ
                </button>
                <button
                  type="button"
                  onClick={() => openConsult("question")}
                  disabled={consulting}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-white/40 text-[14px] font-bold text-white backdrop-blur-sm hover:bg-white/10 disabled:opacity-60"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {consulting ? "開いています…" : "相談する"}
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── スマホ：スクロール中も押せる帯（下のメニューの上）。押すと上の申し込みのボタンへ ───────────── */}
      {isAvailable ? (
        <div
          aria-hidden={!showBar}
          className={cn(
            "fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-40 transition-all duration-300 tablet:hidden",
            showBar ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
          )}
        >
          <div className="flex items-center gap-2 rounded-[18px] border border-[#e6e1d2] bg-white/95 p-1.5 shadow-[0_8px_24px_rgba(22,56,40,0.16)] backdrop-blur-md">
            <span className="min-w-0 flex-1 truncate pl-2 text-[12px] font-bold text-[#2f4a3b]">{event.title}</span>
            <button
              type="button"
              tabIndex={showBar ? 0 : -1}
              onClick={() => actionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="flex h-10 items-center justify-center gap-1 rounded-[13px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8]"
            >
              参加のボタンへ
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {lightbox !== null && photos.length > 0 ? <Lightbox photos={photos} index={lightbox} onChange={setLightbox} onClose={() => setLightbox(null)} /> : null}
    </div>
  );
}

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-3">
      <dt className="flex w-[92px] shrink-0 items-start gap-1.5 pt-0.5 text-[12.5px] font-bold text-[#8a7a55]">
        <span className="text-[#b0913f]">{icon}</span>
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-[14px] leading-relaxed text-[#1f2f26]">{children}</dd>
    </div>
  );
}

function Lightbox({ photos, index, onChange, onClose }: { photos: string[]; index: number; onChange: (i: number) => void; onClose: () => void }) {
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
    <div role="dialog" aria-modal="true" aria-label="写真" className="fixed inset-0 z-[200] flex flex-col bg-black/92">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(12px+env(safe-area-inset-top,0px))] text-white">
        <span className="text-[13px] font-bold tabular-nums">
          {index + 1} / {photos.length}
        </span>
        <button type="button" onClick={onClose} aria-label="閉じる" className="flex size-10 items-center justify-center rounded-full bg-white/10 text-[18px]">
          ×
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Image src={photos[index]!} alt="" fill sizes="100vw" className="object-contain" unoptimized />
        {isPartnerImageUrl(photos[index]) ? (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">
            写真：じゃらん 遊び・体験予約
          </span>
        ) : null}
        {photos.length > 1 ? (
          <>
            <button type="button" onClick={() => onChange((index - 1 + photos.length) % photos.length)} aria-label="前の写真" className="absolute left-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => onChange((index + 1) % photos.length)} aria-label="次の写真" className="absolute right-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>
      <div className="h-[calc(16px+env(safe-area-inset-bottom,0px))]" />
    </div>
  );
}
