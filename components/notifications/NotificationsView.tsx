"use client";

import { safeNotificationLink } from "@/lib/notification-link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  Heart,
  Info,
  Mail,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type NotificationItem = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type PendingFormItem = {
  applicationId: string;
  recruitmentId: string;
  title: string;
  roleLabel: string | null;
  formUrl: string;
  requiredLabels: string[];
  createdAt: string;
};

export type PendingFollowItem = {
  followId: string;
  fromUserId: string;
  fromName: string;
  createdAt: string;
};

type TabId = "all" | "unread" | "action";

type ListItem =
  | {
      kind: "notification";
      notification: NotificationItem;
      pending: PendingFormItem | null;
      follow: PendingFollowItem | null;
      /** 同じ件（同じ募集・同じ会話など）の、前の通知。いちばん新しい1件だけを出して、ここにまとめる */
      others: NotificationItem[];
    }
  | { kind: "pending"; pending: PendingFormItem }
  | { kind: "follow"; follow: PendingFollowItem };

const GREEN = "#2E7D32";

function isFormActionNotification(n: NotificationItem): boolean {
  return Boolean(
    n.link?.includes("/application-form") || n.title.includes("応募フォーム")
  );
}

function formatDate(s: string) {
  const d = new Date(s);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60000) return "たった今";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}時間前`;
  if (diff < 172800000) return "昨日";
  const days = Math.floor(diff / 86400000);
  if (days < 7) return `${days}日前`;
  return d.toLocaleDateString("ja-JP");
}

function contextLine(pending: PendingFormItem | null) {
  if (!pending) return null;
  return [pending.roleLabel, pending.title].filter(Boolean).join(" ｜ ");
}

function resolveIcon(title: string, isAction: boolean) {
  if (isAction || title.includes("応募フォーム")) {
    return { Icon: FilePenLine, bg: "bg-[#e8f5e9]", color: "text-[#2E7D32]" };
  }
  if (title.includes("いいね")) {
    return { Icon: Heart, bg: "bg-[#fdecea]", color: "text-[#E04444]" };
  }
  if (title.includes("受け付け") || title.includes("確認しました")) {
    return { Icon: CheckCircle2, bg: "bg-[#e8f5e9]", color: "text-[#2E7D32]" };
  }
  if (title.includes("メッセージ")) {
    return { Icon: Mail, bg: "bg-[#e3f2fd]", color: "text-[#1976d2]" };
  }
  if (title.includes("リマインド") || title.includes("リマインダー")) {
    return { Icon: Bell, bg: "bg-[#fff3e0]", color: "text-[#ef6c00]" };
  }
  if (title.includes("完了") || title.includes("ありがとう") || title.includes("メダル")) {
    return { Icon: Award, bg: "bg-[#fff8e1]", color: "text-[#f9a825]" };
  }
  if (title.includes("検索") || title.includes("見つかり")) {
    return { Icon: Search, bg: "bg-[#f3e5f5]", color: "text-[#8e24aa]" };
  }
  return { Icon: Bell, bg: "bg-[#f5f5f5]", color: "text-[#757575]" };
}

export type NotificationsViewProps = {
  notifications: NotificationItem[];
  pendingForms: PendingFormItem[];
  pendingFollows?: PendingFollowItem[];
  unreadCount: number;
  previewBanner?: string | null;
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  onRespondFollow?: (followId: string, action: "accept" | "reject") => void;
  markingAll?: boolean;
  /** 通知を消す（まとめて出している同じ件の通知もいっしょに） */
  onDelete?: (ids: string[]) => void;
  /** 既読の通知をまとめて消す */
  onClearRead?: () => void;
  clearingRead?: boolean;
};

/** 既読の通知が自動で消えるまでの日数（サーバーの READ_NOTIFICATION_RETENTION_DAYS と同じ） */
const RETENTION_DAYS = 30;

/** 同じ件の通知をまとめるための鍵。リンクに ID（UUID）が入っているときだけまとめる（/pass などはまとめない） */
function groupKeyOf(n: NotificationItem): string | null {
  if (!n.link) return null;
  return /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(n.link) ? n.link : null;
}

function itemDate(item: ListItem): string {
  if (item.kind === "pending") return item.pending.createdAt;
  if (item.kind === "follow") return item.follow.createdAt;
  return item.notification.created_at;
}

function isActionItem(item: ListItem, deferredIds: Set<string>): boolean {
  if (item.kind === "follow") return true;
  if (item.kind === "pending") return !deferredIds.has(item.pending.applicationId);
  if (item.follow) return true;
  return (
    isFormActionNotification(item.notification) &&
    Boolean(item.pending) &&
    !deferredIds.has(item.pending!.applicationId)
  );
}

/** 日付の見出し：今日・昨日・この1週間・それより前 */
function sectionOf(iso: string, now: Date): string {
  const d = new Date(iso);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  if (d.getTime() >= today.getTime()) return "今日";
  if (d.getTime() >= today.getTime() - day) return "昨日";
  if (d.getTime() >= today.getTime() - 6 * day) return "この1週間";
  return "それより前";
}

export function NotificationsView({
  notifications,
  pendingForms,
  pendingFollows = [],
  unreadCount,
  previewBanner,
  onMarkAsRead,
  onMarkAllAsRead,
  onRespondFollow,
  markingAll = false,
  onDelete,
  onClearRead,
  clearingRead = false,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<TabId>("all");
  const [deferredIds, setDeferredIds] = useState<Set<string>>(() => new Set());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [confirmClear, setConfirmClear] = useState(false);

  const actionCount = pendingForms.length + pendingFollows.length;
  const primaryPending = pendingForms[0] ?? null;
  const readCount = notifications.filter((n) => n.read_at).length;

  const listItems = useMemo(() => {
    const coveredRecruitmentIds = new Set<string>();
    const coveredFollowIds = new Set<string>();
    const items: ListItem[] = [];
    /** 同じ件の通知は、いちばん新しい1件（一覧の先頭に近いほう）にまとめる */
    const groupHead = new Map<string, Extract<ListItem, { kind: "notification" }>>();

    const sorted = [...notifications].sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (const n of sorted) {
      const pending =
        pendingForms.find((p) => n.link?.includes(p.recruitmentId)) ?? null;
      if (pending && isFormActionNotification(n)) {
        coveredRecruitmentIds.add(pending.recruitmentId);
      }
      const follow =
        pendingFollows.find((f) => n.link?.includes(f.followId)) ??
        (n.type === "follow_request"
          ? pendingFollows.find((f) => n.title.includes(f.fromName)) ?? null
          : null);
      if (follow) coveredFollowIds.add(follow.followId);

      // 対応が必要な通知はまとめない（ボタンを出すため）
      const groupable = !follow && !(pending && isFormActionNotification(n));
      const key = groupable ? groupKeyOf(n) : null;
      const head = key ? groupHead.get(key) : undefined;
      if (head) {
        head.others.push(n);
        continue;
      }
      const item = { kind: "notification" as const, notification: n, pending, follow, others: [] as NotificationItem[] };
      if (key) groupHead.set(key, item);
      items.push(item);
    }

    for (const pending of pendingForms) {
      if (coveredRecruitmentIds.has(pending.recruitmentId)) continue;
      items.push({ kind: "pending", pending });
    }

    for (const follow of pendingFollows) {
      if (coveredFollowIds.has(follow.followId)) continue;
      items.push({ kind: "follow", follow });
    }

    const filtered = items.filter((item) => {
      if (tab === "unread") {
        if (item.kind !== "notification") return true;
        return !item.notification.read_at || item.others.some((o) => !o.read_at);
      }
      if (tab === "action") {
        if (item.kind === "pending" || item.kind === "follow") return true;
        return (
          (isFormActionNotification(item.notification) && Boolean(item.pending)) ||
          Boolean(item.follow)
        );
      }
      return true;
    });

    filtered.sort((a, b) => itemDate(b).localeCompare(itemDate(a)));
    return filtered;
  }, [notifications, pendingForms, pendingFollows, tab]);

  /** 対応が必要なものをいちばん上に。残りは日付の見出しで区切る */
  const sections = useMemo(() => {
    const now = new Date();
    const out: { label: string; items: ListItem[] }[] = [];
    const action = listItems.filter((item) => isActionItem(item, deferredIds));
    if (action.length > 0) out.push({ label: "対応が必要", items: action });
    for (const item of listItems) {
      if (isActionItem(item, deferredIds)) continue;
      const label = sectionOf(itemDate(item), now);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(item);
      else out.push({ label, items: [item] });
    }
    return out;
  }, [listItems, deferredIds]);

  const effectiveSelectedKey = useMemo(() => {
    if (selectedKey && listItems.some((item) => itemKey(item) === selectedKey)) {
      return selectedKey;
    }
    const firstAction = listItems.find((item) => {
      if (item.kind === "pending" || item.kind === "follow") return true;
      return (
        (isFormActionNotification(item.notification) && Boolean(item.pending)) ||
        Boolean(item.follow)
      );
    });
    return firstAction ? itemKey(firstAction) : listItems[0] ? itemKey(listItems[0]) : null;
  }, [selectedKey, listItems]);

  const selectedPending = useMemo(() => {
    const item = listItems.find((i) => itemKey(i) === effectiveSelectedKey);
    if (!item) return primaryPending;
    if (item.kind === "pending") return item.pending;
    if (item.kind === "follow") return primaryPending;
    return item.pending ?? primaryPending;
  }, [listItems, effectiveSelectedKey, primaryPending]);

  /** まとめた通知を開いたら、まとめた分もいっしょに既読にする */
  const markGroupRead = (n: NotificationItem, others: NotificationItem[]) => {
    for (const x of [n, ...others]) if (!x.read_at) onMarkAsRead?.(x.id);
  };

  const renderItem = (item: ListItem) => {
    const key = itemKey(item);
    const selected = key === effectiveSelectedKey;

    if (item.kind === "follow") {
      return (
        <li key={key}>
          <NotificationListRow
            selected={selected}
            unread
            isAction
            title={`${item.follow.fromName}さんからフォロー申請が届きました`}
            subtitle={null}
            preview="承認すると、非公開のアルバムも見られるようになります。"
            createdAt={item.follow.createdAt}
            showFollowButtons
            onSelect={() => setSelectedKey(key)}
            onAcceptFollow={() => onRespondFollow?.(item.follow.followId, "accept")}
            onRejectFollow={() => onRespondFollow?.(item.follow.followId, "reject")}
          />
        </li>
      );
    }

    if (item.kind === "pending") {
      const deferred = deferredIds.has(item.pending.applicationId);
      return (
        <li key={key}>
          <NotificationListRow
            selected={selected}
            unread={!deferred}
            isAction
            title="応募フォームの入力が必要です"
            subtitle={contextLine(item.pending)}
            preview="必須項目を入力して提出しないと、応募は完了しません。"
            createdAt={item.pending.createdAt}
            formUrl={item.pending.formUrl}
            showActionButtons={!deferred}
            onSelect={() => setSelectedKey(key)}
            onDefer={() => {
              setDeferredIds((prev) => new Set(prev).add(item.pending.applicationId));
              setSelectedKey(null);
            }}
          />
        </li>
      );
    }

    const { notification: n, pending, follow, others } = item;
    const isAction = (isFormActionNotification(n) && Boolean(pending)) || Boolean(follow);
    const deferred = pending != null && deferredIds.has(pending.applicationId);
    const unread = !n.read_at || others.some((o) => !o.read_at);
    const open = expanded.has(key);
    const ids = [n.id, ...others.map((o) => o.id)];

    return (
      <li key={key}>
        <SwipeToDelete
          enabled={Boolean(onDelete) && !follow}
          label={others.length > 0 ? `この${others.length + 1}件を消す` : "この通知を消す"}
          onDelete={() => onDelete?.(ids)}
        >
          <NotificationListRow
            selected={selected && isAction}
            unread={unread}
            isAction={isAction && !deferred}
            title={n.title}
            subtitle={isAction && pending ? contextLine(pending) : null}
            preview={
              follow
                ? "承認すると、非公開のアルバムも見られるようになります。"
                : isAction
                  ? "必須項目を入力して提出しないと、応募は完了しません。"
                  : n.body
            }
            createdAt={n.created_at}
            href={!isAction ? safeNotificationLink(n.link) : null}
            formUrl={pending?.formUrl ?? null}
            showActionButtons={Boolean(pending) && isAction && !deferred}
            showFollowButtons={Boolean(follow)}
            onSelect={() => {
              setSelectedKey(key);
              markGroupRead(n, others);
            }}
            onDefer={
              pending
                ? () => {
                    setDeferredIds((prev) => new Set(prev).add(pending.applicationId));
                    if (!n.read_at) onMarkAsRead?.(n.id);
                  }
                : undefined
            }
            onOpen={() => markGroupRead(n, others)}
            onAcceptFollow={follow ? () => onRespondFollow?.(follow.followId, "accept") : undefined}
            onRejectFollow={follow ? () => onRespondFollow?.(follow.followId, "reject") : undefined}
          />
        </SwipeToDelete>
        {others.length > 0 ? (
          <div className="bg-white pb-2 pl-[3.6rem] pr-3">
            <button
              type="button"
              onClick={() =>
                setExpanded((prev) => {
                  const next = new Set(prev);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                })
              }
              className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-[#2E7D32]"
              aria-expanded={open}
            >
              {open ? "閉じる" : `前のお知らせ ${others.length}件`}
              <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")} strokeWidth={1.8} />
            </button>
            {open ? (
              <ul className="mt-1.5 space-y-1 border-l-2 border-[#e4ebe0] pl-3">
                {others.map((o) => (
                  <li key={o.id} className="flex items-baseline justify-between gap-2">
                    <span className={cn("min-w-0 text-[12px] leading-snug", o.read_at ? "text-[#5a6558]" : "font-semibold text-[#1a2818]")}>
                      {o.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-[#9aa396]">{formatDate(o.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <div className="min-h-screen-dvh bg-[#fafbfa]">
      {previewBanner ? (
        <div className="border-b border-[#cfe4c8] bg-[#e8f5e9] px-4 py-2 text-center text-[12px] font-medium text-[#1b5e20]">
          {previewBanner}
        </div>
      ) : null}

      <main className="mx-auto max-w-[1100px] px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-col gap-5 min-[980px]:flex-row min-[980px]:items-start min-[980px]:gap-6">
          <div className="min-w-0 flex-1 space-y-3">
            {/* 絞りこみと「すべて既読」を1行に */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {(
                  [
                    { id: "all" as const, label: "すべて", count: null as number | null },
                    { id: "unread" as const, label: "未読", count: unreadCount || null },
                    { id: "action" as const, label: "対応が必要", count: actionCount || null },
                  ] as const
                ).map((t) => {
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] transition-colors",
                        active
                          ? "border-[#2E7D32] bg-[#e8f5e9] font-semibold text-[#2E7D32]"
                          : "border-[#e0e5de] bg-white text-[#5a6558] hover:border-[#c5d0c3]"
                      )}
                    >
                      {t.label}
                      {t.count != null && t.count > 0 ? (
                        <span
                          className={cn(
                            "inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white",
                            active ? "bg-[#2E7D32]" : "bg-[#66a06a]"
                          )}
                        >
                          {t.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {unreadCount > 0 && onMarkAllAsRead ? (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  disabled={markingAll}
                  className="shrink-0 text-[12px] font-semibold text-[#2E7D32] hover:underline disabled:opacity-50"
                >
                  {markingAll ? "処理中..." : "すべて既読"}
                </button>
              ) : null}
            </div>

            {listItems.length === 0 ? (
              <div className="rounded-2xl border border-[#e4ebe0] bg-white p-10 text-center">
                <p className="text-sm font-medium text-[#1a2818]">お知らせはありません</p>
                <p className="mt-1 text-sm text-[#6b7569]">
                  イベントを探して、参加やチャットを始めましょう
                </p>
                <Link
                  href="/events"
                  className="mt-4 inline-block rounded-xl px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: GREEN }}
                >
                  イベント一覧を見る
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {sections.map((section) => (
                  <section key={section.label}>
                    <h2
                      className={cn(
                        "mb-1.5 px-1 text-[11.5px] font-bold tracking-[0.04em]",
                        section.label === "対応が必要" ? "text-[#c62828]" : "text-[#7a8576]"
                      )}
                    >
                      {section.label}
                    </h2>
                    <ul className="divide-y divide-[#eef2ec] overflow-hidden rounded-2xl border border-[#e4ebe0] bg-white">
                      {section.items.map(renderItem)}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            {/* 既読の片づけ（既読は30日で自動で消える） */}
            {onClearRead && readCount > 0 && tab !== "action" ? (
              <div className="flex flex-col items-center gap-2 pb-4 pt-2 text-center">
                {confirmClear ? (
                  <div className="w-full rounded-2xl border border-[#f0d6d6] bg-white px-4 py-3">
                    <p className="text-[12.5px] font-semibold text-[#1a2818]">
                      既読のお知らせ {readCount}件を消します。元には戻せません。
                    </p>
                    <div className="mt-2.5 flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="rounded-lg border border-[#d5ddd2] bg-white px-4 py-1.5 text-[12px] font-medium text-[#3a4638]"
                      >
                        やめる
                      </button>
                      <button
                        type="button"
                        disabled={clearingRead}
                        onClick={() => {
                          onClearRead();
                          setConfirmClear(false);
                        }}
                        className="rounded-lg bg-[#c62828] px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                      >
                        消す
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    disabled={clearingRead}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5de] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#5a6558] hover:border-[#c5d0c3] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                    {clearingRead ? "片づけています..." : "既読のお知らせを片づける"}
                  </button>
                )}
                <p className="text-[11px] text-[#9aa396]">
                  既読のお知らせは、{RETENTION_DAYS}日たつと自動で消えます
                </p>
              </div>
            ) : null}
          </div>

          <aside className="hidden w-[300px] shrink-0 min-[980px]:block">
            <div className="sticky top-20 overflow-hidden rounded-2xl border border-[#e6ebe4] bg-white shadow-[0_6px_20px_rgba(40,70,40,0.05)]">
              <div className="border-b border-[#eef2ec] px-4 py-2.5">
                <p className="text-[12px] font-semibold text-[#3a4638]">
                  対応が必要な応募
                </p>
              </div>
              {selectedPending ? (
                <div className="px-4 pb-4 pt-4">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative flex h-[72px] w-[72px] items-center justify-center">
                      <div className="absolute inset-0 rounded-full bg-[#e8f5e9]" />
                      <ClipboardList
                        className="relative h-9 w-9 text-[#2E7D32]"
                        strokeWidth={1.35}
                      />
                      <span className="absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2E7D32] text-white shadow-sm">
                        <Check className="h-3 w-3" strokeWidth={2.4} />
                      </span>
                    </div>
                    <p className="mt-3 text-[14px] font-semibold text-[#1a2818]">
                      応募フォームの入力が必要です
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#6b7569]">
                      {contextLine(selectedPending)}
                    </p>
                    <Link
                      href={selectedPending.formUrl}
                      className="mt-3 w-full rounded-xl px-4 py-2.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                      style={{ backgroundColor: GREEN }}
                    >
                      フォームを入力する
                    </Link>
                  </div>

                  {selectedPending.requiredLabels.length > 0 ? (
                    <div className="mt-4">
                      <p className="text-[11px] font-semibold text-[#5a6558]">
                        入力が必要な項目
                      </p>
                      <ul className="mt-2 space-y-2">
                        {selectedPending.requiredLabels.map((label) => (
                          <li
                            key={label}
                            className="flex items-center gap-2 text-[12px] text-[#1a2818]"
                          >
                            <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full bg-[#e8f5e9] text-[#2E7D32]">
                              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </span>
                            {label === "希望役割" ? "希望する役割" : label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#e8f5e9] px-3 py-2 text-[11px] leading-relaxed text-[#2f5a2c]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                    入力後に応募が完了します
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center px-4 pb-6 pt-6 text-center">
                  <div className="relative flex h-[88px] w-[88px] items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-[#eef5ec]" />
                    <div className="absolute inset-3 rounded-full border border-dashed border-[#c5dcc4]" />
                    <CheckCircle2
                      className="relative h-10 w-10 text-[#7aab7a]"
                      strokeWidth={1.35}
                    />
                  </div>
                  <p className="mt-4 text-[14px] font-semibold text-[#1a2818]">
                    いま対応が必要な応募はありません
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#6b7569]">
                    新しい案内が届くと、ここに表示されます
                  </p>
                  <Link
                    href="/"
                    className="mt-4 inline-flex items-center justify-center rounded-xl border border-[#d5ddd2] bg-white px-4 py-2 text-[12px] font-medium text-[#2d4a28] transition-colors hover:bg-[#f5f7f4]"
                  >
                    まちの情報を探す
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function itemKey(item: ListItem): string {
  if (item.kind === "pending") return `pending-${item.pending.applicationId}`;
  if (item.kind === "follow") return `follow-${item.follow.followId}`;
  return `n-${item.notification.id}`;
}

/**
 * スマホは左にスワイプで「消す」を出す。PC（マウス）は右上の × で消す。
 * 縦のスクロールのじゃまをしないよう、横に動かしたときだけ反応する。
 */
function SwipeToDelete({
  enabled,
  label,
  onDelete,
  children,
}: {
  enabled: boolean;
  label: string;
  onDelete: () => void;
  children: ReactNode;
}) {
  const OPEN = 84;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null } | null>(null);

  if (!enabled) return <>{children}</>;

  const close = () => setOffset(0);

  return (
    <div className="group relative overflow-hidden">
      <button
        type="button"
        onClick={onDelete}
        aria-label={label}
        tabIndex={offset < 0 ? 0 : -1}
        className="absolute inset-y-0 right-0 flex w-[84px] flex-col items-center justify-center gap-0.5 bg-[#d64545] text-[11.5px] font-bold text-white"
      >
        <Trash2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
        消す
      </button>
      <div
        className="relative bg-white"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging ? "none" : "transform 0.2s ease",
          touchAction: "pan-y",
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          drag.current = { x: t.clientX, y: t.clientY, base: offset, axis: null };
        }}
        onTouchMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const t = e.touches[0];
          const dx = t.clientX - d.x;
          const dy = t.clientY - d.y;
          if (!d.axis) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
            if (d.axis === "x") setDragging(true);
          }
          if (d.axis !== "x") return;
          setOffset(Math.max(-OPEN - 16, Math.min(0, d.base + dx)));
        }}
        onTouchEnd={() => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.axis !== "x") return;
          setDragging(false);
          setOffset((current) => (current < -OPEN / 2 ? -OPEN : 0));
        }}
        onClickCapture={(e) => {
          // 「消す」が出ているときに行を押したら、開かずに閉じるだけ
          if (offset < 0) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
      >
        {children}
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={label}
        title={label}
        className="absolute bottom-2 right-2 hidden h-7 w-7 items-center justify-center rounded-full border border-[#e0e5de] bg-white text-[#7a8576] shadow-sm hover:text-[#c62828] [@media(hover:hover)]:group-hover:flex"
      >
        <X className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}

function NotificationListRow({
  selected,
  unread,
  isAction,
  title,
  subtitle,
  preview,
  createdAt,
  href,
  formUrl,
  showActionButtons,
  showFollowButtons,
  onSelect,
  onDefer,
  onOpen,
  onAcceptFollow,
  onRejectFollow,
}: {
  selected: boolean;
  unread: boolean;
  isAction: boolean;
  title: string;
  subtitle: string | null;
  preview: string | null;
  createdAt: string;
  href?: string | null;
  formUrl?: string | null;
  showActionButtons?: boolean;
  showFollowButtons?: boolean;
  onSelect: () => void;
  onDefer?: () => void;
  onOpen?: () => void;
  onAcceptFollow?: () => void;
  onRejectFollow?: () => void;
}) {
  const { Icon, bg, color } = resolveIcon(title, isAction);

  const body = (
    <>
      <div className="flex gap-2.5">
        <div className="flex w-2.5 shrink-0 justify-center pt-2.5">
          {unread ? (
            <span className="mt-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[#2E7D32]" />
          ) : null}
        </div>

        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
            bg,
            color
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={1.6} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p
                  className={cn(
                    "text-[13px] leading-snug",
                    unread || selected ? "font-semibold text-[#1a2818]" : "font-medium text-[#2a3428]"
                  )}
                >
                  {title}
                </p>
                {isAction ? (
                  <span className="rounded-md bg-[#fdecee] px-1.5 py-0.5 text-[10px] font-semibold text-[#c62828]">
                    対応が必要
                  </span>
                ) : null}
              </div>
              {subtitle ? (
                <p className="mt-0.5 text-[11px] leading-snug text-[#6b7569]">{subtitle}</p>
              ) : null}
              {preview ? (
                <p className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-[#7a8576]">
                  {preview}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-0.5 pt-0.5 text-[#9aa396]">
              <span className="text-[10px]">{formatDate(createdAt)}</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
            </div>
          </div>

          {showFollowButtons ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRejectFollow?.();
                }}
                className="rounded-lg border border-[#d5ddd2] bg-white px-3 py-1.5 text-[11px] font-medium text-[#3a4638] transition-colors hover:bg-[#f5f7f4]"
              >
                拒否する
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onAcceptFollow?.();
                }}
                className="rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: GREEN }}
              >
                承認する
              </button>
            </div>
          ) : null}

          {showActionButtons && formUrl ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDefer?.();
                }}
                className="rounded-lg border border-[#d5ddd2] bg-white px-3 py-1.5 text-[11px] font-medium text-[#3a4638] transition-colors hover:bg-[#f5f7f4]"
              >
                後で入力する
              </button>
              <Link
                href={formUrl}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen?.();
                }}
                className="rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: GREEN }}
              >
                フォームを入力する
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );

  const className = cn(
    "block w-full px-2.5 py-3 text-left transition-colors sm:px-3",
    selected || (isAction && showActionButtons)
      ? "bg-[#f1f8f1]"
      : "bg-white hover:bg-[#fafcf9]"
  );

  if (href && !showActionButtons && !showFollowButtons) {
    return (
      <Link
        href={href}
        onClick={() => {
          onSelect();
          onOpen?.();
        }}
        className={className}
      >
        {body}
      </Link>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(className, "cursor-pointer")}
    >
      {body}
    </div>
  );
}
