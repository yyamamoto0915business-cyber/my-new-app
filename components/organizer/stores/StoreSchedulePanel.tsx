"use client";

import { findPrefecture } from "@/lib/area-digest";
import { PREFECTURES } from "@/lib/prefectures";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Loader2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { KitActions, KitChoice, KitLabel, KitMore, KitSheet, kitInputCls } from "@/components/organizer/stores/store-form-kit";
import { cn } from "@/lib/utils";
import {
  STORE_SCHEDULE_STATUS_LABEL,
  formatStoreDateJa,
  type StoreScheduleRecord,
  type StoreScheduleStatus,
} from "@/lib/stores/types";

type Props = {
  storeId: string;
  schedules: StoreScheduleRecord[];
  onSchedulesChange: (schedules: StoreScheduleRecord[]) => void;
  /** 増えたら「出店予定を足す」をすぐ開く（上の「出店予定を足す」から） */
  createSignal?: number;
};

type Mode = "list" | "create" | "edit";

function statusClass(status: StoreScheduleStatus): string {
  switch (status) {
    case "scheduled":
      return "bg-[#E8F5EC] text-[#2D7A4F]";
    case "adjusting":
      return "bg-[#FFF1E6] text-[#C45C12]";
    case "cancelled":
      return "bg-[#F0F0F0] text-[#6B6B6B]";
  }
}

function formatTimeRange(start: string | null, end: string | null): string {
  if (!start && !end) return "—";
  if (start && end) return `${start}～${end}`;
  return start || end || "—";
}

function ScheduleEditForm({
  storeId,
  initial,
  last = null,
  onCancel,
  onSaved,
}: {
  storeId: string;
  initial: StoreScheduleRecord | null;
  /** 前回の出店予定（「前回と同じ場所で」に使う） */
  last?: StoreScheduleRecord | null;
  onCancel: () => void;
  onSaved: (s: StoreScheduleRecord) => void;
}) {
  const isEdit = Boolean(initial);
  const [eventDate, setEventDate] = useState(initial?.eventDate ?? "");
  const [eventName, setEventName] = useState(initial?.eventName ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [startTime, setStartTime] = useState(initial?.startTime ?? "");
  const [endTime, setEndTime] = useState(initial?.endTime ?? "");
  const [stallArea, setStallArea] = useState(initial?.stallArea ?? "");
  const [prefecture, setPrefecture] = useState(initial?.prefecture ?? last?.prefecture ?? "");
  const current: StoreScheduleStatus = initial?.status ?? "scheduled";
  const [customDate, setCustomDate] = useState(() => Boolean(initial?.eventDate) && !dateChoiceOf(initial!.eventDate).startsWith("d:"));
  const [customTime, setCustomTime] = useState(() => Boolean(initial?.startTime || initial?.endTime) && timeChoiceOf(initial?.startTime ?? "", initial?.endTime ?? "") === "custom");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateOptions = quickDates();
  const dateChoice = customDate ? "custom" : eventDate ? dateChoiceOf(eventDate) : "";
  const timeChoice = customTime ? "custom" : timeChoiceOf(startTime, endTime);

  async function save(status: StoreScheduleStatus) {
    if (!eventDate) {
      setError("出る日を選んでください");
      return;
    }
    if (!eventName.trim()) {
      setError("どこに出るか（イベント名・場所）を入れてください");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = isEdit ? `/api/organizer/stores/${storeId}/schedules/${initial!.id}` : `/api/organizer/stores/${storeId}/schedules`;
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventDate,
          eventName: eventName.trim(),
          location: location.trim() || null,
          startTime: startTime || null,
          endTime: endTime || null,
          stallArea: stallArea.trim() || null,
          // 選んでいなければ、場所の文字から都道府県を読み取る
          prefecture: prefecture || findPrefecture(location, eventName) || null,
          status,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "保存できませんでした");
        return;
      }
      onSaved(json as StoreScheduleRecord);
    } catch {
      setError("通信できませんでした。もう一度お試しください");
    } finally {
      setSaving(false);
    }
  }

  const dirty = !isEdit && Boolean(eventDate || eventName || location || startTime || endTime || stallArea);
  const cancel = () => {
    if (dirty && !window.confirm("書きかけの内容は消えます。閉じますか？")) return;
    onCancel();
  };
  const primary = isEdit ? { label: "保存する", status: current } : { label: "追加する", status: "scheduled" as const };
  const secondary = !isEdit
    ? [{ label: "まだ調整中として保存", onClick: () => void save("adjusting") }]
    : current === "cancelled"
      ? [{ label: "出店予定に戻す", onClick: () => void save("scheduled") }]
      : [
          ...(current === "adjusting" ? [{ label: "出店が決まった", onClick: () => void save("scheduled") }] : [{ label: "調整中にする", onClick: () => void save("adjusting") }]),
          { label: "中止にする", onClick: () => void save("cancelled") },
        ];

  return (
    <KitSheet
      title={isEdit ? "出店予定を直す" : "出店予定を足す"}
      onClose={onCancel}
      onSubmit={() => void save(primary.status)}
      dirty={dirty}
      footer={
        <>
          {error ? (
            <p className="mb-2 rounded-[10px] bg-red-50 px-3 py-2 text-[12.5px] text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <KitActions saving={saving} primaryLabel={primary.label} onCancel={cancel} secondary={secondary} />
        </>
      }
    >
      {!isEdit && last ? (
        <button
          type="button"
          onClick={() => {
            setEventName(last.eventName);
            setLocation(last.location ?? "");
            setStallArea(last.stallArea ?? "");
            setPrefecture(last.prefecture ?? "");
            setStartTime(last.startTime ?? "");
            setEndTime(last.endTime ?? "");
            setCustomTime(timeChoiceOf(last.startTime ?? "", last.endTime ?? "") === "custom");
          }}
          className="flex w-full items-center gap-2 rounded-[14px] border border-[#cfe0d4] bg-[#f3f9f5] px-3.5 py-2.5 text-left"
        >
          <RotateCcw className="size-4 shrink-0 text-[#2f6b47]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-[#173f2c]">前回と同じ場所・時間にする</span>
            <span className="block truncate text-[11.5px] text-[#5f6d64]">
              {last.eventName}
              {last.startTime ? `・${last.startTime.slice(0, 5)}〜${(last.endTime ?? "").slice(0, 5)}` : ""}
            </span>
          </span>
        </button>
      ) : null}

      <div>
        <KitLabel required>出る日</KitLabel>
        <KitChoice
          value={dateChoice}
          options={[...dateOptions.map((d) => ({ id: `d:${d.ymd}`, label: d.label })), { id: "custom", label: "日付を選ぶ" }]}
          onChange={(id) => {
            if (id === "custom") {
              setCustomDate(true);
              return;
            }
            setCustomDate(false);
            setEventDate(id.slice(2));
          }}
        />
        {dateChoice === "custom" ? (
          <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={cn(kitInputCls, "mt-2 max-w-[240px]")} />
        ) : eventDate ? (
          <p className="mt-1.5 text-[11.5px] text-[#8a968c]">{longDate(eventDate)}</p>
        ) : null}
      </div>

      <label className="block">
        <KitLabel required>どこに出る？</KitLabel>
        <input value={eventName} onChange={(e) => setEventName(e.target.value)} maxLength={120} placeholder="例：まちフェス2026・代々木公園" className={kitInputCls} />
      </label>

      <label className="block">
        <KitLabel>都道府県</KitLabel>
        <select
          value={prefecture}
          onChange={(e) => setPrefecture(e.target.value)}
          className={cn(kitInputCls, "max-w-[240px]")}
        >
          <option value="">{findPrefecture(location, eventName) ? `${findPrefecture(location, eventName)}（場所から）` : "選ぶ"}</option>
          {PREFECTURES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-[11.5px] text-[#8a968c]">前日の夕方に、この地域の人へお知らせが届きます（施設名は出さなくて大丈夫です）</p>
      </label>

      <div>
        <KitLabel>時間</KitLabel>
        <KitChoice
          value={timeChoice}
          options={[...TIME_PRESETS.map((t) => ({ id: t.id, label: t.label })), { id: "custom", label: "時間を選ぶ" }]}
          onChange={(id) => {
            if (id === "custom") {
              setCustomTime(true);
              return;
            }
            setCustomTime(false);
            const t = TIME_PRESETS.find((x) => x.id === id);
            setStartTime(t?.start ?? "");
            setEndTime(t?.end ?? "");
          }}
        />
        {timeChoice === "custom" ? (
          <div className="mt-2 flex max-w-[320px] items-center gap-2">
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={kitInputCls} aria-label="始まる時間" />
            <span className="text-[#8a968c]">〜</span>
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={kitInputCls} aria-label="終わる時間" />
          </div>
        ) : null}
      </div>

      <KitMore summary={[location ? "場所の詳細あり" : null, stallArea ? `区画 ${stallArea}` : null].filter(Boolean).join("・") || "住所・区画など"} defaultOpen={Boolean(location || stallArea)}>
        <label className="block">
          <KitLabel>場所の詳細・住所</KitLabel>
          <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} placeholder="例：代々木公園 けやき並木" className={kitInputCls} />
        </label>
        <label className="block">
          <KitLabel>出店エリア・区画</KitLabel>
          <input value={stallArea} onChange={(e) => setStallArea(e.target.value)} maxLength={80} placeholder="例：A区画・キッチンカーゾーン" className={kitInputCls} />
        </label>
      </KitMore>
    </KitSheet>
  );
}

/* ---------- 日付・時間のボタン ---------- */

const TIME_PRESETS = [
  { id: "t1", label: "11:00〜15:00", start: "11:00", end: "15:00" },
  { id: "t2", label: "11:00〜19:00", start: "11:00", end: "19:00" },
  { id: "t3", label: "17:00〜21:00", start: "17:00", end: "21:00" },
];

function timeChoiceOf(start: string, end: string): string {
  const s = start.slice(0, 5);
  const e = end.slice(0, 5);
  if (!s && !e) return "";
  return TIME_PRESETS.find((t) => t.start === s && t.end === e)?.id ?? "custom";
}

function ymdJst(d: Date): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 今日・明日・今度の土曜・今度の日曜 */
function quickDates(): { ymd: string; label: string }[] {
  const now = new Date();
  const today = ymdJst(now);
  const add = (n: number) => ymdJst(new Date(now.getTime() + n * 86400_000));
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const toSat = (6 - dow + 7) % 7;
  const out = [
    { ymd: today, label: "今日" },
    { ymd: add(1), label: "明日" },
  ];
  const sat = add(toSat);
  const sun = add(toSat + 1);
  if (!out.some((o) => o.ymd === sat)) out.push({ ymd: sat, label: `土曜 ${Number(sat.slice(5, 7))}/${Number(sat.slice(8, 10))}` });
  if (!out.some((o) => o.ymd === sun)) out.push({ ymd: sun, label: `日曜 ${Number(sun.slice(5, 7))}/${Number(sun.slice(8, 10))}` });
  return out;
}

function dateChoiceOf(ymd: string): string {
  return quickDates().some((d) => d.ymd === ymd) ? `d:${ymd}` : "custom";
}

function longDate(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${"日月火水木金土"[d.getUTCDay()]}）`;
}

/** 出店予定のカードの日付（「16」と「12月・水」） */
function scheduleDayParts(iso: string): { day: string; week: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return { day: "—", week: "" };
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const w = "日月火水木金土"[d.getDay()];
  return { day: String(Number(m[3])), week: `${Number(m[2])}月・${w}` };
}

export function StoreSchedulePanel({
  storeId,
  schedules,
  onSchedulesChange,
  createSignal = 0,
}: Props) {
  const [mode, setMode] = useState<Mode>(createSignal > 0 ? "create" : "list");
  useEffect(() => {
    if (createSignal > 0) setMode("create");
  }, [createSignal]);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** いちばん最近の出店予定（「前回と同じ場所で」に使う） */
  const lastSchedule = useMemo(
    () => [...schedules].sort((a, b) => b.eventDate.localeCompare(a.eventDate))[0] ?? null,
    [schedules],
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [monthKey, setMonthKey] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const editing = useMemo(
    () =>
      editingId ? (schedules.find((s) => s.id === editingId) ?? null) : null,
    [editingId, schedules],
  );

  const filtered = useMemo(() => {
    return schedules.filter((s) => s.eventDate.startsWith(monthKey));
  }, [schedules, monthKey]);

  const monthLabel = useMemo(() => {
    const [y, m] = monthKey.split("-");
    return `${y}年${Number(m)}月`;
  }, [monthKey]);

  function shiftMonth(delta: number) {
    const [y, m] = monthKey.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonthKey(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    );
  }

  useEffect(() => {
    if (schedules.length === 0) return;
    const hasCurrent = schedules.some((s) => s.eventDate.startsWith(monthKey));
    if (!hasCurrent) {
      const first = schedules[0]?.eventDate?.slice(0, 7);
      if (first) setMonthKey(first);
    }
    // 初回のみ寄せる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  async function handleDelete(id: string) {
    if (!window.confirm("この出店スケジュールを削除しますか？")) return;
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/organizer/stores/${storeId}/schedules/${id}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        onSchedulesChange(schedules.filter((s) => s.id !== id));
        if (editingId === id) {
          setMode("list");
          setEditingId(null);
        }
      }
    } finally {
      setDeletingId(null);
    }
  }

  if (mode === "create" || (mode === "edit" && editing)) {
    return (
      <section
        className="org-store-mgmt__panel"
        aria-labelledby="store-schedule-form-heading"
      >
        <h2 id="store-schedule-form-heading" className="sr-only">
          出店スケジュール編集
        </h2>
        <ScheduleEditForm
          storeId={storeId}
          initial={mode === "edit" ? editing : null}
          last={lastSchedule}
          onCancel={() => {
            setMode("list");
            setEditingId(null);
          }}
          onSaved={(saved) => {
            if (mode === "edit") {
              onSchedulesChange(
                schedules
                  .map((s) => (s.id === saved.id ? saved : s))
                  .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
              );
            } else {
              onSchedulesChange(
                [...schedules.filter((s) => s.id !== saved.id), saved].sort(
                  (a, b) => a.eventDate.localeCompare(b.eventDate),
                ),
              );
            }
            setMode("list");
            setEditingId(null);
          }}
        />
      </section>
    );
  }

  return (
    <section
      className="org-store-mgmt__panel"
      aria-labelledby="store-schedule-heading"
    >
      <div className="org-store-mgmt__panel-head">
        <div className="org-store-mgmt__panel-heading">
          <h2 id="store-schedule-heading" className="org-store-mgmt__panel-title">
            出店スケジュール
          </h2>
          <p className="org-store-mgmt__panel-desc">
            イベントやマルシェへの出店予定を登録できます。
          </p>
        </div>
        <button
          type="button"
          className="org-store-mgmt__create-btn"
          onClick={() => {
            setMode("create");
            setEditingId(null);
          }}
        >
          <Plus className="size-3.5" strokeWidth={2.6} aria-hidden />
          出店スケジュールを追加
        </button>
      </div>

      <div className="org-store-mgmt__schedule-toolbar">
        <div className="org-store-mgmt__schedule-month">
          <button
            type="button"
            className="org-store-mgmt__schedule-month-btn"
            onClick={() => shiftMonth(-1)}
            aria-label="前の月"
          >
            ‹
          </button>
          <span>
            <CalendarDays className="size-3.5" strokeWidth={2.2} aria-hidden />
            {monthLabel}
          </span>
          <button
            type="button"
            className="org-store-mgmt__schedule-month-btn"
            onClick={() => shiftMonth(1)}
            aria-label="次の月"
          >
            ›
          </button>
        </div>
        <p className="org-store-mgmt__schedule-count">
          {filtered.length}件
          {schedules.length !== filtered.length
            ? `（全${schedules.length}件）`
            : ""}
        </p>
      </div>

      <div className="org-store-mgmt__table-wrap org-store-mgmt__schedule-table-wrap">
        <table className="org-store-mgmt__table">
          <thead>
            <tr>
              <th>日付</th>
              <th>イベント／場所</th>
              <th>時間</th>
              <th>出店エリア</th>
              <th>ステータス</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap">
                  {formatStoreDateJa(s.eventDate)}
                </td>
                <td>
                  <div className="font-medium text-[#2a2a2a]">{s.eventName}</div>
                  {s.location ? (
                    <div className="mt-0.5 text-[12px] text-[#6b6b6b]">
                      {s.location}
                    </div>
                  ) : null}
                </td>
                <td className="whitespace-nowrap">
                  {formatTimeRange(s.startTime, s.endTime)}
                </td>
                <td>{s.stallArea || "—"}</td>
                <td>
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      statusClass(s.status),
                    )}
                  >
                    {STORE_SCHEDULE_STATUS_LABEL[s.status]}
                  </span>
                </td>
                <td>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="org-store-mgmt__icon-action"
                      aria-label="編集"
                      onClick={() => {
                        setEditingId(s.id);
                        setMode("edit");
                      }}
                    >
                      <Pencil className="size-3.5" strokeWidth={2.2} />
                    </button>
                    <button
                      type="button"
                      className="org-store-mgmt__icon-action"
                      aria-label="削除"
                      disabled={deletingId === s.id}
                      onClick={() => void handleDelete(s.id)}
                    >
                      {deletingId === s.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="org-store-mgmt__empty-cell">
                  この月の出店予定はありません
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* モバイルカード */}
      <ul className="org-store-mgmt__schedule-cards">
        {filtered.map((s) => (
          <li key={s.id} className="org-store-mgmt__schedule-card">
            {/* 押すと編集。日付のかたまり｜名前と「場所・時間」の2行 */}
            <button
              type="button"
              className="org-store-mgmt__schedule-card-main"
              onClick={() => {
                setEditingId(s.id);
                setMode("edit");
              }}
              aria-label={`${s.eventName}を編集`}
            >
              <span className="org-store-mgmt__schedule-card-day" aria-hidden>
                <b>{scheduleDayParts(s.eventDate).day}</b>
                <small>{scheduleDayParts(s.eventDate).week}</small>
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="org-store-mgmt__schedule-card-title">{s.eventName}</span>
                <span className="org-store-mgmt__schedule-card-meta">
                  {[s.location, formatTimeRange(s.startTime, s.endTime), s.stallArea].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
            <div className="org-store-mgmt__schedule-card-side">
              <span
                className={cn(
                  "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  statusClass(s.status),
                )}
              >
                {STORE_SCHEDULE_STATUS_LABEL[s.status]}
              </span>
              <button
                type="button"
                className="org-store-mgmt__schedule-card-del"
                disabled={deletingId === s.id}
                onClick={() => void handleDelete(s.id)}
                aria-label={`${s.eventName}を削除`}
              >
                {deletingId === s.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
              </button>
            </div>
          </li>
        ))}
        {filtered.length === 0 ? (
          <li className="org-store-mgmt__empty-cell py-6 text-center">
            この月の出店予定はありません。「出店スケジュールを追加」から登録できます。
          </li>
        ) : null}
      </ul>
    </section>
  );
}
