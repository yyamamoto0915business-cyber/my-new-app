"use client";

import { useState, type ReactNode } from "react";
import {
  UserCheck,
  Users,
  Megaphone,
  ChevronRight,
  QrCode,
  ScanLine,
  MessageCircle,
  AlertTriangle,
  FileText,
  Wallet,
  Send,
  X,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";
import { PlanBadge } from "@/components/organizer/mobile/plan-badge";
import { cn } from "@/lib/utils";
import type { DayManageableEvent } from "@/lib/organizer/day-manageable-events";
import {
  attendanceToCheckinKpi,
  useDayOpsSummary,
} from "@/hooks/use-day-ops-summary";
import {
  noticeBadge,
  countRealStaff,
  EMPTY_CHECKIN,
  type DayNotice,
  type EventInfo,
  type EventDayPhase,
  type ModalType,
} from "./day-management-shared";
import { DayManagementEventSwitcher } from "./DayManagementEventSwitcher";
import { TicketSalesAttendanceCard } from "./TicketSalesAttendanceCard";
import { StaffStatusCard } from "./StaffStatusCard";
import { DayGamesCard } from "./DayGamesCard";
import { useStaffStatus } from "@/hooks/use-staff-status";

type Props = {
  event: EventInfo;
  eventId: string;
  dayPhase: EventDayPhase;
  allEvents: DayManageableEvent[];
  eventsLoading?: boolean;
  emptyMode?: boolean;
  notices: DayNotice[];
  onOpenModal: (type: ModalType) => void;
};

function PanelHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-1">
        <h2 className="mg-day-mgmt-m__panel-title">{title}</h2>
        {actionLabel ? (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[12px] font-semibold text-[#2D7A4F]"
          >
            {actionLabel}
            <ChevronRight size={14} aria-hidden />
          </button>
        ) : null}
      </div>
      {subtitle ? <p className="mt-0.5 text-[11.5px] leading-snug text-[#566358]">{subtitle}</p> : null}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  progress,
  footer,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  progress?: number;
  footer?: ReactNode;
}) {
  return (
    <div className="mg-day-mgmt-m__kpi">
      <div className="flex items-center gap-1">
        {icon}
        <span className="text-[12px] font-semibold leading-tight text-[#566358]">{label}</span>
      </div>
      <div className="mt-1.5 leading-none">
        {value}
        {sub}
      </div>
      {progress !== undefined ? (
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#EAF4ED]">
          <div className="h-full rounded-full bg-[#2D7A4F]" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {footer ? <div className="mt-1">{footer}</div> : null}
    </div>
  );
}

export function DayManagementMobileView({
  event,
  eventId,
  dayPhase,
  allEvents,
  eventsLoading = false,
  emptyMode = false,
  notices,
  onOpenModal,
}: Props) {
  const { data: dayOps, loading: dayOpsLoading, error: dayOpsError, refreshing: dayOpsRefreshing, reload: reloadDayOps } =
    useDayOpsSummary({ eventId, emptyMode });
  const {
    members: staffMembers,
    loading: staffLoading,
    error: staffError,
    reload: reloadStaff,
  } = useStaffStatus({ eventId, emptyMode });

  const checkin = emptyMode ? EMPTY_CHECKIN : attendanceToCheckinKpi(dayOps);
  // 前は仮のスタッフ（MOCK_STAFF）から数えていた。本物の応募・出勤から数える
  const realStaff = countRealStaff(staffMembers);
  const staffPresent = emptyMode ? 0 : realStaff.present;
  const staffTotal = emptyMode ? 0 : realStaff.total;
  // 申し込みなし（当日そのまま・お店の予約ボタンから）のイベントは、受付・QR・来場の数を使わない
  const noReception = !emptyMode && event.participationMode === "none";
  // スタッフがいないイベントでは、出勤の数とボランティアの欄を出さない（読みこみ中・失敗のときは出す）
  const hasStaff = staffLoading || Boolean(staffError) || staffMembers.length > 0;
  const [contactOpen, setContactOpen] = useState(false);
  const checkinPct = checkin.total > 0 ? Math.round((checkin.checkedIn / checkin.total) * 100) : 0;
  const staffPct = staffTotal > 0 ? Math.round((staffPresent / staffTotal) * 100) : 0;


  return (
    <div className="mg-day-mgmt-m -mx-4 flex flex-col gap-2.5 px-4 pb-20 tablet:mx-auto tablet:w-full tablet:max-w-[860px] tablet:px-0">
      <DayManagementEventSwitcher
        currentEventId={eventId}
        currentTitle={event.title}
        currentDate={emptyMode ? undefined : event.date}
        currentVenue={emptyMode ? undefined : event.venue}
        currentStatus={emptyMode ? undefined : event.status}
        currentDayPhase={emptyMode ? undefined : dayPhase}
        currentEventFormat={emptyMode ? undefined : event.eventFormat}
        currentOnlineService={emptyMode ? undefined : event.onlineService}
        currentOnlineJoinUrl={emptyMode ? undefined : event.onlineJoinUrl}
        events={allEvents}
        loading={eventsLoading}
        variant={emptyMode ? "empty" : "current"}
        compact
      />

      {/* 開催がない日は、使えない道具を並べずに「イベントを選ぶと何ができるか」だけを短く出す */}
      {emptyMode ? (
        <section className="relative overflow-hidden rounded-[24px] bg-[radial-gradient(120%_90%_at_100%_0%,#fff8e6_0%,#fbf0d6_50%,#f3e2b8_100%)] px-4 pb-4 pt-5 shadow-[0_10px_28px_-8px_rgba(176,145,63,0.4)] ring-1 ring-inset ring-[#d9bc6e]/60">
          <span className="pointer-events-none absolute -right-2 -top-6 select-none text-[120px] leading-none text-[#b0913f]/[0.12]" style={{ fontFamily: ORG_SERIF }} aria-hidden>
            今
          </span>
          <span className="pointer-events-none absolute inset-[5px] rounded-[20px] border border-white/70" aria-hidden />
          <div className="relative">
            <span className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.28em] text-[#a8873a]">
              <span className="h-px w-4 bg-[#b0913f]/70" aria-hidden />
              TODAY
            </span>
            <p className="mt-1 text-[19px] font-semibold tracking-[0.06em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
              今日の開催はありません
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6f7a72]">
              {!eventsLoading && allEvents.length === 0
                ? "イベントを公開すると、当日はここで受付できます。"
                : "上でイベントを選ぶと、その日の受付を始められます。"}
            </p>
            <ul className="mt-3.5 grid grid-cols-3 gap-2 text-center">
              {[
                { icon: <ScanLine size={17} aria-hidden />, label: "QRで受付" },
                { icon: <Megaphone size={17} aria-hidden />, label: "一斉に連絡" },
                { icon: <UserCheck size={17} aria-hidden />, label: "来場の数" },
              ].map((x) => (
                <li key={x.label} className="flex flex-col items-center gap-1.5 rounded-[16px] bg-white/80 px-1 pb-2.5 pt-3 text-[11px] font-bold text-[#173f2c] shadow-[0_4px_10px_-6px_rgba(176,145,63,0.35)]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fbf3df] text-[#b08a2e]">{x.icon}</span>
                  {x.label}
                </li>
              ))}
            </ul>
            {!eventsLoading && allEvents.length === 0 ? (
              <Link
                href="/organizer/events/new"
                className="mt-3.5 flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#173f2c] text-[14px] font-bold text-[#f6ebc8] shadow-[0_6px_16px_-6px_rgba(14,42,29,0.55)] active:scale-[0.98]"
              >
                イベントを作る
                <ChevronRight size={15} aria-hidden />
              </Link>
            ) : null}
            <Link
              href="/organizer/listings?kind=event"
              className="mt-2 flex min-h-[44px] items-center justify-center gap-1 rounded-full bg-white/80 text-[13px] font-bold text-[#173f2c] ring-1 ring-inset ring-[#e6d29c] active:bg-white"
            >
              掲載管理でイベントを見る
              <ChevronRight size={15} aria-hidden />
            </Link>
          </div>
        </section>
      ) : (
        <>
      {noReception ? (
        <section className="rounded-[14px] border border-[#e6dcc0] bg-[#fbf7ec] px-4 py-3">
          <p className="text-[13.5px] font-bold text-[#173f2c]">
            {event.hasLinkedStore ? "予約はお店の予約ボタンから受けています" : "申し込みなしで、当日そのまま参加できるイベントです"}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#566358]">
            受付のQRや来場の数は使いません。参加の受付を始めるときは、イベントの編集で「申し込み」を選んでください。
          </p>
          <Link
            href={`/events/${encodeURIComponent(eventId)}`}
            className="mt-2.5 flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[#cfe3d5] bg-white text-[13px] font-bold text-[#173f2c] active:bg-[#f5f8f5]"
          >
            <ExternalLink size={15} aria-hidden />
            イベントのページを見る
          </Link>
        </section>
      ) : (
        /* 受付の操作。当日いちばん使うので、いちばん上に大きく置く */
        <section aria-label="受付の操作" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenModal("qr_scan")}
            className="flex min-h-[64px] items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-3 text-[14px] font-bold text-[#f6ebc8] shadow-[0_3px_10px_rgba(22,56,40,0.12)] active:scale-[0.98]"
          >
            <ScanLine size={20} aria-hidden />
            QRを読み取る
          </button>
          <button
            type="button"
            onClick={() => onOpenModal("qr")}
            className="flex min-h-[64px] items-center justify-center gap-2 rounded-[14px] border border-[#cfe3d5] bg-white px-3 text-[14px] font-bold text-[#173f2c] shadow-[0_3px_10px_rgba(22,56,40,0.12)] active:scale-[0.98]"
          >
            <QrCode size={20} aria-hidden />
            受付QRを表示
          </button>
        </section>
      )}

      {/* よく使う道具を1列に。連絡は3つ（スタッフ・来場者・緊急）を「連絡する」1つにまとめ、押してから選ぶ */}
      <nav aria-label="連絡と記録" className={cn("grid gap-1.5", noReception ? "grid-cols-3" : "grid-cols-4")}>
        {[
          { key: "contact", label: "連絡する", icon: <Send size={15} className="text-[#2D7A4F]" />, bg: "bg-[#EAF4ED]", onClick: () => setContactOpen((v) => !v) },
          ...(noReception
            ? []
            : [{ key: "list", label: "受付リスト", icon: <UserCheck size={15} className="text-[#2D7A4F]" />, bg: "bg-[#EAF4ED]", onClick: () => onOpenModal("checkin_list") }]),
          { key: "memo", label: "メモ", icon: <FileText size={15} className="text-[#CF9010]" />, bg: "bg-[#FDF6E3]", onClick: () => onOpenModal("memo") },
        ].map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onClick}
            aria-expanded={a.key === "contact" ? contactOpen : undefined}
            className={cn(
              "flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[12px] border border-[#dde8df] bg-white px-1 py-2 text-center active:bg-[#f5f8f5]",
              a.key === "contact" && contactOpen && "border-[#2D7A4F] bg-[#f3f9f4]"
            )}
          >
            <span className={cn("flex h-8 w-8 items-center justify-center rounded-full", a.bg)}>{a.icon}</span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-tight text-[#1A2214]">{a.label}</span>
          </button>
        ))}
        {/* 当日はここからレジへ（このイベントの売上として開く） */}
        <Link
          href={`/organizer/pos?event=${encodeURIComponent(eventId)}`}
          className="relative flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[12px] border border-[#dde8df] bg-white px-1 py-2 text-center active:bg-[#f5f8f5]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF4ED]">
            <Wallet size={15} className="text-[#2D7A4F]" />
          </span>
          <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[11px] font-bold leading-tight text-[#1A2214]">
            レジ
            <PlanBadge feature="pos" />
          </span>
        </Link>
      </nav>

      {/* 「連絡する」を押したら、すぐ下に相手を選ぶ欄を開く（もう一度押すと閉じる） */}
      {contactOpen ? (
        <section aria-label="だれに連絡しますか" className="rounded-[14px] border border-[#dde8df] bg-white p-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-[13px] font-bold text-[#1A2214]">だれに連絡しますか</p>
            <button type="button" aria-label="閉じる" onClick={() => setContactOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-[#566358]">
              <X size={16} />
            </button>
          </div>
          <div className="mt-0.5 flex flex-col gap-1.5">
            {(
              [
                { key: "announce", label: "スタッフへ連絡", sub: "このイベントのスタッフ・ボランティアに", icon: <Megaphone size={16} className="text-[#2D7A4F]" />, bg: "bg-[#EAF4ED]" },
                ...(noReception
                  ? []
                  : [{ key: "message", label: "来場者へ連絡", sub: "申し込んだ参加者に", icon: <MessageCircle size={16} className="text-[#1976D2]" />, bg: "bg-[#E3F2FD]" }]),
                { key: "emergency", label: "緊急連絡", sub: "中止・避難など、急ぎで全員に", icon: <AlertTriangle size={16} className="text-[#E53935]" />, bg: "bg-[#FFCDD2]" },
              ] as { key: ModalType; label: string; sub: string; icon: ReactNode; bg: string }[]
            ).map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={() => {
                  setContactOpen(false);
                  onOpenModal(a.key);
                }}
                className={cn(
                  "flex min-h-[52px] items-center gap-3 rounded-[10px] border px-3 text-left active:bg-[#f5f8f5]",
                  a.key === "emergency" ? "border-[#FFCDD2]" : "border-[#eef1ec]"
                )}
              >
                <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", a.bg)}>{a.icon}</span>
                <span className="min-w-0">
                  <span className={cn("block text-[13.5px] font-bold", a.key === "emergency" ? "text-[#E53935]" : "text-[#1A2214]")}>{a.label}</span>
                  <span className="block text-[11px] text-[#566358]">{a.sub}</span>
                </span>
                <ChevronRight size={16} className="ml-auto text-[#8a958d]" aria-hidden />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 来場とスタッフの数。使っているものだけ出す */}
      {!noReception || hasStaff ? (
      <section className={cn("grid gap-2", !noReception && hasStaff ? "grid-cols-2" : "grid-cols-1")}>
        {!noReception ? (
        <KpiCard
          icon={
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EAF4ED]">
              <UserCheck size={13} className="text-[#2D7A4F]" />
            </span>
          }
          label="来場者チェックイン"
          value={<span className="text-[22px] font-bold text-[#1A2214]">{checkin.checkedIn}</span>}
          sub={<span className="ml-1 text-[12px] text-[#566358]">/ {checkin.total}人</span>}
          progress={checkinPct}
          footer={<p className="text-right text-[11px] text-[#566358]">{checkinPct}%</p>}
        />
        ) : null}
        {hasStaff ? (
        <KpiCard
          icon={
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E3F2FD]">
              <Users size={13} className="text-[#1976D2]" />
            </span>
          }
          label="スタッフ出勤"
          value={<span className="text-[22px] font-bold text-[#1A2214]">{staffPresent}</span>}
          sub={<span className="ml-1 text-[12px] text-[#566358]">/ {staffTotal}名</span>}
          progress={staffPct}
          footer={<p className="text-right text-[11px] text-[#566358]">{staffPct}%</p>}
        />
        ) : null}
      </section>
      ) : null}

      {/* このイベントのゲーム（あるときだけ）：数字と引き換え・QRポスター */}
      {!emptyMode && eventId ? <DayGamesCard eventId={eventId} variant="mobile" /> : null}

      {/* タブレットでは2列：左にチケット・来場状況、右にスタッフとお知らせ */}
      <div className="flex flex-col gap-2.5 tablet:grid tablet:grid-cols-2 tablet:items-start">
      {!noReception ? (
      <details className="group mg-day-mgmt-m__panel !p-0">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-3.5 text-[14px] font-bold text-[#1A2214] [&::-webkit-details-marker]:hidden">
          <span>チケット販売・来場のくわしい数字</span>
          <ChevronRight size={16} className="text-[#8a958d] transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <div className="border-t border-[#eef1ec] p-2">
      <TicketSalesAttendanceCard
        eventId={eventId}
        emptyMode={emptyMode}
        compact
        onOpenCheckinList={() => onOpenModal("checkin_list")}
        summary={dayOps}
        summaryLoading={dayOpsLoading}
        summaryError={dayOpsError}
        summaryRefreshing={dayOpsRefreshing}
        onRefreshSummary={reloadDayOps}
      />
        </div>
      </details>
      ) : null}

      {/* プログラム進行は仮データ（MOCK_SCHEDULE）しかなかったので外した */}
      <div className="flex min-w-0 flex-col gap-2.5">

      {hasStaff ? (
      <StaffStatusCard
        emptyMode={emptyMode}
        dayPhase={dayPhase}
        members={staffMembers}
        loading={staffLoading}
        error={staffError}
        onRetry={() => void reloadStaff()}
        variant="mobile"
      />
      ) : null}

      <section className="mg-day-mgmt-m__panel">
        <PanelHeader
          title="送った連絡"
          subtitle="この画面から送った連絡（スタッフ・来場者・緊急）"
        />
        {emptyMode || notices.length === 0 ? (
          <div className="mt-2 flex flex-col items-center rounded-lg bg-[#F5F8F5] py-3 text-center">
            <Megaphone size={18} className="text-[#DDE8DF]" aria-hidden />
            <p className="mt-1.5 text-[12px] text-[#566358]">まだ送った連絡はありません</p>
          </div>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {notices.map((notice, i) => (
              <li
                key={i}
                className={cn(
                  "flex items-start gap-2 rounded-lg p-2",
                  notice.type === "urg" ? "bg-[#FFEBEE]" : "bg-[#E3F2FD]"
                )}
              >
                {noticeBadge(notice.type)}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-snug text-[#1A2214]">{notice.text}</p>
                  <p className="mt-0.5 text-[11px] text-[#566358]">{notice.time}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      </div>
        </>
      )}

    </div>
  );
}
