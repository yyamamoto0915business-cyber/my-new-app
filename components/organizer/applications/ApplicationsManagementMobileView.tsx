"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  ImageIcon,
  Inbox,
  LayoutGrid,
  MessageCircle,
  Pencil,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { eventDayReached, feeChipOf } from "./VendorFeeSummary";
import type { Application } from "./ApplicationCard";
import type { SortOption, StatusFilter } from "./ApplicationToolbar";
import type { ApplicationFormConfig } from "@/lib/recruitment-application-form";
import { getApplicationFormViewModel } from "./ApplicationFormAnswerSections";

/**
 * 主催者：1つの募集に届いた申し込みを見て、承認・見送り・連絡する画面（スマホ）。
 * PC（ApplicationsManagementPcView）と同じ並び：写真（なければ「カバー写真を追加」）→ 題名・状態・ボタン
 * → 4つの数字 → 1行の切りかえ → 一覧。押すと下から詳しい情報（ApplicationDetailSheet）。
 */

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

const BULK_TEMPLATES = [
  { value: "reminder", label: "前日リマインド" },
  { value: "venue_change", label: "集合場所変更" },
  { value: "thanks", label: "お礼" },
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "created_desc", label: "新しい順" },
  { value: "created_asc", label: "古い順" },
  { value: "name_asc", label: "名前順" },
];

const AVATAR_COLORS = [
  "bg-[#e6efe8] text-[#24523a]",
  "bg-[#f6ecd5] text-[#8a6a1f]",
  "bg-[#e9eef6] text-[#33507a]",
  "bg-[#f3e6ea] text-[#8a3f58]",
  "bg-[#ece8f4] text-[#5a4a7a]",
];

function initialsFromName(name: string): string {
  const t = name.trim();
  if (!t) return "?";
  if (/^[a-zA-Z]/.test(t)) return t.slice(0, 2).toUpperCase();
  return t.slice(0, 1);
}

function resolveDisplayName(app: Application): string {
  const profileName = app.user?.display_name?.trim();
  if (profileName) return profileName;
  const email = app.user?.email?.trim();
  if (email?.includes("@")) {
    const local = email.split("@")[0]?.trim();
    if (local) return local;
  }
  return "応募者";
}

function formatApplicationDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const date = d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });
  const time = d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${date} ${time}`;
}

function formatEventDate(iso: string | null | undefined): string {
  if (!iso) return "日にち未定";
  return new Date(iso).toLocaleDateString("ja-JP", {
    timeZone: "UTC",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
}

function formatTimeRange(startAt: string | null | undefined, endAt: string | null | undefined): string {
  const s = startAt && startAt.length > 10 ? startAt.slice(11, 16) : "";
  const e = endAt && endAt.length > 10 ? endAt.slice(11, 16) : "";
  if (s && e) return `${s}〜${e}`;
  return s ? `${s}〜` : "";
}

function statusMeta(status: string): { label: string; className: string } {
  if (status === "pending") return { label: "未確認", className: "bg-[#fbe7dc] text-[#b04c22]" };
  if (status === "on_hold") return { label: "保留", className: "bg-[#fbf3dc] text-[#8a6a1f]" };
  if (status === "checked_in") return { label: "到着済み", className: "bg-[#e6f4ea] text-[#1f6a42]" };
  if (status === "accepted" || status === "confirmed")
    return { label: "承認済み", className: "bg-[#e6f4ea] text-[#1f6a42]" };
  if (status === "rejected") return { label: "見送り", className: "bg-[#f1efea] text-[#7b766c]" };
  return { label: status, className: "bg-[#f1efea] text-[#6b6762]" };
}

type BulkMessageResult = {
  sent: number;
  total: number;
  failed: number;
  failedParticipantIds: string[];
};

type Props = {
  recruitmentId: string;
  recruitmentTitle: string;
  recruitmentDescription?: string;
  /** 'vendor' なら出店者募集 */
  recruitmentType?: string | null;
  /** draft / public / closed */
  recruitmentStatus?: string | null;
  /** 募集に設定した画像（代表＋追加） */
  coverImages?: string[];
  startAt?: string | null;
  endAt?: string | null;
  capacity?: number | null;
  roles?: { name: string; count: number }[];
  formConfig?: ApplicationFormConfig | null;
  filteredApplications: Application[];
  total: number;
  pendingCount: number;
  acceptedCount: number;
  rejectedCount: number;
  statusFilter: StatusFilter;
  onStatusFilterChange: (v: StatusFilter) => void;
  onStatusSelect: (status: StatusFilter) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  sortBy: SortOption;
  onSortChange: (v: SortOption) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  bulkTemplate: string;
  onBulkTemplateChange: (v: string) => void;
  bulkMessage: string;
  onBulkMessageChange: (v: string) => void;
  bulkSending: boolean;
  onBulkSend: () => void;
  bulkResult: BulkMessageResult | null;
  /** 出店者募集で出店料をアプリで受け取るとき：数字の下に出す帯（VendorFeeSummary） */
  feeSlot?: React.ReactNode;
  failedApplicationNames?: string[];
  onBulkRetryFailed?: () => void;
  onEdit: () => void;
  onAccept: (appId: string) => void;
  onReject: (appId: string) => void;
  onChat: (userId: string) => void;
  onDetail: (app: Application) => void;
};

function ApplicantRow({
  application,
  index,
  roleLabel,
  onAccept,
  onReject,
  onChat,
  onDetail,
  feeOnline = false,
  showArrival = false,
}: {
  application: Application;
  index: number;
  roleLabel: string;
  feeOnline?: boolean;
  /** 到着の表示（開催日から） */
  showArrival?: boolean;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onChat: (userId: string) => void;
  onDetail: (app: Application) => void;
}) {
  const name = resolveDisplayName(application);
  const meta = statusMeta(application.status);
  const isPending = application.status === "pending" || application.status === "on_hold";
  const isAccepted =
    application.status === "accepted" || application.status === "confirmed" || application.status === "checked_in";
  const arrived = Boolean(application.checked_in_at);
  const message = application.message?.trim();
  const formPending = application.form_completed_at == null;
  const feeChip = feeChipOf(application, feeOnline);

  return (
    <li className={cn("relative overflow-hidden rounded-[18px] border bg-white", isPending ? "border-[#f0d6c4]" : "border-[#ebeee8]")}>
      <button
        type="button"
        onClick={() => onDetail(application)}
        className={cn("flex w-full items-start gap-3 px-3.5 pb-2.5 pt-3 text-left active:bg-[#fafcf9]", !isPending && "pr-14")}
      >
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-bold", AVATAR_COLORS[index % AVATAR_COLORS.length])}>
          {initialsFromName(name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#163828]">{name}</span>
            {feeChip ? (
              <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold", feeChip.className)}>{feeChip.short}</span>
            ) : null}
            {/* 出店料の札があるとき（＝承認済み）は、承認済みの札は出さない（店名が切れないように） */}
            {feeChip ? null : (
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold", meta.className)}>{meta.label}</span>
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#7b877f]">
            <span className="font-semibold text-[#3f6250]">{roleLabel}</span>
            <span>{formatApplicationDate(application.created_at)}</span>
            {isAccepted && (showArrival || arrived) ? (
              <span className={arrived ? "font-bold text-[#1f6a42]" : "font-bold text-[#b07a1a]"}>{arrived ? "到着済み" : "未到着"}</span>
            ) : null}
            {formPending ? <span className="font-bold text-[#b07a1a]">フォーム未提出</span> : null}
          </span>
          {message ? <span className="mt-1 block line-clamp-1 text-[12.5px] text-[#5f6d64]">{message}</span> : null}
        </span>
        {isPending ? <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-[#b9c4bc]" aria-hidden /> : null}
      </button>
      {isPending ? (
        <div className="flex gap-1.5 border-t border-[#f2f0ea] px-3 py-2">
          <button
            type="button"
            onClick={() => onAccept(application.id)}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-[11px] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[13px] font-bold text-[#f6ebc8]"
          >
            <Check className="h-4 w-4" aria-hidden />
            承認
          </button>
          <button
            type="button"
            onClick={() => onReject(application.id)}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-[11px] border border-[#e6e2d6] bg-white px-3 text-[13px] font-bold text-[#7b4a3a]"
          >
            <X className="h-4 w-4" aria-hidden />
            見送る
          </button>
          <button
            type="button"
            onClick={() => onChat(application.user_id)}
            aria-label={`${name}さんにメッセージ`}
            className="inline-flex h-9 w-10 items-center justify-center rounded-[11px] border border-[#dbe5dd] bg-white text-[#173f2c]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : (
        /* 承認・見送りのあとは、右の小さな丸いボタンでメッセージ（行の高さを抑える） */
        <button
          type="button"
          onClick={() => onChat(application.user_id)}
          aria-label={`${name}さんにメッセージ`}
          className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#dbe5dd] bg-white text-[#173f2c] active:bg-[#f4f8f3]"
        >
          <MessageCircle className="h-[18px] w-[18px]" aria-hidden />
        </button>
      )}
    </li>
  );
}

export function ApplicationsManagementMobileView({
  recruitmentId,
  recruitmentTitle,
  recruitmentType,
  recruitmentStatus,
  coverImages = [],
  startAt,
  endAt,
  capacity,
  roles,
  formConfig,
  filteredApplications,
  total,
  pendingCount,
  acceptedCount,
  rejectedCount,
  statusFilter,
  onStatusSelect,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  onResetFilters,
  hasActiveFilters,
  bulkTemplate,
  onBulkTemplateChange,
  bulkMessage,
  onBulkMessageChange,
  bulkSending,
  onBulkSend,
  bulkResult,
  failedApplicationNames = [],
  onBulkRetryFailed,
  onEdit,
  feeSlot,
  onAccept,
  onReject,
  onChat,
  onDetail,
}: Props) {
  const [visibleCount, setVisibleCount] = useState(8);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const vendor = recruitmentType === "vendor";
  const status = recruitmentStatus ?? "public";
  const photo = coverImages.find(Boolean) ?? null;
  const publicPath = `/volunteer/${recruitmentId}`;
  const slotsTotal = (roles ?? []).reduce((a, r) => a + (Number(r.count) || 0), 0);
  const limit = capacity && capacity > 0 ? capacity : slotsTotal > 0 ? slotsTotal : null;
  const timeLabel = formatTimeRange(startAt, endAt);
  const visibleApps = filteredApplications.slice(0, visibleCount);
  const hasMore = filteredApplications.length > visibleCount;

  const statusPill =
    status === "draft"
      ? { label: "下書き", className: "bg-[#fbf3dc] text-[#8a6a1f]" }
      : status === "closed"
        ? { label: "終了", className: "bg-[#f1efea] text-[#6b6762]" }
        : { label: "公開中", className: "bg-[#e6f4ea] text-[#1f6a42]" };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* noop */
    }
  };

  const publish = async () => {
    if (publishing) return;
    if (!window.confirm("この募集を公開しますか？まちの情報に載り、申し込みを受け付けます。")) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/recruitments/${recruitmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "public" }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(json.error ?? "公開に失敗しました");
        return;
      }
      window.location.reload();
    } finally {
      setPublishing(false);
    }
  };

  const tabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "すべて", count: total },
    { key: "pending", label: "未確認", count: pendingCount },
    { key: "accepted", label: "承認済み", count: acceptedCount },
    { key: "rejected", label: "見送り", count: rejectedCount },
  ];

  const stats: { label: string; value: string; unit: string; Icon: typeof Users; tone?: "alert"; bar?: number }[] = [
    { label: "申し込み", value: `${total}`, unit: "件", Icon: Inbox },
    { label: "未確認", value: `${pendingCount}`, unit: "件", Icon: Clock, tone: pendingCount > 0 ? "alert" : undefined },
    { label: "承認済み", value: `${acceptedCount}`, unit: vendor ? "店" : "人", Icon: Check },
    limit
      ? { label: vendor ? "区画" : "定員", value: `${acceptedCount}/${limit}`, unit: "", Icon: vendor ? LayoutGrid : Users, bar: Math.min(1, acceptedCount / limit) }
      : { label: "見送り", value: `${rejectedCount}`, unit: "件", Icon: X },
  ];

  const secondaryBtn =
    "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white text-[13px] font-bold text-[#173f2c] active:bg-[#f4f8f3]";

  return (
    <div className="flex min-h-screen-dvh flex-col gap-3 bg-[linear-gradient(180deg,#fbf9f3_0%,#f7f6f0_40%,#f7f9f6_100%)] px-3.5 pb-28 pt-3">
      {/* ── 募集のカード（写真・題名・状態・ボタン） ───────────── */}
      <header className="overflow-hidden rounded-[22px] border border-[#e6e1d2] bg-white shadow-[0_6px_20px_rgba(22,56,40,0.07)]">
        <div className="px-4 pb-4 pt-3.5">
          <div className="flex items-start gap-3">
            {/* 写真は題名の左に小さく（縦の長さを減らす）。ないときは点線の「写真を追加」 */}
            {photo ? (
              <span className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[14px] bg-[#eef2ec]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </span>
            ) : (
              <button
                type="button"
                onClick={onEdit}
                className="flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] border-[1.5px] border-dashed border-[#d6ccb0] bg-[#fffcf3] text-[10.5px] font-bold leading-tight text-[#8a6d1f]"
              >
                <ImageIcon className="h-4 w-4" aria-hidden />
                写真を
                <br />
                追加
              </button>
            )}
            <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">
            {vendor ? "出店者募集" : "スタッフ募集"}・応募の管理
          </p>
          <h1 className="mt-0.5 text-[18px] font-semibold leading-snug text-[#163828] [overflow-wrap:anywhere] [word-break:keep-all]" style={{ fontFamily: SERIF }}>
            {recruitmentTitle}
          </h1>
            </div>
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-[#3f5248]">
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", statusPill.className)}>{statusPill.label}</span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
              {formatEventDate(startAt)}
            </span>
            {timeLabel ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                {timeLabel}
              </span>
            ) : null}
          </p>

          {status === "draft" ? (
            <button
              type="button"
              onClick={() => void publish()}
              disabled={publishing}
              className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.2)] disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden />
              {publishing ? "公開しています…" : "この募集を公開する"}
            </button>
          ) : null}
          <div className="mt-2 flex gap-2">
            <Link href={publicPath} className={secondaryBtn}>
              <Eye className="h-4 w-4" aria-hidden />
              {status === "public" ? "公開ページ" : "見た目を確かめる"}
            </Link>
            <button type="button" onClick={onEdit} className={secondaryBtn}>
              <Pencil className="h-4 w-4" aria-hidden />
              編集
            </button>
            {status === "public" ? (
              <button type="button" onClick={() => void copyLink()} className={cn(secondaryBtn, "flex-none px-3")} aria-label="募集のリンクをコピー">
                {copied ? <Check className="h-4 w-4 text-[#2f9a5a]" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              </button>
            ) : null}
          </div>
          {copied ? <p className="mt-1.5 text-right text-[11.5px] font-bold text-[#2f9a5a]">リンクをコピーしました</p> : null}
        </div>
      </header>

      {/* ── 4つの数字 ───────────── */}
      <dl className="grid grid-cols-4 gap-1.5">
        {stats.map((s) => (
          <div
            key={s.label}
            className={cn(
              "rounded-[14px] border bg-white px-2 py-2",
              s.tone === "alert" ? "border-[#f0c2aa] bg-[#fff8f3]" : "border-[#e6e1d2]",
            )}
          >
            <dt className={cn("flex items-center gap-1 text-[10px] font-bold", s.tone === "alert" ? "text-[#b04c22]" : "text-[#9a8550]")}>
              <s.Icon className="h-3 w-3 shrink-0" aria-hidden />
              <span className="truncate">{s.label}</span>
            </dt>
            <dd className="mt-0.5 flex items-baseline gap-0.5 text-[#163828]">
              <span className="text-[19px] font-bold leading-none tabular-nums" style={{ fontFamily: SERIF }}>
                {s.value}
              </span>
              {s.unit ? <span className="text-[10px] font-semibold text-[#7b877f]">{s.unit}</span> : null}
            </dd>
            {s.bar != null ? (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#efece3]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e]" style={{ width: `${Math.round(s.bar * 100)}%` }} />
              </div>
            ) : null}
          </div>
        ))}
      </dl>

      {/* 出店料の帯と一斉連絡は1つの枠にまとめる（帯が2本続かないように） */}
      <div className={feeSlot ? "overflow-hidden rounded-[16px] border border-[#ecdcae] bg-[#fffcf3]" : "contents"}>
          {feeSlot}

          {/* ── 一斉連絡（承認した人がいるときだけ） ───────────── */}
          {acceptedCount > 0 ? (
            <section className={feeSlot ? "border-t border-[#f0e6c8]" : "overflow-hidden rounded-[16px] border border-[#ecdcae] bg-[#fffcf3]"}>
              <button
                type="button"
                onClick={() => setBulkOpen((o) => !o)}
                aria-expanded={bulkOpen}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 text-left"
              >
                <span className="flex items-center gap-2 text-[13.5px] font-bold text-[#7a5f1c]">
                  <Send className="h-4 w-4" aria-hidden />
                  承認した{vendor ? "お店" : "人"}に一斉連絡
                  <span className="text-[11.5px] font-semibold text-[#a8956a]">{acceptedCount}{vendor ? "店" : "人"}</span>
                </span>
                <ChevronDown className={cn("h-4 w-4 text-[#a8956a] transition-transform", bulkOpen && "rotate-180")} aria-hidden />
              </button>
              {bulkOpen ? (
                <div className="space-y-2 border-t border-[#f0e6c8] px-3.5 pb-3.5 pt-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {BULK_TEMPLATES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => onBulkTemplateChange(bulkTemplate === t.value ? "" : t.value)}
                        className={cn(
                          "min-h-[34px] rounded-full border px-3 text-[12.5px] font-bold",
                          bulkTemplate === t.value ? "border-[#173f2c] bg-[#173f2c] text-[#f6ebc8]" : "border-[#e6dcc0] bg-white text-[#7a5f1c]",
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={bulkMessage}
                    onChange={(e) => onBulkMessageChange(e.target.value)}
                    placeholder={bulkTemplate ? "ひとこと足すなら入力（そのままでも送れます）" : "送るメッセージ"}
                    rows={3}
                    className="w-full rounded-[12px] border border-[#e6e2d6] bg-white px-3 py-2 text-[16px] outline-none focus:border-[#173f2c]"
                  />
                  <button
                    type="button"
                    onClick={onBulkSend}
                    disabled={bulkSending || (!bulkMessage.trim() && !bulkTemplate)}
                    className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#173f2c] text-[14px] font-bold text-[#f6ebc8] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden />
                    {bulkSending ? "送っています…" : `${acceptedCount}${vendor ? "店" : "人"}に送る`}
                  </button>
                  {bulkResult && bulkResult.failed > 0 ? (
                    <p className="text-[11.5px] text-[#b04c22]">
                      前回：届いた {bulkResult.sent}件 / 届かなかった {bulkResult.failed}件
                      {failedApplicationNames.length > 0 && onBulkRetryFailed ? (
                        <button type="button" onClick={onBulkRetryFailed} disabled={bulkSending} className="ml-2 font-bold underline">
                          もう一度送る
                        </button>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}
      </div>

      {/* ── 一覧 ───────────── */}
      <section className="space-y-2.5">
        <div className="flex rounded-full bg-[#efece2] p-1" role="tablist" aria-label="申し込みの状態">
          {tabs.map((t) => {
            const active = statusFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusSelect(t.key)}
                className={cn(
                  "inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full text-[12.5px] font-bold transition",
                  active ? "bg-[#173f2c] text-[#f6ebc8] shadow-sm" : "text-[#5f6d64]",
                )}
              >
                {t.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[10.5px] tabular-nums",
                    active ? "bg-white/15" : t.key === "pending" && t.count > 0 ? "bg-[#fbe7dc] text-[#b04c22]" : "bg-white text-[#8a968c]",
                  )}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {total > 0 ? (
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a3aba5]" aria-hidden />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={vendor ? "名前・屋号でさがす" : "名前でさがす"}
                className="h-11 w-full rounded-full border border-[#e6e2d6] bg-white pl-9 pr-3 text-[16px] outline-none focus:border-[#173f2c]"
              />
            </div>
            <label className="relative shrink-0">
              <span className="sr-only">並び順</span>
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className="h-11 appearance-none rounded-full border border-[#e6e2d6] bg-white pl-3.5 pr-8 text-[13px] font-bold text-[#173f2c] outline-none"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a968c]" aria-hidden />
            </label>
          </div>
        ) : null}

        {filteredApplications.length === 0 ? (
          total > 0 || hasActiveFilters ? (
            <div className="rounded-[18px] border border-[#ebeee8] bg-white px-5 py-10 text-center">
              <p className="text-[14px] font-bold text-[#163828]">この条件の申し込みはありません</p>
              <button type="button" onClick={onResetFilters} className="mt-2 text-[13px] font-bold text-[#1f5e3a] underline underline-offset-2">
                条件をもとに戻す
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-[20px] border border-[#ebeee8] bg-white px-5 py-5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f4f1e6] text-[#b0913f]">
                <Inbox className="h-5 w-5" aria-hidden />
              </span>
              <p className="mt-2 text-[15px] font-semibold text-[#163828]" style={{ fontFamily: SERIF }}>
                {status === "draft" ? "公開すると、ここに申し込みが届きます" : "まだ申し込みはありません"}
              </p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#7b877f]">
                {status === "draft"
                  ? "上の「見た目を確かめる」で確かめて、よければ公開しましょう。"
                  : vendor
                    ? "リンクを SNS やチラシで知らせると、出店したいお店に届きやすくなります。"
                    : "リンクを SNS などで知らせると、集まりやすくなります。"}
              </p>
              {status === "public" ? (
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-[#173f2c] px-5 text-[13.5px] font-bold text-[#f6ebc8]"
                >
                  {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied ? "コピーしました" : "募集のリンクをコピー"}
                </button>
              ) : null}
            </div>
          )
        ) : (
          <ul className="space-y-2">
            {visibleApps.map((app, i) => (
              <ApplicantRow
                key={app.id}
                feeOnline={Boolean(feeSlot)}
                showArrival={eventDayReached(startAt)}
                application={app}
                index={i}
                roleLabel={getApplicationFormViewModel(app, formConfig).roleLabel}
                onAccept={onAccept}
                onReject={onReject}
                onChat={onChat}
                onDetail={onDetail}
              />
            ))}
          </ul>
        )}

        {hasMore ? (
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 8)}
            className="flex h-11 w-full items-center justify-center gap-1 rounded-[14px] border border-[#dbe5dd] bg-white text-[13.5px] font-bold text-[#173f2c]"
          >
            もっと見る（あと{filteredApplications.length - visibleCount}件）
            <ChevronDown className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </section>
    </div>
  );
}
