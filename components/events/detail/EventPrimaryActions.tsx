"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarPlus,
  CalendarDays,
  MapPin,
  MessageCircle,
  UserPlus,
} from "lucide-react";
import { toggleBookmark, isBookmarked } from "@/lib/bookmark-storage";
import { openMaps } from "@/lib/maps-url";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { getLoginUrl } from "@/lib/auth-utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { cn } from "@/lib/utils";
import { useEventOrganizerConsultOptional } from "@/app/events/[id]/event-organizer-consult-provider";
import { showToast } from "@/lib/toast";
import { goToCheckout } from "@/lib/native/open-checkout";

function buildCalendarUrl(
  title: string,
  date: string,
  startTime: string,
  endTime?: string,
  locationStr?: string
): string {
  const pad = (s: string | undefined) =>
    (s ?? "").replace(/-/g, "").replace(/:/g, "");
  const start = `${pad(date)}T${pad(startTime || "00:00")}00`;
  const end = endTime ? `${pad(date)}T${pad(endTime)}00` : start;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${start}/${end}`,
    ctz: "Asia/Tokyo",
  });
  if (locationStr) params.set("location", locationStr);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

type ParticipationMode = "required" | "optional" | "none";

export type EventPrimaryActionsProps = {
  eventId: string;
  participationMode: ParticipationMode;
  price?: number;
  isAvailable: boolean;
  title: string;
  date: string;
  startTime: string;
  endTime?: string;
  address: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  /** ヘッダー／下部バーに保存がある場合はサブ行から省略可 */
  hideSave?: boolean;
  /** PCサイドバー向けの縦積み / モバイル2ボタン / PCヒーローカード横並び */
  layout?: "default" | "sidebar" | "mobile" | "pcHero";
  /** 主催者相談リンク（Provider 外のフォールバック） */
  consultHref?: string;
  /** 主催者相談ボタンを表示（Provider 内ではモーダルを開く） */
  showOrganizerConsult?: boolean;
};

const subBtnClass =
  "flex min-h-[var(--mg-touch-min)] items-center justify-center gap-1.5 rounded-[var(--mg-radius)] border border-[var(--mg-line)] bg-zinc-50/80 px-1.5 py-2.5 text-[11px] font-semibold leading-tight text-[var(--mg-muted)] shadow-sm transition active:bg-zinc-100 sm:px-2 sm:text-xs";

const primaryBtnClass =
  "flex min-h-[52px] w-full items-center justify-center rounded-[var(--mg-radius)] bg-[var(--accent)] px-4 text-base font-bold text-white shadow-[var(--mg-shadow)] transition-opacity active:opacity-90 disabled:opacity-50";

const interestedSubBtnClass =
  "flex min-h-[var(--mg-touch-min)] w-full items-center justify-center rounded-[var(--mg-radius)] border border-[var(--mg-line)] bg-white px-3 text-sm font-medium text-[var(--mg-muted)] transition active:bg-zinc-50";

export function EventPrimaryActions({
  eventId,
  participationMode,
  price = 0,
  isAvailable,
  title,
  date,
  startTime,
  endTime,
  address,
  location,
  latitude,
  longitude,
  hideSave = false,
  layout = "default",
  consultHref,
  showOrganizerConsult = false,
}: EventPrimaryActionsProps) {
  const { user } = useSupabaseUser();
  const consultCtx = useEventOrganizerConsultOptional();
  const [saved, setSaved] = useState(false);
  const [applied, setApplied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [myReaction, setMyReaction] = useState<"planned" | "interested" | null>(
    null
  );
  const [reactionLoadingType, setReactionLoadingType] = useState<
    "planned" | "interested" | null
  >(null);
  const [reactionError, setReactionError] = useState<string | null>(null);

  const loadState = useCallback(() => {
    setSaved(isBookmarked(eventId));
    if (!user) return;
    fetchWithTimeout(`/api/events/${eventId}/reactions`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setMyReaction(d.myReaction ?? null))
      .catch(() => {});
    if (participationMode === "required") {
      fetchWithTimeout(`/api/events/${eventId}/join`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setApplied(d.applied ?? false))
        .catch(() => {});
    }
  }, [eventId, user, participationMode]);

  useEffect(() => {
    setSaved(isBookmarked(eventId));
  }, [eventId]);

  useEffect(() => {
    if (user) loadState();
  }, [user, loadState]);

  const handleSave = useCallback(() => {
    const nowSaved = toggleBookmark(eventId);
    setSaved(nowSaved);
  }, [eventId]);

  const handleJoin = useCallback(async () => {
    if (!user) {
      window.location.href = getLoginUrl(`/events/${eventId}`);
      return;
    }
    setJoining(true);
    try {
      if (price > 0) {
        const res = await fetchWithTimeout("/api/stripe/checkout/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId }),
        });
        const j = await res.json();
        if (res.ok && j.url) {
          void goToCheckout(j.url);
          return;
        }
        showToast(j.error ?? "申し込みに失敗しました");
      } else {
        const res = await fetchWithTimeout(`/api/events/${eventId}/join`, {
          method: "POST",
        });
        if (res.ok) setApplied(true);
        else {
          const j = await res.json();
          showToast(j.error ?? "申し込みに失敗しました");
        }
      }
    } catch {
      showToast("申し込みに失敗しました");
    } finally {
      setJoining(false);
    }
  }, [eventId, user, price]);

  const handleReaction = useCallback(
    async (type: "planned" | "interested") => {
      if (!user) {
        window.location.href = getLoginUrl(`/events/${eventId}`);
        return;
      }
      setReactionError(null);
      setReactionLoadingType(type);
      try {
        if (myReaction === type) {
          const res = await fetchWithTimeout(
            `/api/events/${eventId}/reactions`,
            { method: "DELETE" }
          );
          const d = await res.json();
          if (res.ok) setMyReaction(d.myReaction ?? null);
          else setReactionError(d.error ?? "解除できませんでした");
        } else {
          const res = await fetchWithTimeout(
            `/api/events/${eventId}/reactions`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ type }),
            }
          );
          const d = await res.json();
          if (res.ok) setMyReaction(d.myReaction ?? null);
          else setReactionError(d.error ?? "保存できませんでした");
        }
      } catch {
        setReactionError("通信エラーです。もう一度お試しください。");
      } finally {
        setReactionLoadingType(null);
      }
    },
    [eventId, user, myReaction]
  );

  const handleOpenMaps = useCallback(() => {
    openMaps({ address, venueName: location, latitude, longitude });
  }, [address, location, latitude, longitude]);

  const calendarUrl = buildCalendarUrl(
    title,
    date,
    startTime,
    endTime,
    location && address ? `${location} ${address}` : location || address
  );

  if (!isAvailable) return null;

  const authDisabled = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true";
  const isSidebar = layout === "sidebar";
  const isMobile = layout === "mobile";
  const isPcHero = layout === "pcHero";

  const mobilePrimaryBtn =
    "ed-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-[15px] disabled:opacity-50";
  const mobileSecondaryBtn =
    "ed-btn-outline flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-[15px] disabled:opacity-50";

  const pcHeroPrimaryBtn =
    "flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#348b38] px-4 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#2d7a32] disabled:opacity-50";
  const pcHeroSaveBtn =
    "flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#348b38] bg-white px-4 text-[15px] font-semibold text-[#348b38] transition hover:bg-[#f4faf6] disabled:opacity-50";

  if (isPcHero) {
    const primaryLabel =
      participationMode === "required"
        ? applied
          ? "申込済み"
          : joining
            ? "処理中..."
            : !user && !authDisabled
              ? "ログインして参加する"
              : "参加する"
        : reactionLoadingType === "planned"
          ? "保存中..."
          : !user && !authDisabled
            ? "ログインして参加予定にする"
            : myReaction === "planned"
              ? "参加予定です"
              : "参加予定にする";

    const handlePrimary = () => {
      if (participationMode === "required") void handleJoin();
      else void handleReaction("planned");
    };

    return (
      <section id="event-cta" className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handlePrimary}
          disabled={
            participationMode === "required"
              ? applied || joining
              : reactionLoadingType !== null
          }
          className={pcHeroPrimaryBtn}
        >
          <UserPlus className="h-5 w-5" aria-hidden />
          {primaryLabel}
        </button>
        <button
          type="button"
          onClick={handleSave}
          className={cn(pcHeroSaveBtn, saved && "bg-[#f4faf6]")}
        >
          <Bookmark
            className={cn("h-5 w-5", saved && "fill-[#348b38]")}
            aria-hidden
          />
          {saved ? "保存済み" : "保存する"}
        </button>
        {reactionError ? (
          <p className="col-span-2 text-xs text-red-600" role="alert">
            {reactionError}
          </p>
        ) : null}
      </section>
    );
  }

  if (isMobile) {
    return (
      <section id="event-cta" className="flex flex-col gap-2.5">
        {participationMode === "required" && (
          <>
            {applied ? (
              <div className="rounded-[10px] border border-[var(--ed-line)] bg-[var(--ed-accent-soft)] px-4 py-3 text-center text-sm font-semibold text-[var(--ed-forest)]">
                申込済みです
              </div>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className={mobilePrimaryBtn}
              >
                <CalendarPlus className="h-5 w-5" aria-hidden />
                {joining
                  ? "処理中..."
                  : !user && !authDisabled
                    ? "ログインして参加する"
                    : "参加する"}
              </button>
            )}
          </>
        )}

        {(participationMode === "optional" || participationMode === "none") && (
          <>
            <button
              key="mobile-planned"
              type="button"
              onClick={() => handleReaction("planned")}
              disabled={reactionLoadingType !== null}
              className={mobilePrimaryBtn}
            >
                <CalendarDays className="h-5 w-5" aria-hidden />
                {reactionLoadingType === "planned"
                  ? "保存中..."
                  : !user && !authDisabled
                    ? "ログインして参加予定にする"
                    : myReaction === "planned"
                      ? "参加予定です"
                      : "参加予定にする"}
            </button>
            <button
              key="mobile-interested"
              type="button"
              onClick={() => handleReaction("interested")}
              disabled={reactionLoadingType !== null}
              className={cn(
                mobileSecondaryBtn,
                myReaction === "interested" && "bg-[var(--ed-accent-soft,#eef5ef)]"
              )}
            >
              <Bookmark className="h-5 w-5" aria-hidden />
              {reactionLoadingType === "interested"
                ? "保存中..."
                : !user && !authDisabled
                  ? "ログインしてあとで見る"
                  : myReaction === "interested"
                    ? "あとで見る ✓"
                    : "あとで見る"}
            </button>
            {reactionError ? (
              <p key="mobile-reaction-error" className="text-xs text-red-600" role="alert">
                {reactionError}
              </p>
            ) : null}
          </>
        )}
      </section>
    );
  }

  const renderSubActions = () => (
    <div
      className={cn(
        "grid gap-2",
        hideSave ? "grid-cols-2" : "grid-cols-3"
      )}
    >
      <button
        type="button"
        onClick={handleOpenMaps}
        className={subBtnClass}
        aria-label="地図を開く"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 shrink-0 text-[var(--mg-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
        地図を開く
      </button>
      <a
        href={calendarUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(subBtnClass, "text-center")}
        title="Googleカレンダーに追加"
        aria-label="カレンダーに追加"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 shrink-0 text-[var(--mg-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <span className="text-center leading-tight">カレンダーに追加</span>
      </a>
      {!hideSave && (
        <button type="button" onClick={handleSave} className={subBtnClass}>
          {saved ? (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-4 w-4 text-[var(--accent)]"
              >
                <path
                  fillRule="evenodd"
                  d="M6.32 2.577a49.255 49.255 0 0111.36 0c1.497.174 2.57 1.46 2.57 2.93V21a.75.75 0 01-1.085.67L12 18.089l-7.165 3.583A.75.75 0 013.75 21V5.507c0-1.47 1.073-2.756 2.57-2.93z"
                  clipRule="evenodd"
                />
              </svg>
              保存済み
            </>
          ) : (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="h-4 w-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z"
                />
              </svg>
              保存
            </>
          )}
        </button>
      )}
    </div>
  );

  const sidebarPrimaryBtn =
    "flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50";
  const sidebarSecondaryBtn =
    "flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent)] bg-white px-4 text-sm font-semibold text-[var(--accent)] transition hover:bg-[var(--accent-soft)] disabled:opacity-50";

  if (isSidebar) {
    return (
      <section id="event-cta" className="space-y-3">
        {participationMode === "required" && (
          <>
            {applied ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-center text-sm font-semibold text-emerald-900">
                申込済みです
              </div>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className={sidebarPrimaryBtn}
              >
                <CalendarPlus className="h-5 w-5" aria-hidden />
                {joining
                  ? "処理中..."
                  : !user && !authDisabled
                    ? "ログインして参加する"
                    : "参加する"}
              </button>
            )}
          </>
        )}

        {(participationMode === "optional" || participationMode === "none") && (
          <>
            <button
              type="button"
              onClick={() => handleReaction("planned")}
              disabled={reactionLoadingType !== null}
              className={sidebarPrimaryBtn}
            >
              <CalendarPlus className="h-5 w-5" aria-hidden />
              {reactionLoadingType === "planned"
                ? "保存中..."
                : !user && !authDisabled
                  ? "ログインして参加予定にする"
                  : myReaction === "planned"
                    ? "参加予定です"
                    : "参加予定にする"}
            </button>
            {participationMode === "none" && (
              <button
                type="button"
                onClick={() => handleReaction("interested")}
                disabled={reactionLoadingType !== null}
                className={cn(
                  sidebarSecondaryBtn,
                  myReaction === "interested" &&
                    "border-[var(--accent)] bg-[var(--mg-accent-soft)]"
                )}
              >
                <Bookmark className="h-5 w-5" aria-hidden />
                {reactionLoadingType === "interested"
                  ? "保存中..."
                  : !user && !authDisabled
                    ? "ログインしてあとで見る"
                    : myReaction === "interested"
                      ? "あとで見る ✓"
                      : "あとで見る"}
              </button>
            )}
            {reactionError && (
              <p className="text-xs text-red-600" role="alert">
                {reactionError}
              </p>
            )}
          </>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleOpenMaps}
            className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--mg-line)] bg-white py-2.5 text-[10px] font-medium leading-tight text-[var(--mg-muted)] transition hover:bg-zinc-50"
          >
            <MapPin className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden />
            地図を開く
          </button>
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--mg-line)] bg-white py-2.5 text-[10px] font-medium leading-tight text-[var(--mg-muted)] transition hover:bg-zinc-50"
          >
            <CalendarDays className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden />
            カレンダーに追加
          </a>
          {showOrganizerConsult || consultHref || consultCtx ? (
            consultCtx ? (
              <button
                type="button"
                onClick={() => consultCtx.openConsult("question")}
                disabled={consultCtx.opening}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--mg-line)] bg-white py-2.5 text-[10px] font-medium leading-tight text-[var(--mg-muted)] transition hover:bg-zinc-50 disabled:opacity-50"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden />
                {consultCtx.opening ? "準備中..." : "主催者に相談"}
              </button>
            ) : (
              <Link
                href={consultHref!}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--mg-line)] bg-white py-2.5 text-[10px] font-medium leading-tight text-[var(--mg-muted)] transition hover:bg-zinc-50"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden />
                主催者に相談
              </Link>
            )
          ) : (
            <span className="rounded-lg border border-transparent py-2.5" aria-hidden />
          )}
        </div>

        {(participationMode === "optional" || participationMode === "none") && (
          <div className="rounded-lg bg-zinc-50 px-3 py-2.5 text-[11px] leading-relaxed text-[var(--mg-muted)]">
            <span className="font-semibold text-[var(--mg-ink)]">参加予定</span>
            ＝行く可能性が高いとき。
            {participationMode === "none" ? (
              <>
                <span className="font-semibold text-[var(--mg-ink)]"> あとで見る</span>
                ＝まだ未定だが関心あり。
              </>
            ) : null}
            マイページで一覧できます。
          </div>
        )}
      </section>
    );
  }

  return (
    <section id="event-cta" className="space-y-4">
      <div className="space-y-4 min-[1100px]:hidden">
        {participationMode === "required" && (
          <>
            {applied ? (
              <div className="flex min-h-[52px] items-center justify-center rounded-[var(--mg-radius)] border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-semibold text-emerald-900">
                申込済みです
              </div>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className={primaryBtnClass}
              >
                {joining
                  ? "処理中..."
                  : !user && !authDisabled
                    ? "ログインして参加する"
                    : "参加する"}
              </button>
            )}
          </>
        )}

        {participationMode === "optional" && (
          <>
            <p className="text-xs leading-relaxed text-[var(--mg-muted)]">
              「参加予定」はマイページで一覧できます。
            </p>
            <button
              type="button"
              onClick={() => handleReaction("planned")}
              disabled={reactionLoadingType !== null}
              className={primaryBtnClass}
            >
              {reactionLoadingType === "planned"
                ? "保存中..."
                : !user && !authDisabled
                  ? "ログインして参加予定にする"
                  : myReaction === "planned"
                    ? "参加予定です"
                    : "参加予定にする"}
            </button>
            {reactionError && (
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {reactionError}
              </p>
            )}
            <p className="text-center text-xs text-[var(--mg-muted)]">
              当日そのまま参加も可能です
            </p>
          </>
        )}

        {participationMode === "none" && (
          <>
            <p className="text-xs leading-relaxed text-[var(--mg-muted)]">
              主な操作は<span className="font-semibold text-[var(--mg-ink)]">参加予定にする</span>
              です。あとで見るは補助的に使えます。
            </p>
            <button
              type="button"
              onClick={() => handleReaction("planned")}
              disabled={reactionLoadingType !== null}
              className={primaryBtnClass}
            >
              {reactionLoadingType === "planned"
                ? "保存中..."
                : !user && !authDisabled
                  ? "ログインして参加予定にする"
                  : myReaction === "planned"
                    ? "参加予定です"
                    : "参加予定にする"}
            </button>
            {reactionError && (
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {reactionError}
              </p>
            )}
            <p className="text-center text-xs text-[var(--mg-muted)]">
              当日そのまま参加できます
            </p>
          </>
        )}

        {renderSubActions()}

        {participationMode === "none" && (
          <button
            type="button"
            onClick={() => handleReaction("interested")}
            disabled={reactionLoadingType !== null}
            className={cn(
              interestedSubBtnClass,
              myReaction === "interested" &&
                "border-[var(--accent)]/40 bg-[var(--mg-accent-soft)] text-[var(--accent)]"
            )}
          >
            {reactionLoadingType === "interested"
              ? "保存中..."
              : !user && !authDisabled
                ? "ログインしてあとで見る"
                : myReaction === "interested"
                  ? "あとで見る ✓"
                  : "あとで見る"}
          </button>
        )}
      </div>

      <div className="hidden">
        {participationMode === "required" && (
          <>
            {applied ? (
              <div className="flex min-h-[var(--mg-touch-min)] items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/20 dark:text-emerald-200">
                申込済みです
              </div>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className="flex min-h-[var(--mg-touch-min)] w-full items-center justify-center rounded-xl bg-[var(--accent)] py-3.5 text-[15px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {joining
                  ? "処理中..."
                  : !user && !authDisabled
                    ? "ログインして参加する"
                    : "参加する"}
              </button>
            )}
          </>
        )}

        {participationMode === "optional" && (
          <>
            <p className="text-xs text-[var(--mg-muted)]">
              行く予定がある場合は「参加予定」に追加すると、マイページで確認できます。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleReaction("planned")}
                disabled={reactionLoadingType !== null}
                className={`flex min-h-[var(--mg-touch-min)] flex-1 items-center justify-center rounded-xl py-3.5 text-[15px] font-bold transition ${
                  myReaction === "planned"
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "border border-[var(--border)] bg-white text-[var(--mg-ink)] hover:bg-zinc-50 dark:bg-zinc-900/50 dark:hover:bg-zinc-800"
                }`}
              >
                {reactionLoadingType === "planned"
                  ? "保存中..."
                  : !user && !authDisabled
                    ? "ログインして参加予定"
                    : myReaction === "planned"
                      ? "参加予定です"
                      : "参加予定にする"}
              </button>
            </div>
            {reactionError && (
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {reactionError}
              </p>
            )}
            <p className="text-center text-xs text-[var(--mg-muted)]">
              当日そのまま参加も可能です
            </p>
          </>
        )}

        {participationMode === "none" && (
          <>
            <p className="text-xs text-[var(--mg-muted)]">
              <strong className="text-[var(--mg-ink)]">参加予定</strong>＝行く可能性が高いとき。
              <strong className="text-[var(--mg-ink)]">あとで見る</strong>＝まだ未定だが関心あり。マイページで一覧できます。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleReaction("planned")}
                disabled={reactionLoadingType !== null}
                className={`flex min-h-[var(--mg-touch-min)] flex-1 items-center justify-center rounded-xl py-3.5 text-[15px] font-bold transition ${
                  myReaction === "planned"
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "border border-[var(--border)] bg-white text-[var(--mg-ink)] hover:bg-zinc-50 dark:bg-zinc-900/50 dark:hover:bg-zinc-800"
                }`}
              >
                {reactionLoadingType === "planned"
                  ? "保存中..."
                  : !user && !authDisabled
                    ? "ログイン"
                    : myReaction === "planned"
                      ? "参加予定です"
                      : "参加予定にする"}
              </button>
              <button
                type="button"
                onClick={() => handleReaction("interested")}
                disabled={reactionLoadingType !== null}
                className={`flex min-h-[var(--mg-touch-min)] flex-1 items-center justify-center rounded-xl py-3.5 text-[15px] font-semibold transition ${
                  myReaction === "interested"
                    ? "border-2 border-[var(--accent)] bg-[var(--mg-accent-soft)] text-[var(--accent)]"
                    : "border border-[var(--border)] bg-white text-[var(--mg-ink)] hover:bg-zinc-50 dark:bg-zinc-900/50 dark:hover:bg-zinc-800"
                }`}
              >
                {reactionLoadingType === "interested"
                  ? "保存中..."
                  : !user && !authDisabled
                    ? "ログイン"
                    : myReaction === "interested"
                      ? "あとで見る ✓"
                      : "あとで見る"}
              </button>
            </div>
            {reactionError && (
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {reactionError}
              </p>
            )}
            <p className="text-center text-xs text-[var(--mg-muted)]">
              当日そのまま参加できます
            </p>
          </>
        )}
      </div>

      <div className="hidden">{renderSubActions()}</div>
    </section>
  );
}
