"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  ChevronDown,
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
  UserRound,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { eventDayReached, feeChipOf } from "./VendorFeeSummary";
import { Breadcrumb } from "@/components/breadcrumb";
import type { Application } from "./ApplicationCard";
import type { StatusFilter } from "./ApplicationToolbar";
import type { ApplicationFormConfig } from "@/lib/recruitment-application-form";
import {
  ApplicationFormAnswerSections,
  getApplicationFormViewModel,
} from "./ApplicationFormAnswerSections";

/**
 * 主催者：1つの募集に届いた申し込みを見て、承認・却下・連絡する画面（PC）。
 * 上：募集の帯（状態・見た目を確かめる・編集）と4つの数字 → 下：申し込みの一覧｜選んだ人の詳しい情報。
 * スタッフ（ボランティア）募集と出店者募集の両方で使う（言葉だけ変える）。
 */

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

const QUICK_NOTIFY_MESSAGES = [
  {
    label: "前日リマインド",
    content:
      "【前日リマインド】明日の集合をお忘れなく。集合時刻・場所を再度確認の上、余裕を持ってお越しください。",
  },
  {
    label: "集合場所変更",
    content:
      "【集合場所変更】大変お手数ですが、集合場所が変更になりました。最新のお知らせをご確認ください。",
  },
  {
    label: "お礼",
    content: "【お礼】本日はお疲れさまでした。ご協力ありがとうございました。",
  },
];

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
  /** 募集に設定した画像（代表＋追加）。あれば帯の左に大きく出す */
  coverImages?: string[];
  eventTitle?: string | null;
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
  onHoldCount: number;
  statusFilter: StatusFilter;
  onStatusSelect: (status: StatusFilter) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  selectedId: string | null;
  onSelect: (app: Application) => void;
  onEdit: () => void;
  onAccept: (appId: string) => void;
  onReject: (appId: string) => void;
  onHold: (appId: string) => void;
  onChat: (userId: string) => void;
  onCheckIn?: (appId: string) => void;
  onSaveMemo: (appId: string, memo: string) => Promise<void>;
  bulkSending: boolean;
  onBulkSend: (content: string, targetUserIds?: string[]) => void | Promise<boolean | void>;
  bulkResult: BulkMessageResult | null;
  /** 出店者募集で出店料をアプリで受け取るとき：数字の下に出す帯（VendorFeeSummary） */
  feeSlot?: React.ReactNode;
  /** 選んだお店の詳しい情報に出す出店料の欄 */
  feeDetail?: (app: Application) => React.ReactNode;
};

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
  const d = new Date(iso);
  return d.toLocaleDateString("ja-JP", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
}

function formatTimeRange(startAt: string | null | undefined, endAt: string | null | undefined): string {
  const start =
    startAt && typeof startAt === "string" && startAt.length > 10 ? startAt.slice(11, 16) : "";
  const end = endAt && typeof endAt === "string" && endAt.length > 10 ? endAt.slice(11, 16) : "";
  if (start && end) return `${start}〜${end}`;
  if (start) return `${start}〜`;
  return "時間未定";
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

function ApplicantListItem({
  application,
  index,
  selected,
  checked,
  roleLabel,
  onToggleCheck,
  onSelect,
  feeOnline = false,
  showArrival = false,
}: {
  application: Application;
  index: number;
  selected: boolean;
  checked: boolean;
  roleLabel: string;
  feeOnline?: boolean;
  showArrival?: boolean;
  onToggleCheck: () => void;
  onSelect: () => void;
}) {
  const name = resolveDisplayName(application);
  const meta = statusMeta(application.status);
  const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const message = application.message?.trim();
  const isAccepted =
    application.status === "accepted" ||
    application.status === "confirmed" ||
    application.status === "checked_in";
  const arrived = Boolean(application.checked_in_at);
  const feeChip = feeChipOf(application, feeOnline);

  return (
    <article
      className={cn(
        "relative cursor-pointer border-b border-[#f0ede4] px-4 py-3 transition-colors last:border-b-0",
        selected ? "bg-[#f4f8f3]" : "hover:bg-[#fbfaf6]",
      )}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
    >
      {selected ? <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#c9a54e]" aria-hidden /> : null}
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => {
            e.stopPropagation();
            onToggleCheck();
          }}
          onClick={(e) => e.stopPropagation()}
          className="mt-3 h-3.5 w-3.5 rounded border-[#d0d6cc] accent-[#173f2c]"
          aria-label={`${name}を選択`}
        />
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", avatarColor)}>
          {initialsFromName(name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[14px] font-bold text-[#163828]">{name}</p>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold", meta.className)}>{meta.label}</span>
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[#7b877f]">
            <span className="font-semibold text-[#3f6250]">{roleLabel}</span>
            <span>{formatApplicationDate(application.created_at)}</span>
            {isAccepted && (showArrival || arrived) ? (
              <span className={arrived ? "font-bold text-[#1f6a42]" : "font-bold text-[#b07a1a]"}>{arrived ? "到着済み" : "未到着"}</span>
            ) : null}
            {feeChip ? <span className={cn("rounded-full px-1.5 py-px text-[10px] font-bold", feeChip.className)}>{feeChip.label}</span> : null}
          </p>
          {message ? <p className="mt-1 line-clamp-1 text-[12px] text-[#5f6d64]">{message}</p> : null}
        </div>
      </div>
    </article>
  );
}

function DetailPanel({
  application,
  recruitmentTimeLabel,
  formConfig,
  vendor,
  showArrival = false,
  feeDetail,
  onAccept,
  onReject,
  onHold,
  onChat,
  onCheckIn,
  onSaveMemo,
}: {
  application: Application | null;
  recruitmentTimeLabel: string;
  formConfig?: ApplicationFormConfig | null;
  vendor: boolean;
  /** 到着の表示（開催日から） */
  showArrival?: boolean;
  /** 出店料の欄（出店料をアプリで受け取るとき） */
  feeDetail?: (app: Application) => React.ReactNode;
  onAccept: (appId: string) => void;
  onReject: (appId: string) => void;
  onHold: (appId: string) => void;
  onChat: (userId: string) => void;
  onCheckIn?: (appId: string) => void;
  onSaveMemo: (appId: string, memo: string) => Promise<void>;
}) {
  const [memo, setMemo] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMemo(application?.organizer_memo ?? "");
  }, [application?.id, application?.organizer_memo]);

  if (!application) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#f4f1e6] text-[#b0913f]">
          <UserRound className="h-6 w-6" aria-hidden />
        </span>
        <p className="mt-3 text-[14px] font-bold text-[#163828]">申し込んだ人を選ぶと、ここに出ます</p>
        <p className="mt-1 text-[12px] leading-relaxed text-[#7b877f]">
          {vendor ? "屋号・売るもの・電源などの回答を見て、" : "回答を見て、"}
          承認・見送り・メッセージができます
        </p>
      </div>
    );
  }

  const name = resolveDisplayName(application);
  const email = application.user?.email ?? "";
  const meta = statusMeta(application.status);
  const isPending = application.status === "pending" || application.status === "on_hold";
  const isAccepted =
    application.status === "accepted" ||
    application.status === "confirmed" ||
    application.status === "checked_in";
  const isRejected = application.status === "rejected";
  const arrived = Boolean(application.checked_in_at);
  const canMarkArrived = isAccepted && !arrived && Boolean(onCheckIn);
  const { roleLabel, message } = getApplicationFormViewModel(application, formConfig);

  const handleSaveMemo = async () => {
    setSaving(true);
    try {
      await onSaveMemo(application.id, memo.slice(0, 500));
    } finally {
      setSaving(false);
    }
  };

  const btn = "inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] px-4 text-[13px] font-bold transition";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-[#f0ede4] px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e6efe8] text-[16px] font-bold text-[#24523a]">
            {initialsFromName(name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-semibold text-[#163828]" style={{ fontFamily: SERIF }}>
                {name}
              </h2>
              <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold", meta.className)}>{meta.label}</span>
              {isAccepted && (showArrival || arrived) ? (
                <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold", arrived ? "bg-[#e6f4ea] text-[#1f6a42]" : "bg-[#fbf3dc] text-[#8a6a1f]")}>
                  {arrived ? "到着済み" : "未到着"}
                </span>
              ) : null}
            </div>
            {email ? <p className="mt-0.5 truncate text-[12px] text-[#7b877f]">{email}</p> : null}
            <p className="mt-0.5 text-[11px] text-[#a3aba5]">
              申し込み {formatApplicationDate(application.created_at)}
              {arrived ? `・到着 ${formatApplicationDate(application.checked_in_at)}` : ""}
            </p>
          </div>
        </div>

        {/* 未確認のときは、いちばん上で決められるようにする（下のボタンは長い回答で画面の外に出てしまうため） */}
        {isPending ? (
          <div className="mt-3.5 rounded-[14px] border border-[#ecdcae] bg-[#fffbf0] p-3">
            <p className="text-[12.5px] font-bold text-[#7a5f1c]">
              {application.status === "on_hold" ? "保留中です。決まったら選んでください" : "この申し込みを、どうしますか？"}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => onAccept(application.id)}
                className={cn(btn, "h-11 flex-1 border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14px] text-[#f6ebc8] shadow-[0_3px_10px_rgba(14,42,29,0.18)]")}
              >
                <Check className="h-4 w-4" aria-hidden />
                承認する
              </button>
              {application.status !== "on_hold" ? (
                <button type="button" onClick={() => onHold(application.id)} className={cn(btn, "h-11 border border-[#ecdcae] bg-white text-[#8a6a1f] hover:bg-[#fbf3dc]")}>
                  <Clock className="h-4 w-4" aria-hidden />
                  保留
                </button>
              ) : null}
              <button type="button" onClick={() => onReject(application.id)} className={cn(btn, "h-11 border border-[#e6e2d6] bg-white text-[#7b4a3a] hover:bg-[#fdf3ef]")}>
                <X className="h-4 w-4" aria-hidden />
                見送る
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#8a7a55]">
              承認すると、相手にお知らせが届きます{feeDetail ? "。出店料をカードで受け取るときは、支払いのお願いも一緒に届きます" : ""}。
            </p>
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[12px] bg-[#f7f6f1] px-3 py-2.5">
            <p className="text-[10.5px] font-bold text-[#9a8550]">{vendor ? "出店の種類" : "希望の役割"}</p>
            <p className="mt-0.5 text-[13.5px] font-bold text-[#163828]">{roleLabel}</p>
          </div>
          <div className="rounded-[12px] bg-[#f7f6f1] px-3 py-2.5">
            <p className="text-[10.5px] font-bold text-[#9a8550]">{vendor ? "出店の時間" : "活動の時間"}</p>
            <p className="mt-0.5 text-[13.5px] font-bold text-[#163828]">{recruitmentTimeLabel}</p>
          </div>
        </div>

        {feeDetail ? feeDetail(application) : null}

        <ApplicationFormAnswerSections application={application} formConfig={formConfig} />

        <section>
          <h3 className="text-[12px] font-bold text-[#3f6250]">{vendor ? "ひとこと" : "応募メッセージ"}</h3>
          <p className="mt-1.5 whitespace-pre-wrap rounded-[12px] border border-[#efece3] bg-white px-3 py-2.5 text-[13px] leading-relaxed text-[#2b3a31]">
            {message || "メッセージはありません。"}
          </p>
        </section>

        <section>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-bold text-[#3f6250]">メモ（主催者だけが見られます）</h3>
            <span className="text-[10.5px] tabular-nums text-[#a3aba5]">{memo.length} / 500</span>
          </div>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value.slice(0, 500))}
            onBlur={() => {
              if ((application.organizer_memo ?? "") !== memo) void handleSaveMemo();
            }}
            placeholder="例：去年も出店・電源2口ほしい"
            rows={2}
            className="mt-1.5 w-full resize-y rounded-[12px] border border-[#e6e2d6] bg-[#fdfcf8] px-3 py-2 text-[13px] outline-none focus:border-[#173f2c] focus:bg-white"
          />
          {saving ? <p className="mt-1 text-[11px] text-[#8a968c]">保存しています…</p> : null}
        </section>
      </div>

      <div className="shrink-0 border-t border-[#f0ede4] bg-[#fbfaf6] px-5 py-3">
        <div className="flex flex-wrap gap-2">
          {canMarkArrived ? (
            <button type="button" onClick={() => onCheckIn?.(application.id)} className={cn(btn, "border border-[#b8dfc5] bg-[#eef8f1] text-[#1f6a42]")}>
              <Check className="h-4 w-4" aria-hidden />
              到着を記録
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onChat(application.user_id)}
            className={cn(
              btn,
              isAccepted
                ? "flex-1 border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8]"
                : "border border-[#dbe5dd] bg-white text-[#173f2c] hover:bg-[#f4f8f3]",
            )}
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            {isAccepted ? "メッセージで連絡" : "メッセージ"}
          </button>
          {isRejected ? (
            <button type="button" onClick={() => onAccept(application.id)} className={cn(btn, "border border-[#dbe5dd] bg-white text-[#173f2c]")}>
              <Check className="h-4 w-4" aria-hidden />
              承認に戻す
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ApplicationsManagementPcView({
  recruitmentId,
  recruitmentTitle,
  recruitmentType,
  recruitmentStatus,
  coverImages = [],
  eventTitle,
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
  onHoldCount,
  statusFilter,
  onStatusSelect,
  searchQuery,
  onSearchChange,
  selectedId,
  onSelect,
  onEdit,
  feeSlot,
  feeDetail,
  onAccept,
  onReject,
  onHold,
  onChat,
  onCheckIn,
  onSaveMemo,
  bulkSending,
  onBulkSend,
  bulkResult,
}: Props) {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = coverImages.filter(Boolean);
  const photo = photos.length > 0 ? photos[Math.min(photoIndex, photos.length - 1)] : null;

  const vendor = recruitmentType === "vendor";
  const status = recruitmentStatus ?? "public";
  const selected =
    filteredApplications.find((a) => a.id === selectedId) ?? filteredApplications[0] ?? null;

  const unconfirmedCount = pendingCount + onHoldCount;
  const roleSummary = (roles ?? []).map((r) => r.name).filter(Boolean).join("・");
  const slotsTotal = (roles ?? []).reduce((a, r) => a + (Number(r.count) || 0), 0);
  const limit = capacity && capacity > 0 ? capacity : slotsTotal > 0 ? slotsTotal : null;
  const timeLabel = formatTimeRange(startAt, endAt);
  const publicPath = `/volunteer/${recruitmentId}`;

  const allVisibleChecked =
    filteredApplications.length > 0 && filteredApplications.every((a) => checkedIds.has(a.id));

  const acceptedCheckedUserIds = filteredApplications
    .filter(
      (a) =>
        checkedIds.has(a.id) &&
        (a.status === "accepted" || a.status === "confirmed" || a.status === "checked_in"),
    )
    .map((a) => a.user_id);

  const notifyTargetLabel =
    acceptedCheckedUserIds.length > 0
      ? `選んだ ${acceptedCheckedUserIds.length}人に送ります`
      : `承認した全員（${acceptedCount}人）に送ります`;

  const handleSendNotify = async () => {
    const content = bulkMessage.trim();
    if (!content) return;
    const result = await onBulkSend(content, acceptedCheckedUserIds.length > 0 ? acceptedCheckedUserIds : undefined);
    if (result !== false) setBulkMessage("");
  };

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

  const statusTabs = [
    { key: "all" as const, label: "すべて", count: total },
    { key: "pending" as const, label: "未確認", count: unconfirmedCount },
    { key: "accepted" as const, label: "承認済み", count: acceptedCount },
    { key: "rejected" as const, label: "見送り", count: rejectedCount },
  ];

  const stats: { label: string; value: string; sub?: string; tone?: "alert"; Icon: typeof Users; bar?: number }[] = [
    { label: "申し込み", value: `${total}`, sub: "件", Icon: Inbox },
    { label: "未確認", value: `${unconfirmedCount}`, sub: "件", Icon: Clock, tone: unconfirmedCount > 0 ? "alert" : undefined },
    { label: "承認済み", value: `${acceptedCount}`, sub: vendor ? "店" : "人", Icon: Check },
    limit
      ? {
          label: vendor ? "区画の埋まり" : "定員の埋まり",
          value: `${acceptedCount} / ${limit}`,
          sub: vendor ? "区画" : "人",
          Icon: vendor ? LayoutGrid : Users,
          bar: Math.min(1, acceptedCount / limit),
        }
      : { label: "見送り", value: `${rejectedCount}`, sub: "件", Icon: X },
  ];

  const statusPill =
    status === "draft"
      ? { label: "下書き", className: "bg-[#fbf3dc] text-[#8a6a1f]" }
      : status === "closed"
        ? { label: "終了", className: "bg-[#f1efea] text-[#6b6762]" }
        : { label: "公開中", className: "bg-[#e6f4ea] text-[#1f6a42]" };

  return (
    <div className="mg-apps-mgmt-pc flex min-h-0 w-full flex-1 flex-col gap-2.5 overflow-hidden" data-apps-mgmt>
      <div className="shrink-0 space-y-2.5">
        <Breadcrumb
          className="text-[12px]"
          items={[
            { label: "掲載管理", href: "/organizer/listings?kind=volunteer" },
            { label: recruitmentTitle },
          ]}
        />

        {/* ── 募集の帯 ───────────── */}
        <header
          className={cn(
            "relative overflow-hidden rounded-[22px] border border-[#e6e1d2] shadow-[0_6px_22px_rgba(22,56,40,0.06)]",
            "grid grid-cols-[minmax(0,32%)_minmax(0,1fr)] bg-white",
          )}
        >
          {photo ? (
            // お店・キッチンカーの管理画面と同じ：左に設定した写真を大きく（2枚以上なら下に小さく並べる）
            <div className="relative min-h-[150px] bg-[#eef2ec]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-2xl" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" className="absolute inset-0 h-full w-full object-contain" />
              {photos.length > 1 ? (
                <div className="absolute bottom-2.5 left-2.5 flex gap-1.5">
                  {photos.slice(0, 5).map((u, i) => (
                    <button
                      key={u + i}
                      type="button"
                      onClick={() => setPhotoIndex(i)}
                      aria-label={`写真${i + 1}`}
                      className={cn(
                        "h-9 w-12 overflow-hidden rounded-[6px] border-2 bg-white/60",
                        i === photoIndex ? "border-white" : "border-transparent opacity-75 hover:opacity-100",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            // 写真がないとき：お店・キッチンカーの管理画面と同じく、点線の「カバー写真を追加」
            <div className="flex min-h-[150px] bg-[#faf7ee] p-2.5">
              <button
                type="button"
                onClick={onEdit}
                className="flex flex-1 flex-col items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-[#d6ccb0] bg-[#fffcf3] text-[13px] font-bold text-[#8a6d1f] transition hover:bg-[#fbf3dc]"
              >
                <span className="flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4" aria-hidden />
                  カバー写真を追加
                </span>
                <span className="text-[11px] font-semibold text-[#a8956a]">一覧や公開ページの上に大きく出ます</span>
              </button>
            </div>
          )}
          <div className="relative px-6 py-4">
            <p className="flex items-center gap-2 text-[10.5px] font-bold tracking-[0.24em] text-[#b0913f]">
              <span className="h-px w-6 bg-[#d9bc6e]" aria-hidden />
              {vendor ? "出店者募集" : "スタッフ募集"} ・ 応募の管理
            </p>
            <div className="mt-1.5 flex items-center gap-2.5">
              <h1 className="min-w-0 text-[24px] font-semibold leading-snug text-[#163828] [text-wrap:balance]" style={{ fontFamily: SERIF }}>
                {recruitmentTitle}
              </h1>
              <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold", statusPill.className)}>{statusPill.label}</span>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-semibold text-[#3f5248]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                {formatEventDate(startAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#b0913f]" aria-hidden />
                {timeLabel}
              </span>
              {eventTitle?.trim() || roleSummary ? (
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-[#b0913f]" aria-hidden />
                  <span className="truncate">{eventTitle?.trim() || roleSummary}</span>
                </span>
              ) : null}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {status === "draft" ? (
                <button
                  type="button"
                  onClick={() => void publish()}
                  disabled={publishing}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8] shadow-[0_3px_10px_rgba(14,42,29,0.18)] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden />
                  {publishing ? "公開しています…" : "この募集を公開する"}
                </button>
              ) : null}
              <Link
                href={publicPath}
                target="_blank"
                rel="noopener"
                className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white px-4 text-[13px] font-bold text-[#173f2c] hover:bg-[#f4f8f3]"
              >
                <Eye className="h-4 w-4" aria-hidden />
                {status === "public" ? "公開ページを見る" : "見た目を確かめる"}
              </Link>
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white px-4 text-[13px] font-bold text-[#173f2c] hover:bg-[#f4f8f3]"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                編集する
              </button>
              {status === "public" ? (
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white px-4 text-[13px] font-bold text-[#173f2c] hover:bg-[#f4f8f3]"
                >
                  {copied ? <Check className="h-4 w-4 text-[#2f9a5a]" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied ? "コピーしました" : "リンクをコピー"}
                </button>
              ) : null}
            </div>
          </div>
        </header>

        {/* ── 4つの数字 ───────────── */}
        <dl className="grid grid-cols-4 gap-3">
          {stats.map((s) => (
            <div
              key={s.label}
              className={cn(
                "rounded-[16px] border bg-white px-4 py-2.5",
                s.tone === "alert" ? "border-[#f0c2aa] bg-[#fff8f3]" : "border-[#e6e1d2]",
              )}
            >
              <dt className={cn("flex items-center gap-1.5 text-[11px] font-bold", s.tone === "alert" ? "text-[#b04c22]" : "text-[#9a8550]")}>
                <s.Icon className="h-3.5 w-3.5" aria-hidden />
                {s.label}
              </dt>
              <dd className="mt-1 flex items-baseline gap-1 text-[#163828]">
                <span className="text-[22px] font-bold leading-none tabular-nums" style={{ fontFamily: SERIF }}>
                  {s.value}
                </span>
                {s.sub ? <span className="text-[11.5px] font-semibold text-[#7b877f]">{s.sub}</span> : null}
              </dd>
              {s.bar != null ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#efece3]">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e]" style={{ width: `${Math.round(s.bar * 100)}%` }} />
                </div>
              ) : null}
            </div>
          ))}
        </dl>
        {feeSlot}
      </div>

      {/* ── 一覧｜詳しい情報 ───────────── */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3 pb-3">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border border-[#e6e1d2] bg-white shadow-[0_2px_12px_rgba(22,56,40,0.04)]">
          {/* 絞りこみ */}
          <div className="shrink-0 space-y-2.5 border-b border-[#f0ede4] px-4 pb-3 pt-3.5">
            <div className="flex items-center">
              <div className="flex w-full rounded-full bg-[#f4f1e8] p-1" role="tablist" aria-label="申し込みの状態">
                {statusTabs.map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onStatusSelect(tab.key)}
                      className={cn(
                        "inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[12.5px] font-bold transition",
                        active ? "bg-[#173f2c] text-[#f6ebc8] shadow-sm" : "text-[#5f6d64] hover:text-[#173f2c]",
                      )}
                    >
                      {tab.label}
                      <span
                        className={cn(
                          "min-w-[1.25rem] rounded-full px-1.5 text-[10.5px] tabular-nums",
                          active
                            ? "bg-white/15 text-[#f6ebc8]"
                            : tab.key === "pending" && tab.count > 0
                              ? "bg-[#fbe7dc] text-[#b04c22]"
                              : "bg-white text-[#8a968c]",
                        )}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#a3aba5]" aria-hidden />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={vendor ? "名前・屋号・メッセージでさがす" : "名前・メール・メッセージでさがす"}
                  className="w-full rounded-full border border-[#e6e2d6] bg-[#fbfaf6] py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#173f2c] focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen((o) => !o)}
                aria-expanded={bulkOpen}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold transition",
                  bulkOpen ? "border-[#173f2c] bg-[#eef5f0] text-[#173f2c]" : "border-[#dbe5dd] bg-white text-[#173f2c] hover:bg-[#f4f8f3]",
                )}
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                一斉連絡
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", bulkOpen && "rotate-180")} aria-hidden />
              </button>
              {filteredApplications.length > 0 ? (
                <label className="flex shrink-0 items-center gap-1.5 text-[12px] font-semibold text-[#5f6d64]">
                  <input
                    type="checkbox"
                    checked={allVisibleChecked}
                    onChange={() => {
                      if (allVisibleChecked) setCheckedIds(new Set());
                      else setCheckedIds(new Set(filteredApplications.map((a) => a.id)));
                    }}
                    className="h-3.5 w-3.5 rounded border-[#d0d6cc] accent-[#173f2c]"
                  />
                  全部選ぶ{checkedIds.size > 0 ? `（${checkedIds.size}）` : ""}
                </label>
              ) : null}
            </div>

            {bulkOpen ? (
              <div className="space-y-2 rounded-[14px] border border-[#ecdcae] bg-[#fffcf3] p-3">
                <p className="text-[11.5px] text-[#7a6a40]">
                  承認した人の通知に届きます。{acceptedCount === 0 ? "まだ承認した人がいません。" : notifyTargetLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_NOTIFY_MESSAGES.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      disabled={acceptedCount === 0}
                      onClick={() => setBulkMessage(m.content)}
                      className="rounded-full border border-[#e6dcc0] bg-white px-3 py-1 text-[11.5px] font-bold text-[#7a5f1c] hover:bg-[#fbf3dc] disabled:opacity-50"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bulkMessage}
                    onChange={(e) => setBulkMessage(e.target.value)}
                    placeholder="送るメッセージ"
                    disabled={acceptedCount === 0}
                    className="min-w-0 flex-1 rounded-[10px] border border-[#e6e2d6] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#173f2c] disabled:opacity-50"
                    aria-label="一斉に送るメッセージ"
                  />
                  <button
                    type="button"
                    disabled={bulkSending || acceptedCount === 0 || !bulkMessage.trim()}
                    onClick={handleSendNotify}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    送る
                  </button>
                </div>
                {bulkResult && bulkResult.failed > 0 ? (
                  <p className="text-[11px] text-[#b04c22]">
                    前回：届いた {bulkResult.sent}件 / 届かなかった {bulkResult.failed}件
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {filteredApplications.length === 0 ? (
              <EmptyList
                vendor={vendor}
                status={status}
                filtered={total > 0}
                publicPath={publicPath}
                copied={copied}
                onCopy={() => void copyLink()}
                onPublish={() => void publish()}
                publishing={publishing}
              />
            ) : (
              filteredApplications.map((app, i) => (
                <ApplicantListItem
                  key={app.id}
                  feeOnline={Boolean(feeSlot)}
                  showArrival={eventDayReached(startAt)}
                  application={app}
                  index={i}
                  roleLabel={getApplicationFormViewModel(app, formConfig).roleLabel}
                  selected={(selectedId ?? selected?.id) === app.id}
                  checked={checkedIds.has(app.id)}
                  onToggleCheck={() => {
                    setCheckedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(app.id)) next.delete(app.id);
                      else next.add(app.id);
                      return next;
                    });
                  }}
                  onSelect={() => onSelect(app)}
                />
              ))
            )}
          </div>
        </section>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border border-[#e6e1d2] bg-white shadow-[0_2px_12px_rgba(22,56,40,0.04)]">
          <DetailPanel
            application={selected}
            recruitmentTimeLabel={timeLabel}
            formConfig={formConfig}
            vendor={vendor}
            showArrival={eventDayReached(startAt)}
            feeDetail={feeDetail}
            onAccept={onAccept}
            onReject={onReject}
            onHold={onHold}
            onChat={onChat}
            onCheckIn={onCheckIn}
            onSaveMemo={onSaveMemo}
          />
        </section>
      </div>
    </div>
  );
}

/** 申し込みがないとき：次にすることを出す */
function EmptyList({
  vendor,
  status,
  filtered,
  publicPath,
  copied,
  onCopy,
  onPublish,
  publishing,
}: {
  vendor: boolean;
  status: string;
  filtered: boolean;
  publicPath: string;
  copied: boolean;
  onCopy: () => void;
  onPublish: () => void;
  publishing: boolean;
}) {
  if (filtered) {
    return (
      <div className="px-6 py-14 text-center">
        <p className="text-[13.5px] font-bold text-[#163828]">この条件の申し込みはありません</p>
        <p className="mt-1 text-[12px] text-[#7b877f]">上の「すべて」に戻すか、さがす言葉を変えてください</p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f4f1e6] text-[#b0913f]">
        <Inbox className="h-7 w-7" aria-hidden />
      </span>
      <p className="mt-3 text-[15px] font-semibold text-[#163828]" style={{ fontFamily: SERIF }}>
        {status === "draft" ? "公開すると、ここに申し込みが届きます" : "まだ申し込みはありません"}
      </p>
      <p className="mt-1.5 max-w-[320px] text-[12.5px] leading-relaxed text-[#7b877f]">
        {status === "draft"
          ? "まず見た目を確かめて、よければ公開しましょう。"
          : vendor
            ? "リンクを SNS やチラシで知らせると、出店したいお店に届きやすくなります。"
            : "リンクを SNS などで知らせると、集まりやすくなります。"}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {status === "draft" ? (
          <>
            <Link
              href={publicPath}
              target="_blank"
              rel="noopener"
              className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border border-[#dbe5dd] bg-white px-4 text-[13px] font-bold text-[#173f2c]"
            >
              <Eye className="h-4 w-4" aria-hidden />
              見た目を確かめる
            </Link>
            <button
              type="button"
              onClick={onPublish}
              disabled={publishing}
              className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8] disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden />
              公開する
            </button>
          </>
        ) : status === "public" ? (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#173f2c] px-4 text-[13px] font-bold text-[#f6ebc8]"
          >
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
            {copied ? "コピーしました" : "募集のリンクをコピー"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
