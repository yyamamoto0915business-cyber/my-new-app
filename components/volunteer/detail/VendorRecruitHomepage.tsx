"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  HandHeart,
  Images,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Palette,
  Scissors,
  Share2,
  ShoppingBag,
  Store,
  Truck,
  UtensilsCrossed,
  Users,
  Wallet,
  X,
  CreditCard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buildGoogleMapsUrl } from "@/lib/maps-url";
import { getCategoryLabel, getDisplayBenefits, type VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import { useConsultOrganizer } from "./use-consult-organizer";

/**
 * 出店者募集（マルシェ・キッチンカーなど）とボランティア募集の公開ページ。
 * お店・キッチンカーのページ（StoreHomepage）と同じ「1枚のホームページ」の作りにそろえる。
 * 上から：大きなカバー → 写真に重ねた募集のカード（ひと目で分かる4つ）→ 見出しの帯（ついてくる）
 * → 募集について・募集する出店・用意するもの・申し込みの流れ・注意事項・会場 → 最後のひと押し。
 */

type Props = {
  /** 出店者募集（vendor あり）もボランティア募集（vendor なし）も、このページで出す */
  role: VolunteerRoleWithEvent;
  locationValue: string;
  applying: boolean;
  applyError: string | null;
  applySuccessMessage: string | null;
  applicationStatus: string | null;
  onApply: () => void;
};

type SectionId = "about" | "slots" | "prepare" | "flow" | "notes" | "access";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

function mapsEmbedUrl(q: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=ja&z=16&output=embed`;
}

function splitItems(text: string | null): string[] {
  if (!text) return [];
  return text
    .split(/\n|・|、|,|，/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 10);
}

function slotIcon(name: string) {
  if (/キッチン|フードトラック|車/.test(name)) return Truck;
  if (/飲食|フード|カフェ|ドリンク|食/.test(name)) return UtensilsCrossed;
  if (/ハンドメイド|手作り|クラフト/.test(name)) return Scissors;
  if (/ワークショップ|体験|教室/.test(name)) return Palette;
  if (/物販|雑貨|販売|古着/.test(name)) return ShoppingBag;
  return Store;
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

export function VendorRecruitHomepage({
  role,
  locationValue,
  applying,
  applyError,
  applySuccessMessage,
  applicationStatus,
  onApply,
}: Props) {
  const v = role.vendor ?? null;
  const isVendor = v !== null;
  const isEmergency = role.emergency?.isEmergency === true;
  /** 公開前の募集を主催者本人が見ている */
  const ownerPreview = role.ownerPreview ?? null;
  const closed = (v?.deadlinePassed ?? false) || Boolean(ownerPreview);
  const deadlineText: string | null = v ? v.deadlineText : (role.emergency?.activeTo ?? null);
  const slots = v?.slots ?? [];
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [active, setActive] = useState<SectionId>("about");
  const [aboutOpen, setAboutOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLElement>(null);
  const [showBar, setShowBar] = useState(false);
  const { consult, opening: consulting, error: consultError } = useConsultOrganizer({
    organizerId: role.organizerId,
    eventId: role.event?.id ?? null,
    returnTo: `/volunteer/${role.id}`,
  });

  const photos = useMemo(() => {
    const cover = role.thumbnailUrl?.trim() || "";
    const gallery = (role.galleryImages ?? []).filter(Boolean);
    return cover ? [cover, ...gallery.filter((u) => u !== cover)] : gallery;
  }, [role.thumbnailUrl, role.galleryImages]);
  const cover = photos[0] ?? null;

  // ボランティア募集の「提供サポート」「参加条件」は、出店者募集の「会場で用意」「出店者が用意」の位置に出す
  const volunteerBenefits = useMemo(() => (v ? [] : getDisplayBenefits(role).chips.map((c) => c.label)), [role, v]);
  const volunteerConditions = useMemo(
    () =>
      v
        ? []
        : [
            role.beginnerFriendly ? "初参加OK" : null,
            role.oneDayOk ? "短時間OK" : null,
            "動きやすい服装",
            "18歳以上推奨",
          ].filter((x): x is string => Boolean(x)),
    [role, v],
  );
  const provided = v ? splitItems(v.provided) : volunteerBenefits;
  const bring = v ? splitItems(v.bring) : volunteerConditions;
  const notes = v
    ? (v.notes ?? "").split(/\n/).map((x) => x.trim()).filter(Boolean)
    : isEmergency
      ? ["被災地の状況により、活動内容や時間が変更になる場合があります。安全確保を最優先に活動を行います。"]
      : [];
  const slotsTotal = slots.reduce((a, s) => a + (Number(s.count) || 0), 0);
  const providedTitle = isVendor ? "会場で用意" : "提供サポート";
  const bringTitle = isVendor ? "出店者が用意" : "参加条件";
  const hasPlace = locationValue && locationValue !== "場所は募集内容をご確認ください";
  const mapQuery =
    role.meetingLat != null && role.meetingLng != null
      ? `${role.meetingLat},${role.meetingLng}`
      : hasPlace && locationValue !== "ログインすると表示します"
        ? locationValue
        : null;
  const mapsUrl = mapQuery ? buildGoogleMapsUrl(mapQuery) : null;

  const hasApplied = Boolean(
    applicationStatus && applicationStatus !== "rejected" && applicationStatus !== "canceled",
  );
  const statusLabel =
    applicationStatus === "accepted" || applicationStatus === "confirmed"
      ? isVendor ? "出店が決まりました" : "承認されました"
      : applicationStatus === "pending"
        ? isVendor ? "申し込み済み（主催者が確認中）" : "応募済み（主催者が確認中）"
        : isVendor ? "申し込み済み" : "応募済み";
  const applyLabel = applying
    ? "送信中…"
    : ownerPreview
      ? "公開すると申し込めます"
      : closed
        ? "しめきりました"
        : isVendor ? "出店を申し込む" : "この募集に応募する";

  const sections = useMemo(() => {
    const list: { id: SectionId; label: string }[] = [{ id: "about", label: "募集について" }];
    if (slots.length > 0) list.push({ id: "slots", label: "募集する出店" });
    if (provided.length > 0 || bring.length > 0) list.push({ id: "prepare", label: isVendor ? "用意するもの" : "条件とサポート" });
    list.push({ id: "flow", label: isVendor ? "申し込みの流れ" : "応募の流れ" });
    if (notes.length > 0) list.push({ id: "notes", label: "注意事項" });
    list.push({ id: "access", label: "会場" });
    return list;
  }, [slots.length, provided.length, bring.length, notes.length, isVendor]);

  // 見出しの帯：いま見ている場所を光らせる
  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(`vr-${s.id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace("vr-", "") as SectionId);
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

  // 光っている見出しを帯の中で見える位置へ（帯の中だけを横に動かす）
  useEffect(() => {
    const nav = navRef.current;
    const btn = nav?.querySelector<HTMLElement>(`[data-sec="${active}"]`);
    if (nav && btn) {
      const left = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
      nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }, [active]);

  // スマホ：上の申し込みボタンが見えなくなったら、下に申し込みの帯を出す（最後の大きなボタンが見えたら隠す）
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

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: role.title, url });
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

  // ひと目で分かる情報
  const feeMain = v?.feeText ? v.feeText.replace(/（.*$/, "") : null;
  const feeSub = v?.feeText?.match(/（(.*)）$/)?.[1] ?? null;
  const dateLabel = isVendor ? "出店日時" : "日時";
  const facts: { label: string; value: string; sub?: string | null; icon: React.ReactNode }[] = isVendor
    ? [
        { label: dateLabel, value: role.dateTime, icon: <CalendarDays className="size-3.5" aria-hidden /> },
        { label: "場所", value: locationValue, icon: <MapPin className="size-3.5" aria-hidden /> },
        {
          label: "区画",
          value: slotsTotal > 0 ? `${slotsTotal}区画` : role.capacity ? `${role.capacity}店` : "—",
          icon: <LayoutGrid className="size-3.5" aria-hidden />,
        },
        { label: "出店料", value: feeMain ?? "お問い合わせ", sub: feeSub, icon: <Wallet className="size-3.5" aria-hidden /> },
      ]
    : [
        { label: dateLabel, value: role.dateTime, icon: <CalendarDays className="size-3.5" aria-hidden /> },
        { label: "場所", value: locationValue, icon: <MapPin className="size-3.5" aria-hidden /> },
        { label: "募集人数", value: role.capacity ? `${role.capacity}名` : "—", icon: <Users className="size-3.5" aria-hidden /> },
        { label: "参加費", value: "無料", icon: <Wallet className="size-3.5" aria-hidden /> },
      ];

  // おすすめポイント（入力から自動で4つまで）
  const points: string[] = (() => {
    const out: string[] = [];
    const all = `${role.description} ${v?.notes ?? ""}`;
    if (!v) {
      if (role.beginnerFriendly || /初めて|はじめて|初心者/.test(all)) out.push("はじめてでも歓迎");
      if (role.oneDayOk) out.push("短時間・1日だけOK");
      for (const label of volunteerBenefits) out.push(label);
      return out.slice(0, 4);
    }
    const visitors = all.match(/約?\s?[\d,]+\s?人/);
    if (visitors) out.push(`来場 ${visitors[0].replace(/\s/g, "")}`);
    if (/初めて|はじめて|初出店|初心者/.test(all)) out.push("はじめての出店も歓迎");
    if (v.feeText?.startsWith("無料")) out.push("出店料無料");
    if (v.feeOnline) out.push("出店料はカード払い");
    if (/電源/.test(v.provided ?? "")) out.push("電源あり");
    if (/机|テーブル/.test(v.provided ?? "")) out.push("机の貸し出しあり");
    if (/テント/.test(v.provided ?? "")) out.push("テントの貸し出しあり");
    if (/駐車/.test(v.provided ?? "")) out.push("出店者用の駐車場あり");
    return out.slice(0, 4);
  })();

  const actionBase =
    "flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border text-[13.5px] font-bold transition active:scale-[0.97]";

  const applyButton = (extra?: string) =>
    hasApplied ? (
      <div className={cn("flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#b8dfc5] bg-[#eaf4ed] px-3 text-[13px] font-bold text-[#1f6a42]", extra)}>
        <Check className="size-4" aria-hidden />
        <span className="truncate">{statusLabel}</span>
      </div>
    ) : (
      <button
        type="button"
        onClick={onApply}
        disabled={applying || closed}
        className={cn(
          actionBase,
          closed
            ? "border-[#e3dfd3] bg-[#f1efe8] text-[#8a8678]"
            : "border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8] shadow-[0_3px_10px_rgba(14,42,29,0.18)]",
          extra,
        )}
      >
        {isVendor ? <Store className="size-4" aria-hidden /> : <HandHeart className="size-4" aria-hidden />}
        {applyLabel}
      </button>
    );

  return (
    <div className="bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_40%,#f7f9f6_100%)] pb-12 min-[900px]:pb-16">
      {ownerPreview ? (
        <div className="sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-40 border-b border-[#ecdcae] bg-[#fbf3df]/95 px-4 py-2 text-center text-[12.5px] font-bold text-[#7a5f1c] backdrop-blur min-[900px]:top-[var(--mg-pc-top-nav-h)]">
          {ownerPreview === "draft" ? "下書きの見本です（あなただけに見えています）" : "終了した募集です（あなただけに見えています）"}
        </div>
      ) : null}
      {/* もどる */}
      <div className="mx-auto max-w-[1120px] px-3 pb-2 pt-2 tablet:px-5 min-[900px]:px-8">
        <Link href="/?kind=volunteer" className="inline-flex items-center gap-1 text-[13px] font-bold text-[#1f5e3a]">
          <ChevronLeft className="size-4" aria-hidden />
          まちの情報
        </Link>
      </div>

      {/* ── カバー ───────────── */}
      <section aria-label={role.title} className="mx-auto w-full max-w-[1120px] tablet:px-5 min-[900px]:px-8">
        <div className="relative h-[min(58vw,270px)] overflow-hidden bg-[#173f2c] tablet:h-[340px] tablet:rounded-[28px] min-[900px]:h-[380px]">
          {cover ? (
            <button type="button" onClick={() => setLightbox(0)} className="absolute inset-0" aria-label="写真を大きく見る">
              <Image src={cover} alt="" fill priority sizes="(max-width: 1120px) 100vw, 1120px" className="object-cover" unoptimized />
            </button>
          ) : (
            <MarketCover vendor={isVendor} />
          )}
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

        {/* ── 募集のカード（写真に少し重ねる） ───────────── */}
        <div className="relative z-[1] -mt-7 px-3 tablet:-mt-10 tablet:px-6 min-[900px]:px-10">
          <div className="rounded-[22px] border border-[#e6ebe5] bg-white px-4 py-4 shadow-[0_10px_30px_rgba(22,56,40,0.10)] tablet:px-6 tablet:py-5">
            <div className="flex flex-col gap-3 tablet:gap-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.24em] text-[#b0913f]">
                  <span className="h-px w-7 bg-gradient-to-r from-[#d9bc6e] to-transparent" aria-hidden />
                  {isVendor ? "出店者募集" : isEmergency ? "緊急ボランティア募集" : "ボランティア募集"}
                </p>
                <h1
                  className="mt-1 text-[23px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [text-wrap:balance] [word-break:keep-all] tablet:text-[30px] min-[900px]:text-[34px]"
                  style={{ fontFamily: SERIF }}
                >
                  {role.title}
                </h1>
                {role.organizerName ? (
                  <p className="mt-1.5 text-[13px] text-[#4f6157] tablet:text-[14.5px]">
                    主催：{role.organizerName}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {closed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f1ee] px-2.5 py-1 text-[12px] font-bold text-[#6b776f]">
                      <span className="size-1.5 rounded-full bg-[#a9b3ac]" aria-hidden />
                      {ownerPreview === "draft" ? "下書き" : "しめきりました"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full bg-[#e6f4ea] px-3 py-1 text-[12px] font-bold text-[#1f6a42]">
                      <span className="relative flex size-2" aria-hidden>
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[#2f9a5a] opacity-60 motion-safe:animate-ping" />
                        <span className="relative inline-flex size-2 rounded-full bg-[#2f9a5a]" />
                      </span>
                      募集中
                    </span>
                  )}
                  {isEmergency ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fde8e8] px-2.5 py-1 text-[12px] font-bold text-[#c62828]">
                      <AlertTriangle className="size-3.5" aria-hidden />
                      緊急
                    </span>
                  ) : !isVendor ? (
                    <span className="rounded-full bg-[#eef5f0] px-2.5 py-1 text-[12px] font-semibold text-[#1f6a42]">
                      {getCategoryLabel(role.roleType)}
                    </span>
                  ) : null}
                  {deadlineText ? (
                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2f4a3b]">
                      <Clock className="size-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                      しめきり {deadlineText.replace(/ まで$/, "")}
                    </span>
                  ) : null}
                </div>

                <div ref={actionsRef} className="flex shrink-0 gap-2 min-[900px]:w-[440px]">
                  {applyButton("flex-[2]")}
                  {role.organizerId ? (
                    <button
                      type="button"
                      onClick={() => void consult()}
                      disabled={consulting}
                      className={cn(actionBase, "border-[#dbe5dd] bg-white text-[#173f2c] disabled:opacity-60")}
                    >
                      <MessageCircle className="size-4" aria-hidden />
                      {consulting ? "…" : "相談"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void share()}
                    aria-label="このページを共有"
                    className="flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-[#dbe5dd] bg-white text-[#173f2c] transition active:scale-[0.95]"
                  >
                    {copied ? <Check className="size-[18px] text-[#2f9a5a]" aria-hidden /> : <Share2 className="size-[18px]" aria-hidden />}
                  </button>
                </div>
              </div>
            </div>
            {copied ? <p className="mt-1.5 text-right text-[12px] font-bold text-[#2f9a5a]">ページのURLをコピーしました</p> : null}
            {applySuccessMessage ? (
              <p className="mt-2 rounded-[12px] bg-[#eaf4ed] px-3 py-2 text-[12.5px] font-semibold text-[#1f6a42]">{applySuccessMessage}</p>
            ) : null}
            {applyError ? <p className="mt-2 rounded-[12px] bg-red-50 px-3 py-2 text-[12.5px] text-red-600">{applyError}</p> : null}
            {consultError ? <p className="mt-2 rounded-[12px] bg-red-50 px-3 py-2 text-[12.5px] text-red-600">{consultError}</p> : null}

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
              href={`#vr-${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(`vr-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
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

      {/* ── 中身 ───────────── */}
      <div className="mx-auto mt-6 max-w-[880px] px-4 tablet:mt-8 tablet:px-6 min-[900px]:mt-10">
        <div className="min-w-0 space-y-8 tablet:space-y-16">
          {/* 募集について */}
          <section id="vr-about" aria-labelledby="vr-about-h" className="scroll-mt-[120px]">
            <SectionHead en="ABOUT" title="募集について" id="vr-about-h" />
            <div className={cn("grid gap-4", photos[1] && "tablet:grid-cols-[minmax(0,1fr)_260px] tablet:gap-7")}>
              <div>
                <p
                  className={cn(
                    "whitespace-pre-line text-[15px] leading-[1.95] text-[#2b3a31]",
                    role.description.length > 160 && !aboutOpen && "line-clamp-5 tablet:line-clamp-none",
                  )}
                >
                  {role.description || "募集の説明はまだありません。"}
                </p>
                {role.description.length > 160 ? (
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

          {/* 募集する出店 */}
          {slots.length > 0 ? (
            <section id="vr-slots" aria-labelledby="vr-slots-h" className="scroll-mt-[120px]">
              <SectionHead en="BOOTHS" title="募集する出店" id="vr-slots-h" />
              <ul className="divide-y divide-[#efe9d8] overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white tablet:hidden">
                {slots.map((s) => {
                  const Icon = slotIcon(s.name);
                  return (
                    <li key={s.name} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fbf3dc] text-[#b0913f]">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[#163828]">{s.name}</span>
                      <span className="shrink-0 text-[#173f2c]" style={{ fontFamily: SERIF }}>
                        <span className="text-[20px] font-bold leading-none tabular-nums">{s.count}</span>
                        <span className="ml-0.5 text-[11.5px] font-semibold text-[#6b776f]">区画</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <ul className="hidden grid-cols-3 gap-3 tablet:grid">
                {slots.map((s) => {
                  const Icon = slotIcon(s.name);
                  return (
                    <li
                      key={s.name}
                      className="relative overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white px-4 py-4 shadow-[0_2px_10px_rgba(22,56,40,0.04)]"
                    >
                      <span className="flex size-10 items-center justify-center rounded-full bg-[#fbf3dc] text-[#b0913f]">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <p className="mt-2.5 text-[14.5px] font-bold leading-snug text-[#163828]">{s.name}</p>
                      <p className="mt-1 text-[#173f2c]" style={{ fontFamily: SERIF }}>
                        <span className="text-[26px] font-bold leading-none tabular-nums">{s.count}</span>
                        <span className="ml-1 text-[12.5px] font-semibold text-[#6b776f]">区画</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
              {v?.feeText ? (
                <div className="mt-3 hidden items-center gap-3 rounded-[16px] border border-[#ecdcae] tablet:flex bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] px-4 py-3">
                  <Wallet className="size-5 shrink-0 text-[#b0913f]" aria-hidden />
                  <p className="min-w-0 text-[13.5px] text-[#4f6157]">
                    <span className="mr-2 text-[11px] font-bold tracking-[0.12em] text-[#9a8550]">出店料</span>
                    <span className="font-bold text-[#163828]">{v?.feeText}</span>
                  </p>
                </div>
              ) : null}
              {v?.feeOnline ? (
                <p className="mt-2 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-[#4f6157]">
                  <CreditCard className="mt-0.5 size-4 shrink-0 text-[#b0913f]" aria-hidden />
                  <span>
                    出店料は、出店が決まってからアプリでカード払いできます。
                    {v?.refundText ? <span className="text-[#7b877f]">（{v.refundText}）</span> : null}
                  </span>
                </p>
              ) : null}
            </section>
          ) : null}

          {/* 用意するもの */}
          {provided.length > 0 || bring.length > 0 ? (
            <section id="vr-prepare" aria-labelledby="vr-prepare-h" className="scroll-mt-[120px]">
              <SectionHead en="PREPARE" title={isVendor ? "用意するもの" : "条件とサポート"} id="vr-prepare-h" />
              <div className="space-y-3 rounded-[18px] border border-[#e6e1d2] bg-white px-4 py-3.5 tablet:hidden">
                {provided.length > 0 ? <ChipGroup title={providedTitle} tone="gold" items={provided} /> : null}
                {bring.length > 0 ? <ChipGroup title={bringTitle} tone="green" items={bring} /> : null}
              </div>
              <div className="hidden gap-3 tablet:grid tablet:grid-cols-2">
                {provided.length > 0 ? (
                  <ChecklistCard title={isVendor ? "会場で用意するもの" : "提供サポート"} tone="gold" items={provided} />
                ) : null}
                {bring.length > 0 ? <ChecklistCard title={isVendor ? "出店者が用意するもの" : "参加条件"} tone="green" items={bring} /> : null}
              </div>
            </section>
          ) : null}

          {/* 申し込みの流れ */}
          <section id="vr-flow" aria-labelledby="vr-flow-h" className="scroll-mt-[120px]">
            <SectionHead en="FLOW" title={isVendor ? "申し込みの流れ" : "応募の流れ"} id="vr-flow-h" />
            <ol className="relative grid grid-cols-4 rounded-[18px] border border-[#e6e1d2] bg-white px-2 pb-3 pt-3.5 tablet:hidden">
              <span className="absolute left-[12.5%] right-[12.5%] top-[30px] h-px bg-[#d9cfae]" aria-hidden />
              {(isVendor ? ["申し込む", "主催者が確認", "出店が決まる", "当日"] : ["応募する", "主催者が確認", "参加が決まる", "当日"]).map((t, i) => (
                <li key={t} className="relative flex flex-col items-center text-center">
                  <span className="flex size-8 items-center justify-center rounded-full bg-[#173f2c] text-[13px] font-bold text-[#e9d495] ring-4 ring-white" style={{ fontFamily: SERIF }}>
                    {i + 1}
                  </span>
                  <span className="mt-1.5 text-[11.5px] font-bold leading-tight text-[#163828]">{t}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#6b776f] tablet:hidden">
              {deadlineText ? `しめきり（${deadlineText.replace(/ まで$/, "")}）のあとに主催者が決めて、` : "主催者が内容を見て決め、"}
              アプリの通知とメッセージでお知らせします。
            </p>
            <ol className="hidden gap-3 tablet:grid tablet:grid-cols-4">
              {(isVendor
                ? [
                    { t: "申し込む", d: "このページから。屋号や売るものを入力します" },
                    { t: "主催者が確認", d: deadlineText ? `しめきり（${deadlineText.replace(/ まで$/, "")}）のあとに決まります` : "内容を見て出店をお願いする人を決めます" },
                    { t: "出店が決まる", d: "アプリの通知とメッセージでお知らせします" },
                    { t: "当日", d: "会場で受付をして、出店をはじめます" },
                  ]
                : [
                    { t: "応募する", d: "このページのボタンから、かんたんに応募できます" },
                    { t: "主催者が確認", d: deadlineText ? `しめきり（${deadlineText.replace(/ まで$/, "")}）までに確認します` : "内容を見て、参加をお願いする人を決めます" },
                    { t: "参加が決まる", d: "アプリの通知とメッセージでお知らせします" },
                    { t: "当日", d: "集合場所に集まって、活動をはじめます" },
                  ]
              ).map((s, i) => (
                <li key={s.t} className="relative flex gap-3 rounded-[18px] border border-[#e6e1d2] bg-white px-4 py-3.5 tablet:flex-col tablet:gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#173f2c] text-[13px] font-bold text-[#e9d495]" style={{ fontFamily: SERIF }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14.5px] font-bold text-[#163828]">{s.t}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#6b776f]">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {/* 注意事項 */}
          {notes.length > 0 ? (
            <section id="vr-notes" aria-labelledby="vr-notes-h" className="scroll-mt-[120px]">
              <SectionHead en="NOTES" title="注意事項" id="vr-notes-h" />
              <ul className="divide-y divide-[#efe9d8] overflow-hidden rounded-[18px] border border-[#e6e1d2] bg-white">
                {notes.map((n) => (
                  <li key={n} className="flex items-start gap-3 px-4 py-3 text-[14px] leading-relaxed text-[#2b3a31]">
                    <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-[#b0913f]" aria-hidden />
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* 会場 */}
          <section id="vr-access" aria-labelledby="vr-access-h" className="scroll-mt-[120px]">
            <SectionHead en="ACCESS" title="会場" id="vr-access-h" />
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
                <InfoRow className="hidden tablet:flex" icon={<CalendarDays className="size-4" aria-hidden />} label={dateLabel}>{role.dateTime}</InfoRow>
                <InfoRow icon={<MapPin className="size-4" aria-hidden />} label="場所">
                  {locationValue}
                  {mapsUrl ? (
                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-[12.5px] font-bold text-[#1f5e3a]">
                      <Navigation className="size-3.5" aria-hidden />
                      ルート
                    </a>
                  ) : null}
                </InfoRow>
                {v?.feeText ? <InfoRow className="hidden tablet:flex" icon={<Wallet className="size-4" aria-hidden />} label="出店料">{v.feeText}</InfoRow> : null}
                {deadlineText ? <InfoRow className="hidden tablet:flex" icon={<Clock className="size-4" aria-hidden />} label="しめきり">{deadlineText}</InfoRow> : null}
                {role.event?.title ? (
                  <InfoRow icon={<Package className="size-4" aria-hidden />} label="イベント">
                    <Link href={`/events/${role.event.id}`} className="font-semibold text-[#1f5e3a] underline-offset-2 hover:underline">
                      {role.event.title}
                    </Link>
                  </InfoRow>
                ) : null}
              </dl>
            </div>
          </section>

          {/* 主催 */}
          {role.organizerName || role.organizerId ? (
            <section aria-label="主催" className="rounded-[20px] border border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df] p-4 tablet:p-5">
              <p className="text-[10.5px] font-bold tracking-[0.22em] text-[#b0913f]">ORGANIZER</p>
              <div className="mt-2 flex items-center gap-3">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-full border border-[#ecdcae] bg-white">
                  {role.organizerAvatarUrl ? (
                    <Image src={role.organizerAvatarUrl} alt="" fill sizes="48px" className="object-cover" unoptimized />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[18px] font-bold text-[#b0913f]">
                      {(role.organizerName ?? "主").slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-[#163828]">{role.organizerName ?? "主催者"}</span>
                  {role.organizerBio ? <span className="mt-0.5 block truncate text-[12.5px] text-[#6b776f]">{role.organizerBio}</span> : null}
                </span>
                {role.organizerId ? (
                  <Link href={`/organizers/${role.organizerId}`} className="shrink-0 text-[12.5px] font-bold text-[#1f5e3a]">
                    ページを見る ›
                  </Link>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {/* ── 最後のひと押し ───────────── */}
      <section ref={ctaRef} className="mx-auto mt-8 max-w-[1120px] px-4 tablet:mt-14 tablet:px-5 min-[900px]:px-8">
        <div className="relative overflow-hidden rounded-[24px] bg-[#173f2c] px-5 py-6 text-center tablet:rounded-[28px] tablet:px-6 tablet:py-14">
          {cover ? <Image src={cover} alt="" fill sizes="1120px" className="object-cover opacity-35" unoptimized /> : null}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(217,188,110,0.25),transparent_60%),linear-gradient(180deg,rgba(14,42,29,0.55),rgba(14,42,29,0.85))]" aria-hidden />
          <div className="relative">
            <p className="text-[11px] font-bold tracking-[0.3em] text-[#e9d495]">JOIN US</p>
            <p className="mt-1.5 text-[20px] font-semibold leading-snug text-white [text-wrap:balance] [word-break:keep-all] tablet:text-[28px]" style={{ fontFamily: SERIF }}>
              {closed && !ownerPreview ? "この募集はしめきりました" : "いっしょに、まちを盛りあげませんか"}
            </p>
            {deadlineText && !closed ? <p className="mt-2 text-[13px] text-white/80">しめきり：{deadlineText}</p> : null}
            <div className="mx-auto mt-4 flex max-w-[420px] gap-2 tablet:mt-6 tablet:gap-2.5">
              {hasApplied ? (
                <p className="flex h-12 items-center justify-center gap-1.5 rounded-[14px] bg-white/15 text-[14px] font-bold text-white tablet:flex-1">
                  <Check className="size-4" aria-hidden />
                  {statusLabel}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={onApply}
                  disabled={applying || closed}
                  className="flex h-12 flex-[1.4] items-center justify-center gap-1.5 rounded-[14px] bg-[#f6ebc8] text-[14px] font-bold text-[#173f2c] shadow-[0_6px_18px_rgba(0,0,0,0.2)] disabled:opacity-60 tablet:flex-1"
                >
                  {isVendor ? <Store className="size-4" aria-hidden /> : <HandHeart className="size-4" aria-hidden />}
                  {applyLabel}
                </button>
              )}
              {role.organizerId ? (
                <button
                  type="button"
                  onClick={() => void consult()}
                  disabled={consulting}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-white/40 text-[14px] font-bold text-white backdrop-blur-sm hover:bg-white/10 disabled:opacity-60"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {consulting ? "開いています…" : "相談する"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* ── スマホ：スクロール中も押せる申し込みの帯（下のメニューの上） ───────────── */}
      <div
        aria-hidden={!showBar}
        className={cn(
          "fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-40 transition-all duration-300 tablet:hidden",
          showBar ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
        )}
      >
        <div className="flex items-center gap-2 rounded-[18px] border border-[#e6e1d2] bg-white/95 p-1.5 shadow-[0_8px_24px_rgba(22,56,40,0.16)] backdrop-blur-md">
          <span className="min-w-0 flex-1 truncate pl-2 text-[12px] font-bold text-[#2f4a3b]">
            {deadlineText ? `しめきり ${deadlineText.replace(/ まで$/, "")}` : role.title}
          </span>
          {hasApplied ? (
            <span className="flex h-10 items-center gap-1 rounded-[13px] bg-[#eaf4ed] px-3 text-[12.5px] font-bold text-[#1f6a42]">
              <Check className="size-4" aria-hidden />
              {isVendor ? "申し込み済み" : "応募済み"}
            </span>
          ) : (
            <button
              type="button"
              onClick={onApply}
              disabled={applying || closed}
              tabIndex={showBar ? 0 : -1}
              className="flex h-10 items-center justify-center gap-1 rounded-[13px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8] disabled:opacity-60"
            >
              {applyLabel}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {lightbox !== null && photos.length > 0 ? (
        <Lightbox photos={photos} index={lightbox} onChange={setLightbox} onClose={() => setLightbox(null)} />
      ) : null}
    </div>
  );
}

/** 写真がないときのカバー：深い緑に、屋台の屋根（ガーランド）と金の文字 */
function MarketCover({ vendor }: { vendor: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_25%_15%,rgba(246,235,200,0.22)_0,transparent_45%),linear-gradient(135deg,#245a3e,#0e2a1d)]">
      <svg className="absolute inset-x-0 top-0 h-[42%] w-full" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden>
        <path d="M0 8 Q100 40 200 8 T400 8" fill="none" stroke="#d9bc6e" strokeOpacity=".55" strokeWidth="1.2" />
        {Array.from({ length: 13 }).map((_, i) => {
          const x = 15 + i * 30;
          const y = 8 + 26 * Math.sin((Math.PI * x) / 200) ** 2;
          const fill = ["#f6ebc8", "#d9bc6e", "#e8a98f", "#a9cdb6"][i % 4];
          return <path key={i} d={`M${x - 8} ${y} L${x + 8} ${y} L${x} ${y + 16} Z`} fill={fill} fillOpacity=".8" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-[22%] flex flex-col items-center text-center">
        {vendor ? <Store className="size-11 text-[#d9bc6e]/80" aria-hidden /> : <HandHeart className="size-11 text-[#d9bc6e]/80" aria-hidden />}
        <p className="mt-2 text-[11px] font-bold tracking-[0.42em] text-[#e9d495]/80">{vendor ? "MARCHÉ · VENDORS WANTED" : "VOLUNTEERS WANTED"}</p>
      </div>
    </div>
  );
}

function ChecklistCard({ title, items, tone }: { title: string; items: string[]; tone: "gold" | "green" }) {
  return (
    <div
      className={cn(
        "rounded-[20px] border p-4 tablet:p-5",
        tone === "gold" ? "border-[#ecdcae] bg-gradient-to-br from-[#fffdf6] to-[#fbf3df]" : "border-[#e3e8e2] bg-white",
      )}
    >
      <p className="text-[13.5px] font-bold text-[#163828]">{title}</p>
      <ul className="mt-2.5 space-y-2">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-2 text-[14px] leading-snug text-[#2b3a31]">
            <span
              className={cn(
                "mt-[1px] flex size-5 shrink-0 items-center justify-center rounded-full",
                tone === "gold" ? "bg-[#173f2c] text-[#e9d495]" : "border border-[#cfe0d4] bg-[#f3f8f4] text-[#2f7d4e]",
              )}
            >
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChipGroup({ title, items, tone }: { title: string; items: string[]; tone: "gold" | "green" }) {
  return (
    <div>
      <p className="text-[11.5px] font-bold tracking-[0.06em] text-[#9a8550]">{title}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((t) => (
          <li
            key={t}
            className={cn(
              "rounded-full px-2.5 py-1 text-[12.5px] font-semibold",
              tone === "gold" ? "border border-[#ecdcae] bg-[#fffbf0] text-[#7a5f1c]" : "bg-[#eef5f0] text-[#1f6a42]",
            )}
          >
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  children,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-3 py-3", className)}>
      <dt className="flex w-[84px] shrink-0 items-start gap-1.5 pt-0.5 text-[12.5px] font-bold text-[#8a7a55]">
        <span className="text-[#b0913f]">{icon}</span>
        {label}
      </dt>
      <dd className="min-w-0 flex-1 leading-relaxed text-[#1f2f26]">{children}</dd>
    </div>
  );
}

function Lightbox({
  photos,
  index,
  onChange,
  onClose,
}: {
  photos: string[];
  index: number;
  onChange: (i: number) => void;
  onClose: () => void;
}) {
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
        <button type="button" onClick={onClose} aria-label="閉じる" className="flex size-10 items-center justify-center rounded-full bg-white/10">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Image src={photos[index]!} alt="" fill sizes="100vw" className="object-contain" unoptimized />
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
