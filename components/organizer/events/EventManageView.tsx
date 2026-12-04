"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  Gift,
  GlobeLock,
  HandHeart,
  ImageIcon,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  ScanLine,
  Send,
  Sparkles,
  Ticket,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { todayJst } from "@/components/organizer/mobile/event-date";
import { PlanBadge } from "@/components/organizer/mobile/plan-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BillingSummary, DashboardEvent, DashboardResponse } from "@/app/api/organizer/dashboard/route";
import type { DashboardStaffMember, DayOpsTicketSalesSummary } from "@/lib/organizer/day-ops-types";

/**
 * 主催者：1つのイベントの管理（掲載管理でイベントを押すと開く）。
 * 応募の管理と同じ並び：写真・題名・状態・ボタン → 4つの数字 → よく使う入口。
 * 公開・非公開・複製・アーカイブ・削除もここでする（前の下から出るシート EventActionsSheet の代わり）。
 */

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";
const PLAN_HREF = "/organizer/settings/plan";
const PAYOUTS_HREF = "/organizer/settings/payouts";
const LISTINGS_HREF = "/organizer/listings?kind=event";

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

function dayLabel(ymd: string): string {
  const [, m, d] = ymd.slice(0, 10).split("-").map(Number);
  const wd = WEEKDAY_JA[new Date(`${ymd.slice(0, 10)}T12:00:00+09:00`).getUTCDay()];
  return `${m}/${d}（${wd}）`;
}

function scheduleLabel(e: DashboardEvent): { date: string; time: string } {
  const last = e.endDate && e.endDate.slice(0, 10) !== e.date.slice(0, 10) ? `〜${dayLabel(e.endDate)}` : "";
  const s = e.startTime?.slice(0, 5) ?? "";
  const en = e.endTime?.slice(0, 5) ?? "";
  return { date: `${dayLabel(e.date)}${last}`, time: s ? `${s}〜${en}` : "" };
}

function yen(n: number): string {
  return `¥${n.toLocaleString("ja-JP")}`;
}

/** スマホの小さな枠でも切れないよう、1万円以上は「4.2万」の形にする */
function yenShort(n: number): { value: string; unit: string } {
  if (n < 10000) return { value: `${n.toLocaleString("ja-JP")}`, unit: "円" };
  const man = n / 10000;
  return { value: man >= 100 ? `${Math.round(man)}` : `${Math.round(man * 10) / 10}`, unit: "万円" };
}

const STAFF_ACTIVE = new Set(["approved", "confirmed", "scheduled", "checked_in", "on_duty", "on_break", "finished"]);
const STAFF_PENDING = new Set(["applied", "pending_review"]);

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type Confirm = null | "publish" | "unpublish" | "archive" | "delete" | "billing";

export function EventManageView({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<DashboardEvent | null | undefined>(undefined);
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [dayOps, setDayOps] = useState<DayOpsTicketSalesSummary | null>(null);
  const [staff, setStaff] = useState<DashboardStaffMember[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  const [confirm, setConfirm] = useState<Confirm>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<null | { ok: boolean; text: string }>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      getJson<DashboardResponse>("/api/organizer/dashboard"),
      getJson<DayOpsTicketSalesSummary>(`/api/organizer/events/${eventId}/day-ops`),
      getJson<{ members?: DashboardStaffMember[] }>(`/api/organizer/events/${eventId}/staff-status`),
    ]).then(([dash, ops, st]) => {
      if (!alive) return;
      setEvent(dash?.events?.find((e) => e.id === eventId) ?? null);
      setBilling(dash?.billingSummary ?? null);
      setDayOps(ops);
      setStaff(st?.members ?? null);
    });
    return () => {
      alive = false;
    };
  }, [eventId, reloadKey]);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), 2600);
  };

  if (event === undefined) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center text-[#7b877f]">
        <Loader2 className="h-5 w-5 animate-spin" aria-label="読み込み中" />
      </div>
    );
  }
  if (event === null) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <p className="text-[15px] font-bold text-[#163828]">イベントが見つかりませんでした</p>
        <Link href={LISTINGS_HREF} className="mt-4 inline-flex items-center gap-1 text-[13.5px] font-bold text-[#24523a] underline underline-offset-4">
          掲載管理へ戻る
        </Link>
      </div>
    );
  }

  const ev = event;
  const isArchived = ev.visibilityStatus === "archived";
  const isDraft = ev.visibilityStatus === "draft";
  const isPublished = ev.visibilityStatus === "published";
  const ended = ev.status === "ended";
  // 受付の入口は時期で1つだけ出す：開催前＝一覧の「受付の準備」、開催中＝上の大きなボタン、終わったあと＝一覧の「受付・来場の記録」。
  // 下書き・アーカイブは当日の運営の画面で選べないので出さない
  const today = todayJst();
  const firstDay = ev.date.slice(0, 10);
  const lastDay = (ev.endDate ?? ev.date).slice(0, 10);
  const phase: "none" | "pre" | "live" | "post" = !isPublished
    ? "none"
    : ended || today > lastDay
      ? "post"
      : today >= firstDay
        ? "live"
        : "pre";
  const receptionHref = `/organizer?event=${encodeURIComponent(ev.id)}`;
  const { date, time } = scheduleLabel(ev);
  const chargesEnabled = billing?.stripeAccountChargesEnabled ?? false;
  const hasSponsor = (ev.sponsorTicketPrices?.length ?? 0) > 0;
  const hasPaid = ev.price > 0 || hasSponsor;
  const recruitmentId = ev.recruitmentIds?.[0];
  const recruitmentHref = recruitmentId
    ? `/organizer/recruitments/${recruitmentId}`
    : `/organizer/recruitments/new?eventId=${ev.id}`;
  const editHref = `/organizer/events/${ev.id}`;

  const statusPill = isArchived
    ? { label: "アーカイブ", className: "bg-[#efeaf6] text-[#5a4a7a]" }
    : isDraft
      ? { label: "下書き", className: "bg-[#fbf3dc] text-[#8a6a1f]" }
      : ended
        ? { label: "終了", className: "bg-[#f1efea] text-[#6b6762]" }
        : { label: "公開中", className: "bg-[#e6f4ea] text-[#1f6a42]" };

  // ── 4つの数字 ──
  const att = dayOps?.attendance;
  const attTotal = att ? att.checkedIn + att.notCheckedIn : 0;
  const sales = dayOps?.sales ?? null;
  const staffActive = (staff ?? []).filter((m) => STAFF_ACTIVE.has(m.status)).length;
  const staffPending = (staff ?? []).filter((m) => STAFF_PENDING.has(m.status)).length;
  type Stat = {
    label: string;
    value: string;
    unit: string;
    /** PC の広い枠で出す形（なければ value・unit） */
    wide?: string;
    Icon: typeof Users;
    tone?: "alert";
    bar?: number;
    href?: string;
  };
  const gross = sales?.grossSalesYen ?? 0;
  const stats: Stat[] = [
    { label: "申し込み", value: `${ev.participantCount ?? 0}`, unit: "人", Icon: Users, href: `/organizer/events/${ev.id}/answers` },
    {
      label: "来場",
      value: att ? (attTotal > 0 ? `${att.checkedIn}/${attTotal}` : `${att.checkedIn}`) : "—",
      unit: att && attTotal === 0 ? "人" : "",
      Icon: UserCheck,
      bar: att && attTotal > 0 ? Math.min(1, att.checkedIn / attTotal) : undefined,
    },
    hasPaid
      ? {
          label: "売上",
          ...yenShort(gross),
          wide: yen(gross),
          Icon: Ticket,
          href: `/organizer/events/${ev.id}/ticket-sales`,
        }
      : { label: "参加費", value: "無料", unit: "", Icon: Ticket },
    {
      label: "スタッフ",
      value: recruitmentId ? `${staffActive}` : "—",
      unit: recruitmentId ? "人" : "",
      Icon: HandHeart,
      tone: staffPending > 0 ? "alert" : undefined,
      href: recruitmentHref,
    },
  ];

  // ── よく使う入口 ──
  type Entry = {
    href: string;
    label: string;
    sub?: string;
    Icon: typeof Users;
    color: string;
    bg: string;
    badge?: React.ReactNode;
    alert?: boolean;
    /** 開催中の受付の行：上のボタンへの案内として薄く出す */
    hint?: boolean;
  };
  const receptionEntry: Entry[] =
    phase === "pre"
      ? [{ href: receptionHref, label: "受付の準備", sub: "受付のQRの表示・印刷", Icon: ScanLine, color: "#2f6fae", bg: "#e6f1fa" }]
      : phase === "live"
        ? [{ href: receptionHref, label: "当日の受付は上のボタンから", Icon: ScanLine, color: "#2f6fae", bg: "#e6f1fa", hint: true }]
        : phase === "post"
          ? [{ href: receptionHref, label: "受付・来場の記録", sub: "来場した人を見返す", Icon: ScanLine, color: "#2f6fae", bg: "#e6f1fa" }]
          : [];
  const entries: Entry[] = [
    {
      href: `/organizer/events/${ev.id}/answers`,
      label: "申し込んだ人",
      sub: `${ev.participantCount ?? 0}人・回答の確認`,
      Icon: ClipboardList,
      color: "#24523a",
      bg: "#e6efe8",
    },
    ...receptionEntry,
    {
      href: recruitmentHref,
      label: recruitmentId ? "スタッフ募集の管理" : "スタッフを募集する",
      sub: recruitmentId
        ? staffPending > 0
          ? `承認待ち ${staffPending}人`
          : `${staffActive}人が参加予定`
        : "当日手伝ってくれる人を集める",
      Icon: HandHeart,
      color: "#8a3f58",
      bg: "#f3e6ea",
      alert: staffPending > 0,
    },
    ...(hasPaid
      ? [
          {
            href: `/organizer/events/${ev.id}/ticket-sales`,
            label: "チケットの売上",
            sub: sales ? `${sales.soldTickets}枚・${yen(sales.grossSalesYen)}` : "販売の状況",
            Icon: Ticket,
            color: "#8a6a1f",
            bg: "#f6ecd5",
          },
        ]
      : []),
    ...(hasPaid && !chargesEnabled
      ? [
          {
            href: PAYOUTS_HREF,
            label: "売上の受け取り設定",
            sub: "設定するとカードで払ってもらえます",
            Icon: Wallet,
            color: "#b04c22",
            bg: "#fbe7dc",
            alert: true,
          },
        ]
      : []),
    ...(hasSponsor && chargesEnabled
      ? [
          {
            href: `/organizer/events/${ev.id}/sponsors`,
            label: "協賛（スポンサー）",
            sub: "申し込みの確認",
            Icon: Gift,
            color: "#5a4a7a",
            bg: "#ece8f4",
          },
        ]
      : []),
    {
      href: `/organizer/events/${ev.id}/points`,
      label: "イベントポイント",
      sub: "開催中に使えるポイント",
      Icon: Sparkles,
      color: "#a3812f",
      bg: "#fbf3e1",
    },
    {
      href: `/organizer/pos?event=${encodeURIComponent(ev.id)}`,
      label: "このイベントのレジ",
      sub: "物販・飲食の会計",
      Icon: Wallet,
      color: "#2f6fae",
      bg: "#e6f1fa",
      badge: <PlanBadge feature="pos" />,
    },
  ];

  // ── 操作 ──
  const patchStatus = async (status: "draft" | "published" | "archived") => {
    const res = await fetch(`/api/events/${ev.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      if (res.status === 402) setConfirm("billing");
      throw new Error(json.error ?? "更新に失敗しました");
    }
  };

  const run = async (fn: () => Promise<void>, okText: string, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      showToast(true, okText);
      if (after) after();
      else reload();
      router.refresh();
    } catch (e) {
      showToast(false, e instanceof Error ? e.message : "うまくいきませんでした");
    } finally {
      setBusy(false);
    }
  };

  const doPublish = () => {
    setConfirm(null);
    setAgreed(false);
    void run(async () => {
      const res = await fetch(`/api/events/${ev.id}/publish`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 402) {
          setConfirm("billing");
          throw new Error("今月の公開枠を超えています");
        }
        throw new Error(json.error ?? "公開に失敗しました");
      }
    }, "公開しました");
  };

  const doUnpublish = () => {
    setConfirm(null);
    void run(() => patchStatus("draft"), "非公開にしました");
  };
  const doArchive = () => {
    setConfirm(null);
    void run(() => patchStatus("archived"), "アーカイブに移しました");
  };
  const doRestore = () => void run(() => patchStatus("draft"), "下書きに戻しました");
  const doDelete = () => {
    setConfirm(null);
    void run(
      async () => {
        const res = await fetch(`/api/organizer/events/${ev.id}`, { method: "DELETE" });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "削除に失敗しました");
      },
      "イベントを削除しました",
      () => router.push(LISTINGS_HREF)
    );
  };

  const secondaryBtn =
    "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white text-[13px] font-bold text-[#173f2c] active:bg-[#f4f8f3] min-[900px]:hover:bg-[#f4f8f3]";
  const primaryBtn =
    "flex h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.2)] disabled:opacity-60";

  return (
    <div className="@container/ev min-h-screen-dvh bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_40%,#f7f9f6_100%)] min-[900px]:min-h-0 min-[900px]:bg-none">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-3 px-3.5 pb-28 pt-2 min-[900px]:gap-4 min-[900px]:px-0 min-[900px]:pb-10 min-[900px]:pt-3">
        <Link
          href={LISTINGS_HREF}
          className="-ml-1 inline-flex w-fit items-center gap-0.5 rounded-full px-1.5 py-1 text-[12.5px] font-bold text-[#5f6d64] active:bg-[#eef1ec]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          掲載管理
        </Link>

        {/* ── イベントのカード（写真・題名・状態・ボタン） ───────────── */}
        <header className="overflow-hidden rounded-[22px] border border-[#e6e1d2] bg-white shadow-[0_6px_20px_rgba(22,56,40,0.07)]">
          <div className="px-4 pb-4 pt-3.5 @min-[640px]/ev:flex @min-[640px]/ev:gap-5 @min-[640px]/ev:p-5">
            {/* PC：写真は左に大きく */}
            <div className="hidden @min-[640px]/ev:block">
              {ev.imageUrl ? (
                <span className="relative block h-[150px] w-[220px] overflow-hidden rounded-[16px] bg-[#eef2ec]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ev.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                </span>
              ) : (
                <Link
                  href={editHref}
                  className="flex h-[150px] w-[220px] flex-col items-center justify-center gap-1.5 rounded-[16px] border-[1.5px] border-dashed border-[#d6ccb0] bg-[#fffcf3] text-[12.5px] font-bold text-[#8a6d1f]"
                >
                  <ImageIcon className="h-5 w-5" aria-hidden />
                  カバー写真を追加
                </Link>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-3">
                {/* スマホ：写真は題名の左に小さく（縦を短く） */}
                <span className="@min-[640px]/ev:hidden">
                  {ev.imageUrl ? (
                    <span className="relative block h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[14px] bg-[#eef2ec]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ev.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    </span>
                  ) : (
                    <Link
                      href={editHref}
                      className="flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] border-[1.5px] border-dashed border-[#d6ccb0] bg-[#fffcf3] text-[10.5px] font-bold leading-tight text-[#8a6d1f]"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden />
                      写真を
                      <br />
                      追加
                    </Link>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">イベントの管理</p>
                  <h1
                    className="mt-0.5 text-[18px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [word-break:keep-all] @min-[640px]/ev:text-[22px]"
                    style={{ fontFamily: SERIF }}
                  >
                    {ev.title}
                  </h1>
                </div>
                <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        aria-label="そのほかの操作"
                        className="-mr-1.5 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6b766f] active:bg-[#eef1ec] min-[900px]:hover:bg-[#eef1ec]"
                      >
                        <MoreHorizontal className="h-5 w-5" aria-hidden />
                      </button>
                    }
                  />
                  <DropdownMenuContent align="end" className="z-[70] w-56" sideOffset={6}>
                    {isArchived ? (
                      <>
                        <DropdownMenuItem onClick={doRestore} className="min-h-11 cursor-pointer gap-2 px-3 py-2.5">
                          <Archive className="h-4 w-4" />
                          下書きに戻す
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setConfirm("delete")}
                          variant="destructive"
                          className="min-h-11 cursor-pointer gap-2 px-3 py-2.5"
                        >
                          <Trash2 className="h-4 w-4" />
                          完全に削除
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        <DropdownMenuItem
                          onClick={() => router.push(`/organizer/events/new?copyFrom=${ev.id}`)}
                          className="min-h-11 cursor-pointer gap-2 px-3 py-2.5"
                        >
                          <Copy className="h-4 w-4" />
                          複製して新しく作る
                        </DropdownMenuItem>
                        {isPublished ? (
                          <DropdownMenuItem onClick={() => setConfirm("unpublish")} className="min-h-11 cursor-pointer gap-2 px-3 py-2.5">
                            <GlobeLock className="h-4 w-4" />
                            非公開にする
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem
                          onClick={() => setConfirm("archive")}
                          variant="destructive"
                          className="min-h-11 cursor-pointer gap-2 px-3 py-2.5"
                        >
                          <Archive className="h-4 w-4" />
                          アーカイブ
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-[#3f5248]">
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", statusPill.className)}>{statusPill.label}</span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                  {date}
                </span>
                {time ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                    {time}
                  </span>
                ) : null}
                {ev.location ? (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                    <span className="truncate">{ev.location}</span>
                  </span>
                ) : null}
              </p>

              {isArchived ? (
                <button type="button" onClick={doRestore} disabled={busy} className={cn(primaryBtn, "mt-3")}>
                  <Archive className="h-4 w-4" aria-hidden />
                  下書きに戻す
                </button>
              ) : phase === "live" ? (
                <Link href={receptionHref} className={cn(primaryBtn, "mt-3")}>
                  <ScanLine className="h-4 w-4" aria-hidden />
                  当日の受付を開く
                </Link>
              ) : isDraft ? (
                <button type="button" onClick={() => setConfirm("publish")} disabled={busy} className={cn(primaryBtn, "mt-3")}>
                  <Send className="h-4 w-4" aria-hidden />
                  {busy ? "公開しています…" : "このイベントを公開する"}
                </button>
              ) : null}
              <div className="mt-2 flex gap-2">
                {isPublished ? (
                  <Link href={`/events/${ev.id}`} className={secondaryBtn}>
                    <Eye className="h-4 w-4" aria-hidden />
                    公開ページ
                  </Link>
                ) : null}
                <Link href={editHref} className={secondaryBtn}>
                  <Pencil className="h-4 w-4" aria-hidden />
                  {isDraft ? "内容を編集" : "編集"}
                </Link>
              </div>
              {toast ? (
                <p
                  role="status"
                  className={cn(
                    "mt-2 flex items-center justify-center gap-1 rounded-[10px] px-3 py-1.5 text-[12px] font-bold",
                    toast.ok ? "bg-[#e6f4ea] text-[#1f6a42]" : "bg-[#fbe7dc] text-[#b04c22]"
                  )}
                >
                  {toast.ok ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                  {toast.text}
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {/* ── 4つの数字（押すとそれぞれの画面へ） ───────────── */}
        <dl className="grid grid-cols-4 gap-1.5 @min-[640px]/ev:gap-3">
          {stats.map((s) => {
            const inner = (
              <>
                <dt
                  className={cn(
                    "flex items-center gap-1 text-[10px] font-bold @min-[640px]/ev:text-[12px]",
                    s.tone === "alert" ? "text-[#b04c22]" : "text-[#9a8550]"
                  )}
                >
                  <s.Icon className="h-3 w-3 shrink-0 @min-[640px]/ev:h-3.5 @min-[640px]/ev:w-3.5" aria-hidden />
                  <span className="truncate">{s.label}</span>
                  {s.href ? <ChevronRight className="ml-auto hidden h-3.5 w-3.5 shrink-0 opacity-60 @min-[640px]/ev:block" aria-hidden /> : null}
                </dt>
                <dd className="mt-0.5 flex items-baseline gap-0.5 text-[#163828]">
                  <span
                    className="truncate text-[17px] font-bold leading-none tabular-nums @min-[400px]/ev:text-[19px] @min-[640px]/ev:text-[26px]"
                    style={{ fontFamily: SERIF }}
                  >
                    {s.wide ? (
                      <>
                        <span className="@min-[640px]/ev:hidden">{s.value}</span>
                        <span className="hidden @min-[640px]/ev:inline">{s.wide}</span>
                      </>
                    ) : (
                      s.value
                    )}
                  </span>
                  {s.unit ? (
                    <span className={cn("shrink-0 text-[10px] font-semibold text-[#7b877f] @min-[640px]/ev:text-[12px]", s.wide && "@min-[640px]/ev:hidden")}>
                      {s.unit}
                    </span>
                  ) : null}
                </dd>
                {s.bar != null ? (
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#efece3]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e]" style={{ width: `${Math.round(s.bar * 100)}%` }} />
                  </div>
                ) : null}
              </>
            );
            const cls = cn(
              "block rounded-[14px] border bg-white px-2 py-2 @min-[640px]/ev:rounded-[16px] @min-[640px]/ev:px-4 @min-[640px]/ev:py-3",
              s.tone === "alert" ? "border-[#f0c2aa] bg-[#fff8f3]" : "border-[#e6e1d2]",
              // 押せない数字（見るだけ）は、白い枠にせず地の色に近づけて見分ける
              s.href ? "active:bg-[#fafcf9] min-[900px]:hover:border-[#cfdcd2]" : "border-[#ece7da] bg-[#f8f6ef]"
            );
            return s.href ? (
              <Link key={s.label} href={s.href} className={cls}>
                {inner}
              </Link>
            ) : (
              <div key={s.label} className={cls}>
                {inner}
              </div>
            );
          })}
        </dl>

        {/* ── よく使う入口 ───────────── */}
        <section>
          <h2 className="mb-1.5 px-1 text-[12px] font-bold tracking-[0.08em] text-[#7b877f]">このイベントでできること</h2>
          <ul className="grid grid-cols-1 gap-1.5 @min-[640px]/ev:grid-cols-2 @min-[640px]/ev:gap-2.5">
            {entries.map((en) => (
              <li key={en.label}>
                <Link
                  href={en.href}
                  className={cn(
                    "flex items-center gap-3 rounded-[16px] border px-3.5 active:bg-[#fafcf9] min-[900px]:hover:border-[#cfdcd2]",
                    en.hint
                      ? "min-h-[44px] border-dashed border-[#d9e2db] bg-transparent py-1.5 opacity-80 @min-[640px]/ev:min-h-[58px]"
                      : "min-h-[58px] bg-white py-2.5",
                    !en.hint && (en.alert ? "border-[#f0d6c4]" : "border-[#ebeee8]")
                  )}
                >
                  <span
                    className={cn("flex shrink-0 items-center justify-center rounded-[11px]", en.hint ? "h-7 w-7" : "h-9 w-9")}
                    style={{ background: en.bg, color: en.color }}
                    aria-hidden
                  >
                    <en.Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("flex items-center gap-1.5 font-bold", en.hint ? "text-[13px] text-[#5f6d64]" : "text-[14px] text-[#163828]")}>
                      <span className="truncate">{en.label}</span>
                      {en.badge}
                    </span>
                    {en.sub ? (
                      <span className={cn("mt-0.5 block truncate text-[12px]", en.alert ? "font-bold text-[#b04c22]" : "text-[#7b877f]")}>
                        {en.sub}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#b9c4bc]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {confirm ? (
        <ConfirmDialog onClose={() => { setConfirm(null); setAgreed(false); }}>
          {confirm === "publish" ? (
            <>
              <p className="text-[16px] font-bold text-[#163828]">イベントを公開しますか？</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6d64]">
                まちの情報に載り、申し込みを受け付けます。掲載内容の責任は主催者が負うものとします。
              </p>
              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 rounded-[12px] bg-[#f7f8f5] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#173f2c]"
                />
                <span className="text-[13px] leading-relaxed text-[#2f4237]">
                  掲載内容の責任を理解し、
                  <Link href="/terms" target="_blank" className="font-bold underline underline-offset-2">
                    利用規約
                  </Link>
                  に同意する
                </span>
              </label>
              <DialogButtons
                okLabel="公開する"
                onOk={doPublish}
                okDisabled={!agreed || busy}
                onCancel={() => { setConfirm(null); setAgreed(false); }}
              />
            </>
          ) : confirm === "unpublish" ? (
            <>
              <p className="text-[16px] font-bold text-[#163828]">非公開にしますか？</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6d64]">
                まちの情報から見えなくなります。内容は下書きとして残り、いつでも公開し直せます。
              </p>
              <DialogButtons okLabel="非公開にする" onOk={doUnpublish} okDisabled={busy} onCancel={() => setConfirm(null)} />
            </>
          ) : confirm === "archive" ? (
            <>
              <p className="text-[16px] font-bold text-[#163828]">アーカイブに移しますか？</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6d64]">
                掲載管理の一覧から外れ、「アーカイブ」に保管されます。いつでも下書きに戻せます。
              </p>
              <DialogButtons okLabel="アーカイブする" danger onOk={doArchive} okDisabled={busy} onCancel={() => setConfirm(null)} />
            </>
          ) : confirm === "delete" ? (
            <>
              <p className="text-[16px] font-bold text-[#163828]">イベントを完全に削除しますか？</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6d64]">
                この操作は取り消せません。募集や参加の情報もあわせて削除されます。
              </p>
              <DialogButtons okLabel="削除する" danger onOk={doDelete} okDisabled={busy} onCancel={() => setConfirm(null)} />
            </>
          ) : (
            <>
              <p className="text-[16px] font-bold text-[#163828]">今月の公開枠を超えています</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6d64]">STANDARD プランにすると、いくつでも公開できます。</p>
              <div className="mt-4 flex gap-2">
                <Link
                  href={PLAN_HREF}
                  className="flex h-11 flex-1 items-center justify-center rounded-[12px] bg-[#173f2c] text-[14px] font-bold text-[#f6ebc8]"
                >
                  プランを見る
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  className="h-11 flex-1 rounded-[12px] border border-[#dbe5dd] bg-white text-[14px] font-bold text-[#173f2c]"
                >
                  閉じる
                </button>
              </div>
            </>
          )}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

function ConfirmDialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center min-[600px]:items-center" role="dialog" aria-modal="true">
      <button type="button" aria-label="閉じる" onClick={onClose} className="absolute inset-0 bg-[#0e2a1d]/40 backdrop-blur-[2px]" />
      <div className="relative w-full max-w-[400px] rounded-t-[22px] bg-white px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-5 shadow-[0_-12px_32px_rgba(14,42,29,0.18)] min-[600px]:rounded-[22px] min-[600px]:pb-5">
        {children}
      </div>
    </div>
  );
}

function DialogButtons({
  okLabel,
  onOk,
  okDisabled,
  onCancel,
  danger = false,
}: {
  okLabel: string;
  onOk: () => void;
  okDisabled?: boolean;
  onCancel: () => void;
  danger?: boolean;
}) {
  return (
    <div className="mt-4 flex gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="h-11 flex-1 rounded-[12px] border border-[#dbe5dd] bg-white text-[14px] font-bold text-[#173f2c]"
      >
        やめる
      </button>
      <button
        type="button"
        onClick={onOk}
        disabled={okDisabled}
        className={cn(
          "h-11 flex-1 rounded-[12px] text-[14px] font-bold disabled:opacity-45",
          danger ? "bg-[#b3402a] text-white" : "bg-[#173f2c] text-[#f6ebc8]"
        )}
      >
        {okLabel}
      </button>
    </div>
  );
}
