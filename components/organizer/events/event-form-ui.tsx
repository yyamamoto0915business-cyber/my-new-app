"use client";

import { useEffect, useState } from "react";
import { DraftSaveHint } from "@/components/organizer/events/DraftSaveButtonWithHint";
import { EVENT_TAGS } from "@/lib/db/types";
import { isOnlineCapableFormat, needsVenueFields, normalizeEventFormat } from "@/lib/event-online";
import { getCitiesForPrefecture } from "@/lib/cities-by-prefecture";
import {
  REGIONS,
  getPrefecturesForRegion,
  getRegionIdForPrefecture,
  type RegionId,
} from "@/lib/prefectures";

export type EventFormStep = 1 | 2 | 3 | 4;

export const eventFormInp =
  "box-border block w-full max-w-full min-w-0 rounded-[10px] border border-[#e8e6e0] bg-[#fafaf8] px-[14px] py-[10px] min-[1100px]:py-2 text-[16px] min-[1100px]:text-[13px] text-[#1a1a1a] outline-none transition focus:border-[#173f2c] focus:bg-white";
export const eventFormInpErr = "!border-[#E8708A]";
export const eventFormInpSm =
  "box-border block w-full max-w-full min-w-0 rounded-[9px] border border-[#e8e6e0] bg-[#fafaf8] px-3 py-2 text-[16px] min-[1100px]:text-[13px] text-[#1a1a1a] outline-none transition focus:border-[#173f2c] focus:bg-white";
export const eventFormFieldSubLbl = "mb-1.5 text-[11px] text-[#888]";
export const eventFormDateTimeStack = "min-w-0 space-y-3";
export const eventFormDateTimeRow =
  "grid min-w-0 grid-cols-2 gap-3 [&>*]:min-w-0";
export const eventFormStackedFields = "min-w-0 space-y-3.5";
export const eventFormFieldM = "mb-2 min-w-0 min-[1100px]:mb-2.5";
export const eventFormPcSectionHead =
  "hidden min-[1100px]:block mb-2.5 pb-2 border-b border-[#e8e6e0]";
export const eventFormPcSectionTitle = "text-[14px] font-semibold text-[#173f2c] mb-0.5";
export const eventFormPcSectionSub = "text-[11.5px] text-[#5c5a54]";
export const eventFormPcFieldStack = "hidden min-[1100px]:block space-y-2";

export function EventFormLabel({
  label,
  required,
  opt,
}: {
  label: string;
  required?: boolean;
  opt?: string;
}) {
  return (
    <div className="mb-1 flex items-center gap-[6px] text-[12.5px] font-[500] max-[1099px]:mt-1 max-[1099px]:text-[13px] max-[1099px]:font-semibold max-[1099px]:text-[#1f2a24]">
      {label}
      {required && (
        <span className="text-[10px] font-[600] text-[#c8a84b] max-[1099px]:rounded-full max-[1099px]:bg-[#fbf3e1] max-[1099px]:px-1.5 max-[1099px]:py-px max-[1099px]:font-bold max-[1099px]:text-[#a3812f]">必須</span>
      )}
      {opt && <span className="text-[10px] text-[#888] max-[1099px]:font-medium max-[1099px]:text-[#9aa29c]">{opt}</span>}
    </div>
  );
}

export function EventFormHint({ text }: { text: string }) {
  return <p className="mt-[4px] text-[11px] leading-[1.5] text-[#888]">{text}</p>;
}

export function EventFormError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-[4px] text-[11px] text-[#E8708A]">{msg}</p>;
}

/** 地方 → 都道府県 → 市区町村（任意） */
export function EventFormVenueRegionFields({
  prefecture,
  city,
  selectClassName,
  showCity = true,
  dense = false,
  onPrefectureChange,
  onCityChange,
  onClearPrefectureAndCity,
}: {
  prefecture: string;
  city: string;
  selectClassName: string;
  showCity?: boolean;
  /** PC: 地方と都道府県を横並び */
  dense?: boolean;
  onPrefectureChange: (value: string) => void;
  onCityChange: (value: string) => void;
  onClearPrefectureAndCity: () => void;
}) {
  const derivedRegion = getRegionIdForPrefecture(prefecture);
  const [regionId, setRegionId] = useState<RegionId | "">(derivedRegion);

  useEffect(() => {
    if (derivedRegion) setRegionId(derivedRegion);
  }, [derivedRegion]);

  const prefectures = getPrefecturesForRegion(regionId);
  const cities = getCitiesForPrefecture(prefecture);
  const showCitySelect = showCity && prefecture && cities.length > 0;

  return (
    <div className={dense ? "space-y-1.5" : "space-y-3.5"}>
      <div
        className={
          dense ? "grid grid-cols-2 gap-1.5" : "grid grid-cols-2 gap-3"
        }
      >
        <div>
          <EventFormLabel label="地域" required />
          <select
            value={regionId}
            onChange={(e) => {
              const next = e.target.value as RegionId | "";
              setRegionId(next);
              onClearPrefectureAndCity();
            }}
            className={selectClassName}
            aria-label="地域"
          >
            <option value="">地域を選ぶ</option>
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <EventFormLabel label="都道府県" required />
          <select
            name="prefecture"
            value={prefecture}
            disabled={!regionId}
            onChange={(e) => onPrefectureChange(e.target.value)}
            className={selectClassName}
            aria-label="都道府県"
          >
            <option value="">
              {regionId ? "選ぶ" : "先に地域を"}
            </option>
            {prefectures.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>
      {showCitySelect && (
        <div>
          <EventFormLabel label="市区町村" opt="任意" />
          <select
            name="city"
            value={city}
            onChange={(e) => onCityChange(e.target.value)}
            className={selectClassName}
            aria-label="市区町村"
          >
            <option value="">市区町村を選ぶ</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function EventFormCard({
  title,
  icon,
  sub,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-1.5 min-w-0 overflow-hidden rounded-[16px] border border-[#e6e2d6] bg-white p-4 shadow-[0_1px_4px_rgba(23,63,44,0.05)] min-[1100px]:mb-2 min-[1100px]:rounded-[10px] min-[1100px]:p-3 min-[1100px]:shadow-none">
      <div className="mb-2 flex items-center gap-1.5 text-[15px] font-bold text-[#173f2c] min-[1100px]:mb-0.5 min-[1100px]:text-[13px] min-[1100px]:font-[600] min-[1100px]:text-inherit">
        {icon}
        {title}
      </div>
      {sub && (
        <p className="mb-1.5 text-[11px] text-[#888]">{sub}</p>
      )}
      {children}
    </div>
  );
}

function EventFormTagPill({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-[5px] rounded-full border px-[12px] py-[6px] text-[12px] transition min-[1100px]:px-2.5 min-[1100px]:py-1 min-[1100px]:text-[11.5px]"
      style={{
        background: on ? "#eef5f0" : "#fff",
        borderColor: on ? "#173f2c" : "#e8e6e0",
        color: on ? "#173f2c" : "#1a1a1a",
      }}
    >
      <div
        className="flex h-[12px] w-[12px] shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
        style={{
          borderColor: on ? "#173f2c" : "#888",
          background: on ? "#173f2c" : "transparent",
          opacity: on ? 1 : 0.5,
        }}
      >
        {on && (
          <svg
            width="8"
            height="8"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </div>
      {label}
    </button>
  );
}

export function EventFormTagSelector({
  selected,
  onChange,
  childFriendly,
  onChildFriendlyChange,
  englishGuideAvailable,
  onEnglishGuideAvailableChange,
}: {
  selected: string[];
  onChange: (tags: string[]) => void;
  childFriendly?: boolean;
  onChildFriendlyChange?: (value: boolean) => void;
  englishGuideAvailable?: boolean;
  onEnglishGuideAvailableChange?: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap gap-[6px] min-[1100px]:gap-1.5">
      {EVENT_TAGS.map((tag) => {
        // 「英語対応」のタグと「英語の案内あり」は同じ意味なので、1つのボタンでそろえて切りかえる
        const linkedEnglish = tag.id === "english" && onEnglishGuideAvailableChange != null;
        const on = selected.includes(tag.id) || (linkedEnglish && Boolean(englishGuideAvailable));
        return (
          <EventFormTagPill
            key={tag.id}
            label={tag.label}
            on={on}
            onToggle={() => {
              onChange(on ? selected.filter((t) => t !== tag.id) : [...selected, tag.id]);
              if (linkedEnglish) onEnglishGuideAvailableChange(!on);
            }}
          />
        );
      })}
      {onChildFriendlyChange != null && (
        <EventFormTagPill
          label="子連れOK"
          on={Boolean(childFriendly)}
          onToggle={() => onChildFriendlyChange(!childFriendly)}
        />
      )}
    </div>
  );
}

export function EventFormStepIndicator({
  current,
  onGo,
}: {
  current: EventFormStep;
  onGo: (s: EventFormStep) => void;
}) {
  const steps: Array<{ n: EventFormStep; label: string; isCheck?: boolean }> = [
    { n: 1, label: "基本情報" },
    { n: 2, label: "開催情報" },
    { n: 3, label: "詳細情報" },
    { n: 4, label: "確認", isCheck: true },
  ];

  return (
    <div className="flex min-w-0 flex-1 items-center gap-0">
      {steps.map(({ n, label, isCheck }, i) => {
        const isDone = current > n;
        const isActive = current === n;
        const isUpcoming = !isDone && !isActive;

        // 済んだ所は淡い緑に緑のチェック、いまの所は深い緑に金の縁、まだの所は白（色を減らして落ち着かせる）
        const circleClass = isDone
          ? "border-transparent bg-[#e3ede6] text-[#173f2c]"
          : isActive
            ? "border-transparent bg-[#173f2c] text-[#f6ebc8] shadow-[0_0_0_3px_#efe2bb]"
            : "border-[#d8d4cc] bg-white text-[#9aa29c]";

        const labelClass = isDone
          ? "font-semibold text-[#3f6250]"
          : isActive
            ? "font-bold text-[#173f2c]"
            : "font-medium text-[#9aa29c]";

        return (
          // 最後（確認）は線がないので広げない。広げると右に空きができて、全体が左に寄って見えた
          <div key={n} className={i < steps.length - 1 ? "flex min-w-0 flex-1 items-center" : "flex shrink-0 items-center"}>
            <button
              type="button"
              onClick={() => onGo(n)}
              className={[
                "flex shrink-0 cursor-pointer items-center gap-[3px] rounded-full transition-colors min-[1100px]:gap-2 min-[1100px]:px-2 min-[1100px]:py-1",
                isActive ? "min-[1100px]:bg-[#eef5f0]" : "hover:bg-[#f5f4f0]",
                "flex-col min-[1100px]:flex-row",
              ].join(" ")}
            >
              <div
                className={[
                  "flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-all",
                  "min-[1100px]:h-[28px] min-[1100px]:w-[28px] min-[1100px]:text-[12px]",
                  circleClass,
                ].join(" ")}
              >
                {isDone ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : isCheck && isUpcoming ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="9 11 12 14 22 4" />
                  </svg>
                ) : (
                  n
                )}
              </div>
              <span
                className={`hidden whitespace-nowrap text-[12px] min-[1100px]:inline ${labelClass}`}
              >
                {label}
              </span>
              <span
                className={`max-w-[4.5rem] truncate whitespace-nowrap text-[11px] leading-tight min-[1100px]:hidden ${labelClass}`}
              >
                {label}
              </span>
            </button>
            {i < steps.length - 1 && (
              <div
                className={[
                  "mx-1 h-[2px] flex-1 min-[1100px]:mx-3 min-[1100px]:h-[2px]",
                  current > n ? "bg-[#c9a54e]" : "bg-[#e6e2d6]",
                ].join(" ")}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function EventFormPcStepIndicator({
  current,
  onGo,
  finalLabel = "確認・公開",
}: {
  current: EventFormStep;
  onGo: (s: EventFormStep) => void;
  finalLabel?: string;
}) {
  const steps: Array<{ n: EventFormStep; label: string; isCheck?: boolean }> = [
    { n: 1, label: "基本情報" },
    { n: 2, label: "開催情報" },
    { n: 3, label: "詳細情報" },
    { n: 4, label: finalLabel, isCheck: true },
  ];

  return (
    <nav
      aria-label="フォームステップ"
      className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-1 gap-y-1"
    >
      {steps.map(({ n, label, isCheck }, i) => {
        const isDone = current > n;
        const isActive = current === n;
        const isUpcoming = !isDone && !isActive;

        const circleClass = isDone
          ? "border-transparent bg-[#2f7d4e] text-white"
          : isActive
            ? "border-transparent bg-[#173f2c] text-white shadow-[0_0_0_3px_rgba(23,63,44,0.16)]"
            : "border-[#c8c4bc] bg-white text-[#5c5a54]";

        const labelClass = isDone
          ? "font-semibold text-[#3d8a24]"
          : isActive
            ? "font-semibold text-[#173f2c]"
            : "font-medium text-[#5c5a54]";

        return (
          <div key={n} className="flex items-center gap-2">
            {i > 0 && (
              <div
                aria-hidden
                className={[
                  "h-0.5 w-6 shrink-0 rounded-full sm:w-8 max-[1439px]:!w-3",
                  current > n - 1 ? "bg-[#2f7d4e]" : "bg-[#d8d4cc]",
                ].join(" ")}
              />
            )}
            <button
              type="button"
              onClick={() => onGo(n)}
              className={[
                "flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-2 py-0.5 transition-colors",
                isActive ? "bg-[#eef5f0]" : "hover:bg-[#f5f4f0]",
              ].join(" ")}
            >
              <div
                className={[
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold",
                  circleClass,
                ].join(" ")}
              >
                {isDone ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : isCheck && isUpcoming ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="9 11 12 14 22 4" />
                  </svg>
                ) : (
                  n
                )}
              </div>
              <span className={`whitespace-nowrap text-[12px] ${labelClass}`}>
                {label}
              </span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}

export function EventFormSidePanel({
  form,
  currentStep,
  onNext,
  onPrev,
  nextLabel,
  footerNote,
  hideNav = false,
  focusCurrentStep = false,
}: {
  form: {
    title: string;
    description: string;
    organizerName?: string;
    date: string;
    startTime: string;
    location: string;
    price: number;
    eventFormat?: "onsite" | "online" | "hybrid";
    onlineService?: string | null;
    onlineJoinUrl?: string | null;
    rainPolicy?: string;
    prefecture?: string;
    address?: string;
  };
  currentStep: EventFormStep;
  onNext: () => void;
  onPrev: () => void;
  nextLabel: string;
  footerNote?: React.ReactNode;
  /** 戻る・次へを上の帯に置いたとき：下のボタンを出さない */
  hideNav?: boolean;
  /** 今の手順の項目だけを並べ、ほかの手順は「開催情報 1/4」の1行にまとめる */
  focusCurrentStep?: boolean;
}) {
  const format = normalizeEventFormat(form.eventFormat);
  const showVenue = needsVenueFields(format);
  const showOnline = isOnlineCapableFormat(format);

  const step1 = [
    { key: "イベント名", done: !!form.title.trim() },
    { key: "概要", done: !!form.description.trim() },
    { key: "主催者名", done: !!form.organizerName?.trim() },
  ];
  const step2 = [
    { key: "開催日時", done: !!form.date && !!form.startTime },
    ...(showVenue
      ? [
          { key: "開催場所", done: !!form.location.trim() },
          { key: "都道府県", done: !!form.prefecture?.trim() },
          { key: "住所", done: !!form.address?.trim() },
        ]
      : []),
    ...(showOnline
      ? [
          {
            key: "オンライン設定",
            done: !!form.onlineService && !!form.onlineJoinUrl?.trim(),
          },
        ]
      : []),
    { key: "参加費", done: true },
    ...(showVenue ? [{ key: "雨天時対応", done: true }] : []),
  ];
  const prog = [...step1, ...step2];
  const groups = [
    { step: 1 as EventFormStep, label: "基本情報", items: step1 },
    { step: 2 as EventFormStep, label: "開催情報", items: step2 },
  ];
  const shownItems = focusCurrentStep
    ? groups.find((g) => g.step === currentStep)?.items ?? []
    : prog;
  const otherGroups = focusCurrentStep ? groups.filter((g) => g.step !== currentStep) : [];
  const filled = prog.filter((p) => p.done).length;
  const pct = Math.round((filled / prog.length) * 100);

  return (
    <aside className="hidden min-[1100px]:flex w-[240px] shrink-0 flex-col border-l border-[#e8e6e0] bg-[#fafaf8] min-[1100px]:min-h-0">
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        <div className="rounded-[10px] border border-[#e8e6e0] bg-white p-2.5 shadow-sm">
          <div className="mb-2 flex items-center text-[12px] font-semibold text-[#1a1a1a]">
            入力の進捗
            <span className="ml-auto tabular-nums text-[#173f2c]">
              {filled}/{prog.length}
            </span>
          </div>
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-[#f0eeea]">
            <div
              className="h-full rounded-full bg-[#2f7d4e] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <ul className="space-y-0.5">
            {focusCurrentStep && shownItems.length === 0 ? (
              <li className="px-1 py-0.5 text-[11.5px] leading-[1.5] text-[#6a7568]">
                この手順は、すべて任意です。必要なところだけ入れてください。
              </li>
            ) : null}
            {shownItems.map(({ key, done }) => (
              <li
                key={key}
                className="flex items-center gap-2 rounded-[6px] px-1 py-0.5"
              >
                <div
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                  style={{ background: done ? "#2f7d4e" : "#E8708A" }}
                  aria-hidden
                >
                  {done ? "✓" : "!"}
                </div>
                <span className="flex-1 text-[12px] text-[#1a1a1a]">{key}</span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: done ? "#3a7a10" : "#c45a6a" }}
                >
                  {done ? "完了" : "未入力"}
                </span>
              </li>
            ))}
          </ul>
          {otherGroups.length > 0 ? (
            <ul className="mt-2 space-y-0.5 border-t border-[#f0eeea] pt-2">
              {otherGroups.map((g) => {
                const n = g.items.filter((i) => i.done).length;
                const all = n === g.items.length;
                return (
                  <li key={g.step} className="flex items-center gap-2 px-1 py-0.5 text-[11.5px] text-[#6a7568]">
                    <span className="flex-1">{g.label}</span>
                    <span className={all ? "font-semibold text-[#3a7a10]" : "tabular-nums"}>
                      {all ? "完了" : `${n}/${g.items.length}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="mt-2 space-y-2">
          <DraftSaveHint multiline />
          {footerNote !== undefined ? (
            footerNote
          ) : form.price > 0 ? (
            <p className="text-[11px] leading-[1.55] text-[#2A5A74]">
              参加費ありのイベントは、売上受取設定をご確認ください。
            </p>
          ) : null}
        </div>
      </div>

      <div className={`shrink-0 space-y-1 border-t border-[#e8e6e0] bg-[#fafaf8] px-2.5 py-2 ${hideNav ? "hidden" : ""}`}>
        {currentStep > 1 && (
          <button
            type="button"
            onClick={onPrev}
            className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-[#e8e6e0] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#1a1a1a] hover:bg-[#f5f4f0]"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
            戻る
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          className="flex w-full items-center justify-center gap-1.5 rounded-[8px] bg-[#173f2c] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#0e2a1d]"
        >
          {nextLabel}
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            aria-hidden
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
        <p className="text-center text-[10.5px] text-[#888]">STEP {currentStep} / 4</p>
      </div>
    </aside>
  );
}

/**
 * 日付・時刻の入力欄（スマホで見やすく）。
 * iPhone の type=date/time は、空のとき中身のない白い箱になり、幅も枠からはみ出すことがある。
 * 空のときは「日付を選ぶ」などの文字を重ね、右にアイコンを出す。押すと端末の選ぶ画面が開く。
 */
export function EventFormPickerInput({
  type,
  className,
  placeholder,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  type: "date" | "time" | "datetime-local";
  placeholder?: string;
}) {
  const empty = !rest.value;
  const label = placeholder ?? (type === "date" ? "日付を選ぶ" : type === "time" ? "時刻を選ぶ" : "日時を選ぶ");
  return (
    <div className="mg-picker relative min-w-0" data-empty={empty ? "true" : undefined}>
      <input type={type} {...rest} className={`${className ?? ""} mg-picker-input pr-9`} />
      {empty ? (
        <span
          className="mg-picker-placeholder pointer-events-none absolute inset-y-0 left-3 flex items-center text-[14px] text-[#9aa49d] min-[1100px]:hidden"
          aria-hidden
        >
          {label}
        </span>
      ) : null}
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[#5f6d64] min-[1100px]:hidden" aria-hidden>
        {type !== "time" ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15 14" />
          </svg>
        )}
      </span>
    </div>
  );
}
