"use client";

import { getOrganizerAccess } from "@/lib/organizer/team";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Store, Users } from "lucide-react";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import { EventFormPickerInput } from "@/components/organizer/events/event-form-ui";
import { quickEventDates } from "@/lib/quick-dates";
import { DraftSaveHint } from "@/components/organizer/events/DraftSaveButtonWithHint";
import { EventImageInput } from "@/components/organizer/events/EventImageInput";
import { EventGalleryImagesInput } from "@/components/organizer/events/EventGalleryImagesInput";
import { ApplicationFormSettingsPc } from "@/components/organizer/recruitments/ApplicationFormSettingsPc";
import { RecruitmentFormPcStepIndicator } from "@/components/organizer/recruitments/RecruitmentFormPcStepIndicator";
import { RecruitmentPublishSuccess } from "@/components/organizer/recruitments/RecruitmentPublishSuccess";
import {
  RecruitmentLivePreview,
  RecruitmentPreviewFullscreen,
} from "@/components/organizer/recruitments/RecruitmentLivePreview";
import { buildRecruitmentPreviewRole } from "@/lib/recruitment-preview";
import { isDevPreviewSuccessQuery } from "@/lib/dev-publish-success-preview";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { createClient } from "@/lib/supabase/client";
import { OrgEyebrow, ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";
import {
  type ApplicationFormConfig,
  createDefaultApplicationFormConfig,
  createVendorApplicationFormConfig,
  enabledApplicationFormItems,
  parseApplicationFormConfig,
} from "@/lib/recruitment-application-form";
import {
  type RecruitmentKind,
  type RecruitmentVocab,
  formatApplyDeadline,
  formatVendorFee,
  parseRecruitmentKind,
  recruitmentKindOf,
  recruitmentTypeOf,
  recruitmentVocab,
} from "@/lib/recruitment-kind";
import { MascotLoading } from "@/components/common/MascotLoading";
import { VendorFeeOnlineSettings } from "@/components/organizer/recruitments/VendorFeeOnlineSettings";

type Step = 1 | 2 | 3 | 4;
/** PC の作成画面：区切りごとの白いカード */
const PC_CARD =
  "rounded-[18px] border border-[#e6e2d6] bg-white px-[22px] pt-[18px] pb-5 shadow-[0_1px_4px_rgba(23,63,44,0.05)]";

type PcStep = 1 | 2 | 3;

type FeeMode = "unset" | "free" | "paid";

type FormData = {
  kind: RecruitmentKind;
  title: string;
  description: string;
  imageUrl: string;
  galleryImages: string[];
  eventId: string;
  roles: { name: string; count: number }[];
  start_at: string;
  end_at: string;
  meeting_place: string;
  capacity: number | null;
  items_to_bring: string;
  provisions: string;
  notes: string;
  /** 出店者募集：出店料 */
  feeMode: FeeMode;
  feeAmount: string;
  feeNote: string;
  /** 出店料をアプリ（カード）で受け取る */
  feeOnline: boolean;
  /** 中止のときの返金：full / none / custom（空＝決めていない） */
  refundPolicy: "" | "full" | "none" | "custom";
  refundNote: string;
  /** 申し込みのしめきり（datetime-local） */
  applyDeadline: string;
};

type OrgEvent = { id: string; title: string; date: string | null; start_time?: string | null; end_time?: string | null };

const initial: FormData = {
  kind: "staff",
  title: "",
  description: "",
  imageUrl: "",
  galleryImages: [],
  eventId: "",
  roles: [{ name: "受付", count: 1 }],
  start_at: "",
  end_at: "",
  meeting_place: "",
  capacity: null,
  items_to_bring: "",
  provisions: "",
  notes: "",
  feeMode: "unset",
  feeAmount: "",
  feeNote: "",
  feeOnline: false,
  refundPolicy: "",
  refundNote: "",
  applyDeadline: "",
};

function defaultRolesFor(kind: RecruitmentKind): { name: string; count: number }[] {
  return kind === "vendor" ? [{ name: "キッチンカー", count: 3 }] : [{ name: "受付", count: 1 }];
}

function initialFormFor(kind: RecruitmentKind): FormData {
  return { ...initial, kind, roles: defaultRolesFor(kind) };
}

function defaultFormConfigFor(kind: RecruitmentKind): ApplicationFormConfig {
  return kind === "vendor" ? createVendorApplicationFormConfig() : createDefaultApplicationFormConfig();
}

/**
 * 募集の開始・終了：入力欄の「2026-12-20T10:00」は時差を付けずに保存され、DB では 10:00（UTC）になる。
 * 公開ページ・管理画面も UTC の時刻のまま見せているので、読みこむときも UTC の時刻のまま欄に戻す。
 * （前は日本時間に直して戻していたため、編集して保存するたびに9時間ずつずれていた）
 */
function toWallClockInput(iso: string | null | undefined): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) && !iso.includes("Z") && !/[+-]\d{2}:?\d{2}$/.test(iso)) {
    return iso.slice(0, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 16);
}

/** 申し込みのしめきり：本当の時刻（ISO）で保存しているので、この端末の時刻に直して欄に戻す */
function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) && !iso.includes("Z") && !/[+-]\d{2}:\d{2}$/.test(iso)) {
    return iso.slice(0, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}


const inp =
  "w-full min-w-0 rounded-[10px] border border-[#e8e6e0] bg-[#fafaf8] px-[13px] py-[10px] text-[16px] min-[900px]:text-[13px] text-[#1a1a1a] outline-none transition focus:border-[#173f2c] focus:bg-white";
const inpSm =
  "w-full min-w-0 rounded-[9px] border border-[#e8e6e0] bg-[#fafaf8] px-[12px] py-[9px] text-[16px] min-[900px]:text-[13px] text-[#1a1a1a] outline-none transition focus:border-[#173f2c] focus:bg-white";
const inpErr = "!border-[#E8708A]";

function Fl({
  label,
  required,
  opt,
}: {
  label: string;
  required?: boolean;
  opt?: boolean;
}) {
  return (
    <div className="mb-[6px] flex items-center gap-[6px] text-[13px] font-[500] max-[899px]:font-semibold max-[899px]:text-[#1f2a24]">
      {label}
      {required && (
        <span className="rounded-full bg-[#fbf3e1] px-[7px] py-[1px] text-[10px] font-[700] text-[#a3812f]">
          必須
        </span>
      )}
      {opt && <span className="text-[10px] text-[#9aa29c]">任意</span>}
    </div>
  );
}
function Fh({ text }: { text: string }) {
  return <p className="mt-[4px] text-[11px] leading-[1.5] text-[#888]">{text}</p>;
}
function Fe({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-[4px] text-[11px] text-[#E8708A]">{msg}</p>;
}

// ── Mobile step indicator (3 steps) ──
function StepIndicator({
  current,
  onGo,
}: {
  current: Step;
  onGo: (s: Step) => void;
}) {
  const steps: Array<{ n: Step; label: string; isCheck?: boolean }> = [
    { n: 1, label: "基本情報" },
    { n: 2, label: "日時・条件" },
    { n: 3, label: "応募フォーム" },
    { n: 4, label: "確認・公開", isCheck: true },
  ];
  return (
    <div className="flex items-center gap-0">
      {steps.map(({ n, label, isCheck }, i) => {
        const isDone = current > n;
        const isActive = current === n;
        return (
          <div key={n} className="flex flex-1 items-center">
            <button
              type="button"
              onClick={() => onGo(n)}
              className="flex shrink-0 cursor-pointer flex-col items-center gap-[3px] rounded-lg transition-colors hover:bg-[#f5f4f0]"
            >
              <div
                className="flex h-[26px] w-[26px] items-center justify-center rounded-full text-[11px] font-[700] transition-all"
                style={{
                  // 済んだ所は淡い緑、いまの所は深い緑に金の縁（イベント作成と同じ）
                  background: isActive ? "#173f2c" : isDone ? "#e3ede6" : "#fff",
                  color: isActive ? "#f6ebc8" : isDone ? "#173f2c" : "#9aa29c",
                  border: isDone || isActive ? "none" : "1.5px solid #d8d4cc",
                  boxShadow: isActive ? "0 0 0 3px #efe2bb" : undefined,
                }}
              >
                {isDone ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : isActive ? (
                  n
                ) : isCheck ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <polyline points="9 11 12 14 22 4" />
                  </svg>
                ) : (
                  n
                )}
              </div>
              <div
                className="whitespace-nowrap text-[10.5px]"
                style={{
                  color: isDone ? "#3f6250" : isActive ? "#173f2c" : "#9aa29c",
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                {label}
              </div>
            </button>
            {i < steps.length - 1 && (
              <div
                className="mx-[4px] mb-[14px] h-[1.5px] flex-1"
                style={{ background: current > n ? "#c9a54e" : "#e6e2d6" }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Role list (shared between PC and mobile) ──
function RoleList({
  roles,
  vocab,
  onAdd,
  onAddPreset,
  onRemove,
  onUpdate,
}: {
  roles: { name: string; count: number }[];
  vocab: RecruitmentVocab;
  onAdd: () => void;
  onAddPreset: (name: string) => void;
  onRemove: (i: number) => void;
  onUpdate: (i: number, field: "name" | "count", val: string | number) => void;
}) {
  const unusedPresets = vocab.rolePresets.filter(
    (p) => !roles.some((r) => r.name.trim() === p)
  );
  return (
    <div>
      <div className="mb-[9px] flex flex-col gap-[8px] @min-[600px]/form:grid @min-[600px]/form:grid-cols-2 @min-[600px]/form:gap-2">
        {roles.map((role, i) => (
          <div
            key={i}
            className="flex items-center gap-[7px] rounded-[10px] border border-[#e8e6e0] bg-[#fafaf8] px-[10px] py-[8px]"
          >
            <input
              type="text"
              value={role.name}
              onChange={(e) => onUpdate(i, "name", e.target.value)}
              placeholder={vocab.rolePlaceholder}
              className="min-w-0 flex-1 rounded-[8px] border border-[#e8e6e0] bg-white px-[10px] py-[7px] text-[16px] min-[900px]:text-[13px] text-[#1a1a1a] outline-none focus:border-[#173f2c]"
            />
            <input
              type="number"
              min={1}
              value={role.count}
              onChange={(e) => onUpdate(i, "count", parseInt(e.target.value, 10) || 1)}
              className="w-[58px] rounded-[8px] border border-[#e8e6e0] bg-white px-[8px] py-[7px] text-center text-[16px] min-[900px]:text-[13px] text-[#1a1a1a] outline-none focus:border-[#173f2c]"
            />
            <span className="whitespace-nowrap text-[12px] text-[#888]">{vocab.roleUnit}</span>
            <button
              type="button"
              onClick={() => onRemove(i)}
              disabled={roles.length <= 1}
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[7px] text-[#888] min-[900px]:h-[28px] min-[900px]:w-[28px] transition hover:bg-[#FEF2F2] hover:text-[#E8708A] disabled:opacity-30"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-[5px] rounded-[9px] border border-dashed border-[#e8e6e0] bg-transparent px-[12px] py-[8px] text-[13px] font-[500] text-[#173f2c] transition hover:border-[#173f2c] hover:bg-[#eef5f0]"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        {vocab.addRole}
      </button>
      {unusedPresets.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#888]">よく使う：</span>
          {unusedPresets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onAddPreset(p)}
              className="min-h-[32px] rounded-full border border-[#e1d6b4] bg-white px-3 text-[12px] font-medium text-[#173f2c] transition hover:bg-[#fbf6e9]"
            >
              ＋{p}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ── 募集の種類（スタッフ／出店者）を選ぶ ──
function KindPicker({
  kind,
  onChange,
}: {
  kind: RecruitmentKind;
  onChange: (k: RecruitmentKind) => void;
}) {
  const items: { k: RecruitmentKind; title: string; icon: React.ReactNode }[] = [
    {
      k: "staff",
      title: "スタッフ",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="9" cy="7" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4.5a3 3 0 010 5.8" /><path d="M18 14.3c1.8.8 3 2.6 3 4.7" />
        </svg>
      ),
    },
    {
      k: "vendor",
      title: "出店者",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 9l1.5-5h15L21 9" /><path d="M3 9h18v1.5a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0z" /><path d="M5 13v7h14v-7" /><path d="M10 20v-4h4v4" />
        </svg>
      ),
    },
  ];
  return (
    <div role="radiogroup" aria-label="募集の種類" className="grid grid-cols-2 gap-2">
      {items.map(({ k, title, icon }) => {
        const on = kind === k;
        return (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(k)}
            className={`flex min-h-[64px] flex-col items-start justify-center gap-0.5 rounded-[12px] border px-3 py-2.5 text-left transition ${
              on
                ? "border-[#173f2c] bg-[#eef5f0] shadow-[inset_0_0_0_1px_#173f2c]"
                : "border-[#e8e6e0] bg-[#fafaf8] hover:border-[#c9c2ad]"
            }`}
          >
            <span className={`flex items-center gap-1.5 text-[13.5px] font-bold ${on ? "text-[#173f2c]" : "text-[#3c4a41]"}`}>
              {icon}
              {title}
            </span>
            <span className="text-[11px] leading-[1.4] text-[#7b877f]">{recruitmentVocab(k).pickHint}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── PC right-side panel（進捗のみ。操作はヘッダー）──
function PcSidePanel({
  pcStep,
  form,
  formConfig,
}: {
  pcStep: PcStep;
  form: FormData;
  formConfig: ApplicationFormConfig;
}) {
  const vocab = recruitmentVocab(form.kind);
  const formItems = enabledApplicationFormItems(formConfig);

  const prog =
    pcStep === 2
      ? [
          {
            key: "基本プロフィール",
            done: formConfig.fields.some((f) => f.section === "profile" && f.enabled),
          },
          {
            key: "今回の応募項目",
            done: formConfig.fields.some((f) => f.section === "application" && f.enabled),
          },
          {
            key: "規約同意など",
            done: formConfig.fields.some((f) => f.id === "terms" && f.enabled),
          },
          {
            key: "カスタム質問",
            done:
              formConfig.customQuestions.length === 0 ||
              formConfig.customQuestions.every((q) => q.label.trim().length > 0),
          },
        ]
      : [
          { key: "タイトル", done: !!form.title.trim() },
          { key: "説明", done: !!form.description.trim() },
          { key: vocab.roleShort, done: form.roles.some((r) => r.name.trim()) },
          // 任意の項目は、入れていなくても赤くしない
          { key: "開始日時", done: !!form.start_at, optional: true },
          ...(form.kind === "vendor"
            ? [
                { key: "出店料", done: form.feeMode !== "unset", optional: true },
                { key: "しめきり", done: !!form.applyDeadline, optional: true },
              ]
            : [{ key: vocab.placeLabel, done: !!form.meeting_place.trim(), optional: true }]),
        ];

  const filled = prog.filter((p) => p.done).length;
  const pct = Math.round((filled / Math.max(prog.length, 1)) * 100);

  return (
    <aside className="flex w-[240px] shrink-0 flex-col border-l border-[#e8e6e0] bg-[#fafaf8] min-[900px]:min-h-0">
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
            {prog.map((item) => {
              const { key, done } = item;
              const optional = "optional" in item && item.optional === true;
              return (
              <li key={key} className="flex items-center gap-2 rounded-[6px] px-1 py-0.5">
                <div
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                  style={{ background: done ? "#2f7d4e" : optional ? "#c9c5bb" : "#E8708A" }}
                  aria-hidden
                >
                  {done ? "✓" : optional ? "−" : "!"}
                </div>
                <span className="flex-1 text-[12px] text-[#1a1a1a]">{key}</span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: done ? "#3a7a10" : optional ? "#999" : "#c45a6a" }}
                >
                  {done ? "完了" : optional ? "任意" : "未入力"}
                </span>
              </li>
              );
            })}
          </ul>
        </div>

        {pcStep === 2 ? (
          <div className="mt-2 rounded-[10px] border border-[#e8e6e0] bg-white p-2.5 shadow-sm">
            <p className="mb-1.5 text-[11px] font-semibold text-[#888]">現在の応募フォーム</p>
            {formItems.length === 0 ? (
              <p className="text-[12px] text-[#8a9e80]">項目がありません</p>
            ) : (
              <ul className="space-y-1.5">
                {formItems.map((item) => (
                  <li key={item.label} className="flex items-start justify-between gap-2 text-[12px]">
                    <span className="text-[#1a2818]">{item.label}</span>
                    <span
                      className={
                        item.badge === "required"
                          ? "shrink-0 rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[9px] font-semibold text-[#E8708A]"
                          : item.badge === "auto"
                            ? "shrink-0 rounded bg-[#eef3ea] px-1.5 py-0.5 text-[9px] font-semibold text-[#3a7a10]"
                            : "shrink-0 text-[10px] text-[#888]"
                      }
                    >
                      {item.badge === "required"
                        ? "必須"
                        : item.badge === "auto"
                          ? "自動取得"
                          : "任意"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        <div className="mt-2 space-y-2">
          <DraftSaveHint multiline />
        </div>
      </div>

      <div className="shrink-0 border-t border-[#e8e6e0] bg-[#fafaf8] px-2.5 py-2">
        <p className="text-center text-[10.5px] text-[#888]">STEP {pcStep} / 3</p>
      </div>
    </aside>
  );
}

// ── Mobile card wrapper ──
function Card({
  title,
  children,
}: {
  title: string;
  sub?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    // 見出し（基本情報・日時と条件）は上の手順の表示と同じなので出さない（縦を短くする）
    <section className="mb-[10px] rounded-[16px] border border-[#e8e6e0] bg-white p-[16px]" aria-label={title}>
      {children}
    </section>
  );
}

function FieldWrap({ children }: { children: React.ReactNode }) {
  return <div className="mb-2.5 last:mb-0">{children}</div>;
}

function NewRecruitmentPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams?.get("editId")?.trim() || null;
  const isEdit = Boolean(editId);
  const previewSuccess = isDevPreviewSuccessQuery(searchParams?.get("previewSuccess"));

  const [step, setStep] = useState<Step>(previewSuccess ? 4 : 1);
  const [pcStep, setPcStep] = useState<PcStep>(previewSuccess ? 3 : 1);
  const initialKind = parseRecruitmentKind(searchParams?.get("kind")) ?? "staff";
  const [form, setForm] = useState<FormData>(() => initialFormFor(initialKind));
  const vocab = recruitmentVocab(form.kind);
  /** スマホ：持ち物・支給・注意事項を開いているか（読みこんだ募集で入っていれば開く） */
  const [moreOpenState, setMoreOpen] = useState(false);
  const moreOpen = moreOpenState || Boolean(form.items_to_bring || form.provisions || form.notes);
  const [formConfig, setFormConfig] = useState<ApplicationFormConfig>(() =>
    defaultFormConfigFor(initialKind)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<null | "draft" | "create">(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  const [originalStatus, setOriginalStatus] = useState<"draft" | "public" | "closed">("draft");
  const [publishDone, setPublishDone] = useState(previewSuccess);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  /** スマホ：公開したときの見た目を画面いっぱいに出しているか */
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  useEffect(() => {
    if (!previewSuccess) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithTimeout("/api/volunteer/roles", undefined, 8_000);
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as
          | Array<{ id?: string; source?: string }>
          | { roles?: Array<{ id?: string }> }
          | null;
        const list = Array.isArray(data) ? data : data?.roles ?? [];
        const sample =
          list.find((r) => typeof r.id === "string" && /^[0-9a-f-]{36}$/i.test(r.id))?.id ??
          list.find((r) => typeof r.id === "string" && r.id.length > 0)?.id ??
          null;
        if (!cancelled && sample) setPublishedId(sample);
      } catch {
        /* プレビュー用サンプルが取れなくても完了UIは表示する */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [previewSuccess]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const access = await getOrganizerAccess(supabase, user.id);
      const org = access ? { id: access.organizerId } : null;
      if (!org?.id) return;
      const { data: evts } = await supabase
        .from("events")
        .select("id,title,date,start_time,end_time")
        .eq("organizer_id", org.id)
        .order("date", { ascending: false })
        .limit(30);
      if (evts) setEvents(evts as OrgEvent[]);
    })();
  }, []);

  useEffect(() => {
    if (!editId) {
      setLoadingEdit(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingEdit(true);
      setGlobalError(null);
      try {
        const res = await fetchWithTimeout(`/api/recruitments/${editId}`);
        const data = (await res.json().catch(() => null)) as
          | {
              id?: string;
              title?: string;
              description?: string;
              status?: string;
              start_at?: string | null;
              end_at?: string | null;
              meeting_place?: string | null;
              capacity?: number | null;
              items_to_bring?: string | null;
              provisions?: string | null;
              notes?: string | null;
              image_url?: string | null;
              gallery_images?: string[] | null;
              roles?: { name: string; count: number }[];
              event_id?: string | null;
              application_form_config?: unknown;
              type?: string | null;
              fee_amount?: number | null;
              fee_note?: string | null;
              fee_online?: boolean | null;
              refund_policy?: string | null;
              refund_note?: string | null;
              apply_deadline?: string | null;
            }
          | null;
        if (!res.ok || !data?.id) {
          throw new Error((data as { error?: string } | null)?.error ?? "募集の読み込みに失敗しました");
        }
        if (cancelled) return;
        const status =
          data.status === "public" || data.status === "closed" || data.status === "draft"
            ? data.status
            : "draft";
        setOriginalStatus(status);
        const loadedKind = recruitmentKindOf(data.type);
        setForm({
          kind: loadedKind,
          feeMode:
            data.fee_amount == null ? "unset" : data.fee_amount === 0 ? "free" : "paid",
          feeAmount: data.fee_amount ? String(data.fee_amount) : "",
          feeNote: data.fee_note ?? "",
          feeOnline: data.fee_online === true,
          refundPolicy:
            data.refund_policy === "full" || data.refund_policy === "none" || data.refund_policy === "custom"
              ? data.refund_policy
              : "",
          refundNote: data.refund_note ?? "",
          applyDeadline: toDatetimeLocal(data.apply_deadline),
          title: data.title ?? "",
          description: data.description ?? "",
          imageUrl: data.image_url ?? "",
          galleryImages: Array.isArray(data.gallery_images)
            ? data.gallery_images.filter((x): x is string => typeof x === "string")
            : [],
          eventId: data.event_id ?? "",
          roles:
            Array.isArray(data.roles) && data.roles.length > 0
              ? data.roles.map((r) => ({ name: r.name ?? "", count: Number(r.count ?? 1) || 1 }))
              : defaultRolesFor(loadedKind),
          start_at: toWallClockInput(data.start_at),
          end_at: toWallClockInput(data.end_at),
          meeting_place: data.meeting_place ?? "",
          capacity: data.capacity ?? null,
          items_to_bring: data.items_to_bring ?? "",
          provisions: data.provisions ?? "",
          notes: data.notes ?? "",
        });
        setFormConfig(parseApplicationFormConfig(data.application_form_config));
        setPcStep(1);
      } catch (err) {
        if (!cancelled) {
          setGlobalError(err instanceof Error ? err.message : "読み込みに失敗しました");
        }
      } finally {
        if (!cancelled) setLoadingEdit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editId]);

  // タイトル・説明の欄を、書いた量に合わせて伸ばす（中でスクロールして読み返しにくかった）
  useEffect(() => {
    document.querySelectorAll<HTMLTextAreaElement>("[data-recruit-form] textarea[data-autogrow]").forEach((el) => {
      if (el.offsetParent === null) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    });
  }, [form.title, form.description, step, pcStep]);

  const update = <K extends keyof FormData>(key: K, val: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrors((prev) => {
      const n = { ...prev };
      delete n[key as string];
      return n;
    });
    setGlobalError(null);
  };

  const addRole = () =>
    setForm((prev) => ({ ...prev, roles: [...prev.roles, { name: "", count: 1 }] }));
  const addPresetRole = (name: string) =>
    setForm((prev) => {
      // 空の行があればそこに入れる
      const emptyIdx = prev.roles.findIndex((r) => !r.name.trim());
      if (emptyIdx >= 0) {
        const roles = [...prev.roles];
        roles[emptyIdx] = { ...roles[emptyIdx], name };
        return { ...prev, roles };
      }
      return { ...prev, roles: [...prev.roles, { name, count: 1 }] };
    });
  /** 種類を変えたとき：役割の例と応募フォームの初めの形も、その種類のものにする */
  const changeKind = (k: RecruitmentKind) => {
    if (k === form.kind) return;
    setForm((prev) => {
      const untouchedRoles =
        prev.roles.length === 1 &&
        JSON.stringify(prev.roles) === JSON.stringify(defaultRolesFor(prev.kind));
      return {
        ...prev,
        kind: k,
        roles: untouchedRoles || !prev.roles.some((r) => r.name.trim()) ? defaultRolesFor(k) : prev.roles,
      };
    });
    setFormConfig(defaultFormConfigFor(k));
  };
  const removeRole = (i: number) => {
    if (form.roles.length <= 1) return;
    setForm((prev) => ({ ...prev, roles: prev.roles.filter((_, idx) => idx !== i) }));
  };
  const updateRole = (i: number, field: "name" | "count", val: string | number) => {
    setForm((prev) => {
      const roles = [...prev.roles];
      roles[i] = { ...roles[i], [field]: val };
      return { ...prev, roles };
    });
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = "タイトルを入力してください";
    if (!form.description.trim()) errs.description = "説明を入力してください";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildPayload = (status: "draft" | "public" | "closed") => ({
    title: form.title.trim(),
    description: form.description.trim(),
    image_url: form.imageUrl.trim() || null,
    gallery_images: form.galleryImages,
    status,
    start_at: form.start_at || null,
    end_at: form.end_at || null,
    meeting_place: form.meeting_place.trim() || null,
    capacity: form.capacity,
    items_to_bring: form.items_to_bring.trim() || null,
    provisions: form.provisions.trim() || null,
    notes: form.notes.trim() || null,
    roles: form.roles.filter((r) => r.name.trim()),
    event_id: form.eventId || null,
    application_form_config: {
      ...formConfig,
      customQuestions: formConfig.customQuestions
        .filter((q) => q.label.trim())
        .map((q) => ({
          ...q,
          label: q.label.trim(),
          options: q.options?.map((o) => o.trim()).filter(Boolean),
        })),
    },
    ...(isEdit ? {} : { type: recruitmentTypeOf(form.kind) }),
    ...(form.kind === "vendor"
      ? {
          fee_amount:
            form.feeMode === "free"
              ? 0
              : form.feeMode === "paid" && form.feeAmount.trim()
                ? Math.max(0, parseInt(form.feeAmount.replace(/[^0-9]/g, ""), 10) || 0)
                : null,
          fee_note: form.feeMode === "unset" ? null : form.feeNote.trim() || null,
          fee_online: form.feeMode === "paid" && form.feeOnline,
          refund_policy: form.feeMode === "paid" && form.feeOnline && form.refundPolicy ? form.refundPolicy : null,
          refund_note:
            form.feeMode === "paid" && form.feeOnline && form.refundPolicy ? form.refundNote.trim() || null : null,
          apply_deadline: form.applyDeadline
            ? new Date(form.applyDeadline).toISOString()
            : null,
        }
      : {}),
  });

  const saveDraft = async () => {
    setSaving("draft");
    setGlobalError(null);
    try {
      if (isEdit && editId) {
        const res = await fetchWithTimeout(`/api/recruitments/${editId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload("draft")),
        });
        const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok) throw new Error(data.error ?? "保存に失敗しました");
        router.push(`/organizer/recruitments/${editId}`);
        return;
      }
      const res = await fetchWithTimeout("/api/recruitments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("draft")),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "保存に失敗しました");
      router.push(`/organizer/recruitments/${data.id}`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setSaving(null);
    }
  };

  const showPublishSuccess = (id: string) => {
    setPublishedId(id);
    setPublishDone(true);
    setStep(4);
    setPcStep(3);
  };

  const createRecruitment = async () => {
    if (!validate()) {
      if (step !== 1) setStep(1);
      setPcStep(1);
      return;
    }
    setSaving("create");
    setGlobalError(null);
    try {
      if (isEdit && editId) {
        const nextStatus = originalStatus === "closed" ? "closed" : "public";
        const res = await fetchWithTimeout(`/api/recruitments/${editId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload(nextStatus)),
        });
        const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok) throw new Error(data.error ?? "更新に失敗しました");
        if (nextStatus === "public" && originalStatus === "draft") {
          showPublishSuccess(editId);
          return;
        }
        router.push(`/organizer/recruitments/${editId}`);
        return;
      }
      const res = await fetchWithTimeout("/api/recruitments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("public")),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "作成に失敗しました");
      if (!data.id) throw new Error("作成に失敗しました");
      showPublishSuccess(data.id);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setSaving(null);
    }
  };

  const handlePcPrimary = () => {
    if (pcStep === 1) {
      const errs: Record<string, string> = {};
      if (!form.title.trim()) errs.title = "タイトルを入力してください";
      if (!form.description.trim()) errs.description = "説明を入力してください";
      setErrors(errs);
      if (Object.keys(errs).length > 0) return;
      setPcStep(2);
      return;
    }
    if (pcStep === 2) {
      setPcStep(3);
      return;
    }
    void createRecruitment();
  };

  const handleBack = () => {
    if (publishDone) {
      router.push("/organizer/recruitments");
      return;
    }
    if (step > 1) setStep((s) => (s - 1) as Step);
    else if (isEdit && editId) router.push(`/organizer/recruitments/${editId}`);
    else router.push("/organizer/recruitments");
  };

  /** 足りない項目を押したとき：1ページ目へ戻って、その入力欄まで移る */
  const goToField = (field: "title" | "description") => {
    setStep(1);
    window.setTimeout(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>(`[name="${field}"]`)).find(
        (n) => n.offsetParent !== null
      );
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }, 120);
  };

  const handleNext = () => {
    if (step === 1) {
      const errs: Record<string, string> = {};
      if (!form.title.trim()) errs.title = "タイトルを入力してください";
      if (!form.description.trim()) errs.description = "説明を入力してください";
      setErrors(errs);
      if (Object.keys(errs).length > 0) return;
    }
    if (step < 4) setStep((s) => (s + 1) as Step);
  };

  const nextLabel =
    step === 1 ? "日時・条件へ" : step === 2 ? "応募フォームへ" : "確認へ進む";
  const hasErrors = !form.title.trim() || !form.description.trim();
  const missingFields = [
    ...(!form.title.trim() ? [{ field: "title" as const, label: "タイトル" }] : []),
    ...(!form.description.trim() ? [{ field: "description" as const, label: "説明" }] : []),
  ];
  const pcPrimaryLabel =
    pcStep === 1
      ? "次へ：応募フォーム"
      : pcStep === 2
        ? "次へ：確認・公開"
        : isEdit
          ? "変更を保存"
          : "作成して公開する";
  const pcPageTitle =
    pcStep === 1
      ? isEdit
        ? `${vocab.recruitLabel}を編集`
        : "募集を作成"
      : pcStep === 2
        ? "応募フォームの設定"
        : isEdit
          ? "確認・保存"
          : "確認・公開";
  const pcPageSubtitle =
    pcStep === 1
      ? "募集の基本情報と日時・条件を入力してください"
      : pcStep === 2
        ? "応募者に入力してもらう内容と必須項目を設定しましょう"
        : "内容を確認して公開しましょう";
  const pageTitle = isEdit ? `${vocab.recruitLabel}を編集` : "募集を作る";
  const primaryLabel =
    saving === "create" ? (isEdit ? "保存中…" : "公開中…") : isEdit ? "変更を保存" : "公開する";
  const successPcPageTitle = "公開完了";
  const successPcPageSubtitle = `${vocab.recruitLabel}の公開が完了しました`;
  const successPublishedId = publishedId ?? "";
  const successIsPreview = previewSuccess;

  if (loadingEdit) {
    return (
      <MascotLoading label="募集を読み込んでいます…" />
    );
  }

  // Summary display values
  const rolesText =
    form.roles
      .filter((r) => r.name.trim())
      .map((r) => `${r.name}（${r.count}${vocab.roleUnit}）`)
      .join("、") || "—";
  const feeText =
    form.kind === "vendor"
      ? formatVendorFee(
          form.feeMode === "free"
            ? 0
            : form.feeMode === "paid" && form.feeAmount.trim()
              ? parseInt(form.feeAmount.replace(/[^0-9]/g, ""), 10) || 0
              : null,
          form.feeMode === "unset" ? null : form.feeNote
        )
      : null;
  const deadlineText = form.applyDeadline
    ? formatApplyDeadline(new Date(form.applyDeadline).toISOString())
    : null;
  const selectedEvent = events.find((e) => e.id === form.eventId);
  const eventText = selectedEvent ? selectedEvent.title : null;
  const startText = form.start_at
    ? new Date(form.start_at).toLocaleString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;
  const endText = form.end_at
    ? new Date(form.end_at).toLocaleString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;

  // 右の「公開したときの見た目」に渡すもの
  const previewFeeAmount =
    form.feeMode === "free"
      ? 0
      : form.feeMode === "paid" && form.feeAmount.trim()
        ? parseInt(form.feeAmount.replace(/[^0-9]/g, ""), 10) || 0
        : null;
  const previewRole = buildRecruitmentPreviewRole({
    kind: form.kind,
    title: form.title,
    description: form.description,
    imageUrl: form.imageUrl,
    galleryImages: form.galleryImages,
    roles: form.roles,
    start_at: form.start_at,
    end_at: form.end_at,
    meeting_place: form.meeting_place,
    capacity: form.capacity,
    items_to_bring: form.items_to_bring,
    provisions: form.provisions,
    notes: form.notes,
    feeAmount: previewFeeAmount,
    feeNote: form.feeMode === "unset" ? null : form.feeNote.trim() || null,
    applyDeadline: form.applyDeadline,
  });
  const progressChecks = [
    !!form.title.trim(),
    !!form.description.trim(),
    form.roles.some((r) => r.name.trim()),
    !!form.start_at,
    !!form.meeting_place.trim(),
    ...(form.kind === "vendor" ? [form.feeMode !== "unset", !!form.applyDeadline] : []),
  ];
  const showPcPreview = !publishDone && pcStep !== 2;
  const previewProgress = { filled: progressChecks.filter(Boolean).length, total: progressChecks.length };

  // ── Shared field sections (rendered in both PC and mobile) ──
  const basicFields = (
    <>
      {!isEdit ? (
        <FieldWrap>
          <Fl label="募集の種類" required />
          <KindPicker kind={form.kind} onChange={changeKind} />
        </FieldWrap>
      ) : null}
      <FieldWrap>
        <Fl label="タイトル" required />
        <textarea
          rows={1}
          name="title"
          value={form.title}
          onChange={(e) => update("title", e.target.value.replace(/\n/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          enterKeyHint="next"
          placeholder={vocab.titlePlaceholder}
          className={`${inp} resize-none overflow-hidden leading-[1.5] ${errors.title ? inpErr : ""}`}
          data-autogrow
        />
        <Fe msg={errors.title} />
      </FieldWrap>
      <FieldWrap>
        <Fl label="説明" required />
        <textarea
          rows={2}
          name="description"
          value={form.description}
          onChange={(e) => update("description", e.target.value)}
          placeholder={vocab.descPlaceholder}
          className={`${inp} min-h-[4.5rem] resize-none overflow-hidden leading-[1.7] max-[899px]:min-h-[8.5rem] ${errors.description ? inpErr : ""}`}
          data-autogrow
        />
        <Fe msg={errors.description} />
      </FieldWrap>
      <FieldWrap>
        <Fl label="アイキャッチ画像" opt />
        <div className="space-y-2 rounded-[10px] border border-[#ebe8e2] bg-[#fafaf8] p-2 min-[900px]:rounded-[12px] min-[900px]:p-3 @min-[600px]/form:grid @min-[600px]/form:grid-cols-2 @min-[600px]/form:items-start @min-[600px]/form:gap-3 @min-[600px]/form:space-y-0">
          <EventImageInput
            url={form.imageUrl}
            onChangeUrl={(url) => update("imageUrl", url)}
            alt={form.title || "プレビュー"}
            compact
            bare
            hint="一覧は代表画像のみ"
          />
          <div className="border-t border-[#ebe8e2] pt-2 @min-[600px]/form:border-t-0 @min-[600px]/form:border-l @min-[600px]/form:pt-0 @min-[600px]/form:pl-3">
            <EventGalleryImagesInput
              compact
              urls={form.galleryImages}
              onChange={(galleryImages) => update("galleryImages", galleryImages)}
            />
          </div>
        </div>
      </FieldWrap>
      <FieldWrap>
        <Fl label="開催イベント" opt />
        <select
          value={form.eventId}
          onChange={(e) => update("eventId", e.target.value)}
          className={inp}
        >
          <option value="">イベントを選択（任意）</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}{ev.date ? `（${ev.date}）` : ""}
            </option>
          ))}
        </select>
      </FieldWrap>
      <FieldWrap>
        <Fl label={vocab.rolesLabel} required />
        <RoleList
          roles={form.roles}
          vocab={vocab}
          onAdd={addRole}
          onAddPreset={addPresetRole}
          onRemove={removeRole}
          onUpdate={updateRole}
        />
      </FieldWrap>
    </>
  );

  const conditionFields = (
    <>
      <FieldWrap>
        <div className="grid grid-cols-1 gap-[12px] min-[900px]:grid-cols-2">
          <div className="min-w-0">
            <Fl label={form.kind === "vendor" ? "出店の開始" : "開始日時"} opt />
            <EventFormPickerInput
              type="datetime-local"
              name="start_at"
              value={form.start_at}
              onChange={(e) => update("start_at", e.target.value)}
              className={`${inpSm} max-w-full`}
            />
          </div>
          <div className="min-w-0">
            <Fl label={form.kind === "vendor" ? "出店の終了" : "終了日時"} opt />
            <EventFormPickerInput
              type="datetime-local"
              name="end_at"
              value={form.end_at}
              onChange={(e) => update("end_at", e.target.value)}
              className={`${inpSm} max-w-full`}
            />
          </div>
        </div>
        <RecruitQuickDates
          startAt={form.start_at}
          endAt={form.end_at}
          event={events.find((ev) => ev.id === form.eventId) ?? null}
          onChange={(startAt, endAt) => {
            update("start_at", startAt);
            update("end_at", endAt);
          }}
        />
      </FieldWrap>
      {form.kind === "vendor" ? (
        <div className="@min-[600px]/form:grid @min-[600px]/form:grid-cols-2 @min-[600px]/form:gap-4">
          <FieldWrap>
            <Fl label="出店料" opt />
            <div role="radiogroup" aria-label="出店料" className="flex gap-1.5">
              {(
                [
                  ["free", "無料"],
                  ["paid", "有料"],
                  ["unset", "書かない"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={form.feeMode === m}
                  onClick={() => update("feeMode", m)}
                  className={`min-h-[40px] flex-1 rounded-[10px] border text-[13px] font-bold transition ${
                    form.feeMode === m
                      ? "border-[#173f2c] bg-[#173f2c] text-white"
                      : "border-[#e8e6e0] bg-[#fafaf8] text-[#3c4a41]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 @min-[760px]/form:flex-nowrap">
            {form.feeMode === "paid" ? (
              <div className="mt-2 flex shrink-0 items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.feeAmount}
                  onChange={(e) => update("feeAmount", e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder="例：3000"
                  aria-label="出店料（円）"
                  className={`${inpSm} !w-[110px]`}
                />
                <span className="text-[13px] text-[#888]">円</span>
              </div>
            ) : null}
            {form.feeMode !== "unset" ? (
              <input
                type="text"
                value={form.feeNote}
                onChange={(e) => update("feeNote", e.target.value)}
                maxLength={200}
                placeholder={
                  form.feeMode === "paid"
                    ? "例：1区画あたり・当日現金払い"
                    : "例：売上の10%をいただきます（任意）"
                }
                aria-label="出店料のメモ"
                className={`${inpSm} mt-2 w-full @min-[760px]/form:w-auto @min-[760px]/form:min-w-0 @min-[760px]/form:flex-1`}
              />
            ) : null}
            </div>
            {form.feeMode === "paid" ? (
              <VendorFeeOnlineSettings
                amount={parseInt(form.feeAmount.replace(/[^0-9]/g, ""), 10) || 0}
                online={form.feeOnline}
                onOnline={(v) => update("feeOnline", v)}
                refundPolicy={form.refundPolicy}
                onRefundPolicy={(v) => update("refundPolicy", v)}
                refundNote={form.refundNote}
                onRefundNote={(v) => update("refundNote", v)}
              />
            ) : (
              <Fh text="無料のときも、売上の一部をいただくなどの決まりがあれば書いておきましょう" />
            )}
          </FieldWrap>
          <FieldWrap>
            <Fl label="申し込みのしめきり" opt />
            <EventFormPickerInput
              type="datetime-local"
              name="apply_deadline"
              value={form.applyDeadline}
              onChange={(e) => update("applyDeadline", e.target.value)}
              className={`${inpSm} max-w-full`}
            />
            <RecruitQuickDeadline startAt={form.start_at} value={form.applyDeadline} onChange={(v) => update("applyDeadline", v)} />
            <Fh text="過ぎると、応募のボタンが押せなくなります" />
          </FieldWrap>
        </div>
      ) : null}
      {/* PC：集合場所と定員を横に並べて、縦の長さを減らす */}
      <div className="@min-[640px]/form:grid @min-[640px]/form:grid-cols-[minmax(0,1fr)_auto] @min-[640px]/form:gap-4">
      <FieldWrap>
        <Fl label={vocab.placeLabel} opt />
        <input
          type="text"
          value={form.meeting_place}
          onChange={(e) => update("meeting_place", e.target.value)}
          placeholder={vocab.placePlaceholder}
          className={inp}
        />
        <Fh text={vocab.placeHint} />
      </FieldWrap>
      <FieldWrap>
        <Fl label={vocab.capacityLabel} opt />
        <div className="flex items-center gap-[10px]">
          <input
            type="number"
            min={1}
            value={form.capacity ?? ""}
            onChange={(e) =>
              update("capacity", e.target.value ? parseInt(e.target.value, 10) : null)
            }
            placeholder="例：10"
            className="w-[120px] rounded-[10px] border border-[#e8e6e0] bg-[#fafaf8] px-[13px] py-[10px] text-[16px] min-[900px]:text-[13px] text-[#1a1a1a] outline-none transition focus:border-[#173f2c] focus:bg-white"
          />
          <span className="text-[13px] text-[#888]">{vocab.capacityUnit}</span>
        </div>
      </FieldWrap>
      </div>
      {/* スマホ：持ち物・支給・注意事項は任意なので、たたんでおく（入れてあれば開いておく） */}
      <button
        type="button"
        onClick={() => setMoreOpen((v) => !v)}
        aria-expanded={moreOpen}
        className="mt-1 flex min-h-[46px] w-full items-center justify-between rounded-[12px] border border-[#e6e2d6] bg-white px-3.5 text-[13.5px] font-bold text-[#173f2c] min-[900px]:min-h-[42px] min-[900px]:bg-[#fafaf8]"
      >
        <span>
          {vocab.moreLabel}
          <span className="ml-1.5 text-[11px] font-medium text-[#9aa29c]">任意</span>
        </span>
        <span aria-hidden className={`transition-transform ${moreOpen ? "rotate-180" : ""}`}>⌄</span>
      </button>
      <div className={moreOpen ? "mt-3" : "hidden"}>
      {/* PC：持ち物と支給を横に並べる */}
      <div className="@min-[600px]/form:grid @min-[600px]/form:grid-cols-2 @min-[600px]/form:gap-4">
      <FieldWrap>
        <Fl label={vocab.itemsLabel} opt />
        <input
          type="text"
          value={form.items_to_bring}
          onChange={(e) => update("items_to_bring", e.target.value)}
          placeholder={vocab.itemsPlaceholder}
          className={inp}
        />
      </FieldWrap>
      <FieldWrap>
        <Fl label={vocab.provisionsLabel} opt />
        <input
          type="text"
          value={form.provisions}
          onChange={(e) => update("provisions", e.target.value)}
          placeholder={vocab.provisionsPlaceholder}
          className={inp}
        />
        <Fh text={vocab.provisionsHint} />
      </FieldWrap>
      </div>
      <FieldWrap>
        <Fl label="注意事項" opt />
        <textarea
          rows={3}
          value={form.notes}
          onChange={(e) => update("notes", e.target.value)}
          placeholder={vocab.notesPlaceholder}
          className={`${inp} resize-none`}
        />
      </FieldWrap>
      </div>
    </>
  );

  return (
    <div data-recruit-form className="relative z-[1] flex flex-col min-[900px]:-mx-6 min-[900px]:-my-2.5 min-[900px]:flex min-[900px]:h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[900px]:max-h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[900px]:min-h-0 min-[900px]:overflow-hidden min-[900px]:bg-white">

      {/* ── PC: Header（イベント作成と同型）── */}
      <header className="z-10 hidden shrink-0 border-b border-[#d8d4cc] bg-white shadow-[0_1px_0_rgba(15,23,42,0.04)] min-[900px]:block">
        <div className="flex items-center gap-4 px-6 py-1.5">
          <button
            type="button"
            onClick={() => {
              if (publishDone) {
                router.push("/organizer/listings?kind=volunteer");
                return;
              }
              if (pcStep > 1) setPcStep((s) => (s - 1) as PcStep);
              else if (isEdit && editId) router.push(`/organizer/recruitments/${editId}`);
              else router.push("/organizer/listings?kind=volunteer");
            }}
            className="flex w-[9rem] shrink-0 items-center gap-1 text-left text-[11px] font-medium text-[#4a4844] hover:text-[#173f2c]"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0" aria-hidden>
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span className="truncate">
              {publishDone
                ? "掲載管理に戻る"
                : pcStep === 1
                  ? isEdit
                    ? "募集の管理に戻る"
                    : "掲載管理に戻る"
                  : pcStep === 2
                    ? "基本情報に戻る"
                    : "フォーム設定に戻る"}
            </span>
          </button>
          <RecruitmentFormPcStepIndicator
            current={pcStep}
            onGo={(s) => {
              if (publishDone) return;
              setPcStep(s);
            }}
            canGoTo={(s) =>
              !publishDone && (s === 1 || (!!form.title.trim() && !!form.description.trim()))
            }
          />
          {!publishDone ? (
            <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-2">
              <Link
                href={isEdit && editId ? `/organizer/recruitments/${editId}` : "/organizer/listings?kind=volunteer"}
                className="max-[1279px]:hidden rounded-[8px] border border-[#d0ccc4] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#1a1a1a] hover:bg-[#f5f4f0]"
              >
                キャンセル
              </Link>
              <button
                type="button"
                onClick={saveDraft}
                disabled={!!saving}
                className="flex items-center gap-1.5 rounded-[8px] border border-[#d0ccc4] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#1a1a1a] hover:bg-[#f5f4f0] disabled:opacity-50"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                </svg>
                {saving === "draft" ? "保存中…" : "下書き保存"}
              </button>
              <button
                type="button"
                onClick={handlePcPrimary}
                disabled={!!saving}
                className="min-w-[6rem] rounded-[8px] bg-[#173f2c] px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#0e2a1d] disabled:opacity-60"
              >
                {saving === "create" ? (isEdit ? "保存中…" : "作成中…") : pcPrimaryLabel}
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* ── Mobile: Header + step indicator ── */}
      {/* 画面の端まで白く（外側の余白を打ち消す） */}
      <div className="min-[900px]:hidden sticky top-0 z-10 -mx-4 border-b border-[#ece8dc] bg-white sm:-mx-6">
        <div className="flex items-center gap-[8px] px-[14px] py-[9px]">
          <button
            type="button"
            onClick={handleBack}
            aria-label="戻る"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F2EF]"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2.5" strokeLinecap="round">
              <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="min-w-0 flex-1 truncate text-[15px] font-[600]">
            {publishDone ? "公開完了" : pageTitle}
          </div>
        </div>
        <div className="px-[14px] pb-[10px]">
          <StepIndicator
            current={step}
            onGo={(s) => {
              if (publishDone) return;
              if (s > 1 && (!form.title.trim() || !form.description.trim())) {
                const errs: Record<string, string> = {};
                if (!form.title.trim()) errs.title = "タイトルを入力してください";
                if (!form.description.trim()) errs.description = "説明を入力してください";
                setErrors(errs);
                setStep(1);
                return;
              }
              setStep(s);
            }}
          />
        </div>
      </div>

      {/* ── Global error ── */}
      {globalError && (
        <div className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 min-[900px]:mx-6">
          {globalError}
        </div>
      )}

      {/* ── PC: stepped layout ── */}
      <div className="hidden min-h-0 min-[900px]:flex min-[900px]:flex-1 min-[900px]:overflow-hidden min-[900px]:border-t min-[900px]:border-[#e8e6e0]">
        <div className="@container/page min-h-0 min-w-0 flex-1 overflow-y-auto bg-[#f7f6f2] px-6 pt-4 pb-16">
          {/* 見出し（スマホの作成画面と同じ「英字の小見出し＋明朝体の見出し」） */}
          <div className={`mx-auto mb-3 flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 ${showPcPreview ? "max-w-[1120px]" : "max-w-[720px]"}`}>
            <OrgEyebrow>{vocab.eyebrow}</OrgEyebrow>
            <h1 className="text-[18px] font-semibold tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
              {publishDone ? successPcPageTitle : pcPageTitle}
            </h1>
            <p className="text-[12px] text-[#6a7568]">{publishDone ? successPcPageSubtitle : pcPageSubtitle}</p>
          </div>
          {/* お店・キッチンカーの作成画面と同じ：左に入力のカード、右に「利用者にはこう見えます」 */}
          <div className={showPcPreview ? "mx-auto w-full max-w-[1120px] @min-[1040px]/page:grid @min-[1040px]/page:grid-cols-[minmax(0,1fr)_360px] @min-[1040px]/page:items-start @min-[1040px]/page:gap-6" : ""}>
          <div className="@container/form min-w-0">
          {showPcPreview ? (
            <div className="mb-3 @min-[1040px]/page:hidden">
              <RecruitmentLivePreview role={previewRole} compact />
            </div>
          ) : null}
          {pcStep === 1 ? (
            <div className="flex w-full flex-col gap-3.5">
              <div className={PC_CARD}>
                <div className="mb-3 border-b border-[#e8e6e0] pb-2">
                  <div className="mb-[2px] flex items-center gap-[7px] text-[14px] font-[600]">
                    基本情報
                  </div>
                  <p className="text-[11px] text-[#888]">募集のタイトルと内容を入力してください</p>
                </div>
                {basicFields}
              </div>
              <div className={PC_CARD}>
                <div className="mb-3 border-b border-[#e8e6e0] pb-2">
                  <div className="mb-[2px] flex items-center gap-[7px] text-[14px] font-[600]">
                    日時・条件
                  </div>
                  <p className="text-[11px] text-[#888]">{form.kind === "vendor" ? "出店日時・出店料・しめきりを設定します" : "活動日時と参加条件を設定します"}</p>
                </div>
                {conditionFields}
              </div>
            </div>
          ) : null}

          {pcStep === 2 ? (
            <div className="mx-auto w-full max-w-[960px]">
              <ApplicationFormSettingsPc config={formConfig} onChange={setFormConfig} />
            </div>
          ) : null}

          {pcStep === 3 ? (
            publishDone ? (
              <RecruitmentPublishSuccess
                recruitmentId={successPublishedId}
                isPreview={successIsPreview}
                vendor={form.kind === "vendor"}
              />
            ) : (
            <div className="w-full space-y-4">
              <div className="rounded-xl border border-[#e8e6e0] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-[#1a2818]">基本情報・条件</h3>
                  <button
                    type="button"
                    onClick={() => setPcStep(1)}
                    className="text-[12px] font-medium text-[#173f2c] hover:underline"
                  >
                    編集
                  </button>
                </div>
                <dl className="space-y-2 text-[13px]">
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">タイトル</dt>
                    <dd className="font-medium text-[#1a2818]">{form.title.trim() || "—"}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">画像</dt>
                    <dd className="text-[#1a2818]">{form.imageUrl.trim() ? "設定済み" : "—"}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">{vocab.dateLabel}</dt>
                    <dd className="text-[#1a2818]">
                      {startText ?? "—"}
                      {endText ? ` 〜 ${endText}` : ""}
                    </dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">種類</dt>
                    <dd className="text-[#1a2818]">{vocab.recruitLabel}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">{vocab.placeLabel}</dt>
                    <dd className="text-[#1a2818]">{form.meeting_place.trim() || "—"}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-[#8a9e80]">{vocab.roleShort}</dt>
                    <dd className="text-[#1a2818]">{rolesText}</dd>
                  </div>
                  {form.kind === "vendor" ? (
                    <>
                      <div className="flex gap-3">
                        <dt className="w-24 shrink-0 text-[#8a9e80]">出店料</dt>
                        <dd className="text-[#1a2818]">{feeText ?? "—"}</dd>
                      </div>
                      <div className="flex gap-3">
                        <dt className="w-24 shrink-0 text-[#8a9e80]">しめきり</dt>
                        <dd className="text-[#1a2818]">{deadlineText ?? "—"}</dd>
                      </div>
                    </>
                  ) : null}
                </dl>
              </div>
              <div className="rounded-xl border border-[#e8e6e0] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-[#1a2818]">応募フォーム</h3>
                  <button
                    type="button"
                    onClick={() => setPcStep(2)}
                    className="text-[12px] font-medium text-[#173f2c] hover:underline"
                  >
                    編集
                  </button>
                </div>
                <ul className="space-y-2">
                  {enabledApplicationFormItems(formConfig).map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-2 border-b border-[#f0f2ec] py-2 text-[13px] last:border-0"
                    >
                      <span>{item.label}</span>
                      <span
                        className={
                          item.badge === "required"
                            ? "rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[9px] font-semibold text-[#E8708A]"
                            : item.badge === "auto"
                              ? "rounded bg-[#eef3ea] px-1.5 py-0.5 text-[9px] font-semibold text-[#3a7a10]"
                              : "text-[10px] text-[#888]"
                        }
                      >
                        {item.badge === "required"
                          ? "必須"
                          : item.badge === "auto"
                            ? "自動取得"
                            : "任意"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            )
          ) : null}
          </div>
          {showPcPreview ? (
            <div className="sticky top-0 hidden self-start @min-[1040px]/page:block">
              <RecruitmentLivePreview role={previewRole} progress={previewProgress} />
            </div>
          ) : null}
          </div>
        </div>

        {!publishDone && pcStep === 2 ? (
          <PcSidePanel pcStep={pcStep} form={form} formConfig={formConfig} />
        ) : null}
      </div>

      {/* ── Mobile: 4ステップ（基本 → 日時・条件 → 応募フォーム → 確認）── */}
      <div className="min-[900px]:hidden">

        {step === 1 && (
          <div className="px-[14px] py-[12px]">
            <Card
              title="基本情報"
              sub="募集のタイトルと内容を入力してください"
              icon={
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#173f2c" strokeWidth="2" strokeLinecap="round">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
                </svg>
              }
            >
              {basicFields}
            </Card>
          </div>
        )}

        {step === 2 && (
          <div className="px-[14px] py-[12px]">
            <Card
              title="日時・条件"
              sub={form.kind === "vendor" ? "出店日時・出店料・しめきりを設定します" : "活動日時と参加条件を設定します"}
              icon={
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#173f2c" strokeWidth="2" strokeLinecap="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              }
            >
              {conditionFields}
            </Card>
          </div>
        )}

        {step === 3 && (
          <div className="px-[14px] py-[12px] pb-4">
            <ApplicationFormSettingsPc config={formConfig} onChange={setFormConfig} />
          </div>
        )}

        {step === 4 && (
          publishDone ? (
            <div className="px-[14px] py-[12px] pb-6">
              <RecruitmentPublishSuccess
                recruitmentId={successPublishedId}
                isPreview={successIsPreview}
                vendor={form.kind === "vendor"}
              />
            </div>
          ) : (
          <div className="space-y-2.5 px-[14px] py-[12px]">
            {/* 公開したときの見た目の要約 */}
            <section className="overflow-hidden rounded-[20px] border border-[#e6e2d6] bg-white shadow-[0_2px_10px_rgba(23,63,44,0.05)]">
              <div className="flex gap-3 p-3.5">
                <span className="relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-[#245a3e] to-[#173f2c]">
                  {form.imageUrl.trim() ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.imageUrl.trim()} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[#e9d495]" aria-hidden>
                      {form.kind === "vendor" ? <Store className="h-7 w-7" /> : <Users className="h-7 w-7" />}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#b0913f]">{vocab.recruitLabel}</p>
                  <p
                    className={`mt-0.5 line-clamp-2 text-[16px] font-semibold leading-snug [word-break:keep-all] [overflow-wrap:anywhere] ${form.title.trim() ? "text-[#163828]" : "text-[#a3aba5]"}`}
                    style={{ fontFamily: ORG_SERIF }}
                  >
                    {form.title.trim() || "タイトル未入力"}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-2 border-t border-[#f0ede4] text-[12.5px]">
                {[
                  { k: vocab.dateLabel, v: startText ? `${startText.slice(5)}${endText ? `〜${endText.slice(11)}` : ""}` : "未定" },
                  { k: "場所", v: form.meeting_place.trim() || "未定" },
                  {
                    k: form.kind === "vendor" ? "区画" : "人数",
                    v: rolesText === "—" ? "未入力" : `${form.roles.reduce((a, r) => a + (Number(r.count) || 0), 0)}${vocab.roleUnit}`,
                  },
                  form.kind === "vendor"
                    ? { k: "出店料", v: feeText ?? "書かない" }
                    : { k: vocab.provisionsShort, v: form.provisions.trim() || "なし" },
                ].map((f, i) => (
                  <div key={f.k} className={`min-w-0 px-3.5 py-2.5 ${i % 2 === 1 ? "border-l border-[#f0ede4]" : ""} ${i >= 2 ? "border-t border-[#f0ede4]" : ""}`}>
                    <dt className="text-[10.5px] font-bold text-[#9a8550]">{f.k}</dt>
                    <dd className="mt-0.5 line-clamp-2 font-bold leading-snug text-[#163828]">{f.v}</dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(true)}
                className="flex min-h-[46px] w-full items-center justify-center gap-1.5 border-t border-[#f0ede4] bg-[#fbfaf6] text-[13.5px] font-bold text-[#173f2c] active:bg-[#f4f8f3]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                公開したときの見た目を確かめる
              </button>
            </section>

            {/* 入れた内容：1行ずつの要約。押すとその手順に戻って直せる */}
            <section className="overflow-hidden rounded-[20px] border border-[#e6e2d6] bg-white">
              {[
                {
                  step: 1 as Step,
                  title: "基本情報",
                  ok: !!form.title.trim() && !!form.description.trim(),
                  summary: [
                    form.description.trim() ? form.description.trim().replace(/\s+/g, " ").slice(0, 40) + (form.description.trim().length > 40 ? "…" : "") : "説明が未入力",
                    form.imageUrl.trim() ? "写真あり" : "写真なし",
                    eventText ? `イベント：${eventText}` : null,
                    rolesText !== "—" ? rolesText : null,
                  ]
                    .filter(Boolean)
                    .join("／"),
                },
                {
                  step: 2 as Step,
                  title: "日時・条件",
                  ok: true,
                  summary:
                    [
                      deadlineText ? `しめきり ${deadlineText}` : null,
                      form.capacity ? vocab.capacitySummary(form.capacity) : null,
                      form.items_to_bring.trim() ? `${vocab.itemsShort}：${form.items_to_bring.trim()}` : null,
                      form.provisions.trim() && form.kind === "vendor" ? `${vocab.provisionsShort}：${form.provisions.trim()}` : null,
                    ]
                      .filter(Boolean)
                      .join("／") || "日時と場所は上の要約のとおり",
                },
                {
                  step: 3 as Step,
                  title: "応募フォーム",
                  ok: true,
                  summary: (() => {
                    const items = enabledApplicationFormItems(formConfig);
                    const req = items.filter((i) => i.badge === "required").length;
                    return `${items.length}項目を聞きます（必須 ${req}）：${items
                      .slice(0, 4)
                      .map((i) => i.label)
                      .join("・")}${items.length > 4 ? "…" : ""}`;
                  })(),
                },
              ].map((row) => (
                <button
                  key={row.title}
                  type="button"
                  onClick={() => setStep(row.step)}
                  className="flex w-full items-center gap-3 border-b border-[#f2f0ea] px-4 py-3 text-left last:border-b-0 active:bg-[#fafcf9]"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${row.ok ? "bg-[#e6f4ea] text-[#1f6a42]" : "bg-[#fbe7dc] text-[#b04c22]"}`}
                    aria-hidden
                  >
                    {row.ok ? "✓" : "!"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-[#163828]">{row.title}</span>
                    <span className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[#6b776f]">{row.summary}</span>
                  </span>
                  <span className="shrink-0 text-[12px] font-bold text-[#1f5e3a]">直す ›</span>
                </button>
              ))}
            </section>

            {hasErrors && (
              <div id="recruitment-missing" className="mb-[10px] scroll-mt-28 rounded-[14px] border border-[#f3d3c2] bg-[#fff7f2] p-3">
                <p className="text-[13.5px] font-bold text-[#a8481c]">あと{missingFields.length}つ入れると{isEdit ? "保存" : "公開"}できます</p>
                <p className="mt-0.5 text-[11.5px] text-[#9a6a52]">押すと、その入力欄へ移ります。下書き保存はいつでもできます。</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {missingFields.map((m) => (
                    <button
                      key={m.field}
                      type="button"
                      onClick={() => goToField(m.field)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#f0c2aa] bg-white px-3 text-[12.5px] font-bold text-[#a8481c]"
                    >
                      {m.label}
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6" /></svg>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          )
        )}
      </div>

      <RecruitmentPreviewFullscreen
        role={previewRole}
        open={mobilePreviewOpen}
        onClose={() => setMobilePreviewOpen(false)}
      />

      {/* ── Mobile: Footer nav（「次へ」をいちばん大きく。戻る・下書きは小さく） ── */}
      {!publishDone ? (
        <div className="min-[900px]:hidden sticky bottom-0 z-10 -mx-4 border-t border-[#e8e6e0] bg-white/95 px-3 sm:-mx-6 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] backdrop-blur">
          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="戻る"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white text-[#2f4a3a]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setMobilePreviewOpen(true)}
              className="flex h-12 shrink-0 flex-col items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white px-3 text-[#2f4a3a]"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
              <span className="mt-0.5 text-[10px] font-bold leading-none">見た目</span>
            </button>
            <button
              type="button"
              onClick={saveDraft}
              disabled={!!saving}
              className="flex h-12 shrink-0 flex-col items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white px-3 text-[#2f4a3a] disabled:opacity-50"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /></svg>
              <span className="mt-0.5 text-[10px] font-bold leading-none">{saving === "draft" ? "保存中" : "下書き"}</span>
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[15px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.22)]"
              >
                <span className="truncate">{nextLabel}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0"><polyline points="9 18 15 12 9 6" /></svg>
              </button>
            ) : hasErrors ? (
              <button
                type="button"
                onClick={() => document.getElementById("recruitment-missing")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="flex h-12 min-w-0 flex-1 items-center justify-center rounded-[14px] border border-[#f0c2aa] bg-[#fff7f2] px-3 text-[14px] font-bold text-[#a8481c]"
              >
                あと{missingFields.length}つ入れると{isEdit ? "保存" : "公開"}できます
              </button>
            ) : (
              <button
                type="button"
                onClick={createRecruitment}
                disabled={!!saving}
                className="flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[15px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.22)] disabled:opacity-50"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>
                {primaryLabel}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function NewRecruitmentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-[#888]">
          読み込み中…
        </div>
      }
    >
      <NewRecruitmentPageEntry />
    </Suspense>
  );
}

function NewRecruitmentPageEntry() {
  const searchParams = useSearchParams();
  const previewSuccess = isDevPreviewSuccessQuery(searchParams?.get("previewSuccess"));

  if (previewSuccess) {
    return <NewRecruitmentPageContent />;
  }

  return (
    <OrganizerRegistrationGate>
      <NewRecruitmentPageContent />
    </OrganizerRegistrationGate>
  );
}

/* ── 日時をボタンで選ぶ（募集の開始・終了・しめきり） ── */

const RECRUIT_TIME_PRESETS: [string, string][] = [
  ["9:00", "17:00"],
  ["10:00", "16:00"],
  ["13:00", "18:00"],
  ["17:00", "21:00"],
];

const pad2 = (n: number) => String(n).padStart(2, "0");
/** 「9:00」「09:00:00」→「09:00」 */
const hhmm = (t: string) => {
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  return m ? `${pad2(Number(m[1]))}:${m[2]}` : "";
};
const jstToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const shortMd = (ymd: string) => {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
};

function quickChip(on: boolean) {
  return `inline-flex min-h-[36px] items-center rounded-full border px-3 text-[12.5px] font-bold transition ${
    on ? "border-[#173f2c] bg-[#eef4ef] text-[#173f2c]" : "border-[#e0ddd5] bg-white text-[#5c5a54]"
  }`;
}

function RecruitQuickDates({
  startAt,
  endAt,
  event,
  onChange,
}: {
  startAt: string;
  endAt: string;
  event: OrgEvent | null;
  onChange: (startAt: string, endAt: string) => void;
}) {
  const day = startAt.slice(0, 10);
  const st = startAt.slice(11, 16);
  const en = endAt.slice(11, 16);
  const setDay = (ymd: string) => onChange(`${ymd}T${st || "10:00"}`, `${ymd}T${en || "16:00"}`);
  const setTime = (a: string, b: string) => onChange(`${day}T${hhmm(a)}`, `${day}T${hhmm(b)}`);
  const evStart = event?.start_time ? hhmm(event.start_time) : "";
  const evEnd = event?.end_time ? hhmm(event.end_time) : "";

  return (
    <div className="mt-2 space-y-1.5">
      {event?.date ? (
        <button
          type="button"
          onClick={() => onChange(`${event.date}T${evStart || "10:00"}`, evEnd ? `${event.date}T${evEnd}` : endAt && endAt.slice(0, 10) === event.date ? endAt : "")}
          className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-[12px] border border-[#cfe0d4] bg-[#f3f8f4] px-3 text-[12.5px] font-bold text-[#1f5e3a]"
        >
          イベントの日にそろえる（{shortMd(event.date)}{evStart ? ` ${evStart.replace(/^0/, "")}` : ""}
          {evEnd ? `〜${evEnd.replace(/^0/, "")}` : ""}）
        </button>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {quickEventDates(jstToday()).map((q) => (
          <button key={q.label} type="button" aria-pressed={day === q.ymd} onClick={() => setDay(q.ymd)} className={quickChip(day === q.ymd)}>
            {q.label}
          </button>
        ))}
      </div>
      {day ? (
        <div className="flex flex-wrap gap-1.5">
          {RECRUIT_TIME_PRESETS.map(([a, b]) => {
            const on = st === hhmm(a) && en === hhmm(b) && endAt.slice(0, 10) === day;
            return (
              <button key={a + b} type="button" aria-pressed={on} onClick={() => setTime(a, b)} className={quickChip(on)}>
                {a}〜{b}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function RecruitQuickDeadline({ startAt, value, onChange }: { startAt: string; value: string; onChange: (v: string) => void }) {
  const day = startAt.slice(0, 10);
  if (!day) return null;
  const [y, m, d] = day.split("-").map(Number);
  const before = (n: number) => {
    const dt = new Date(Date.UTC(y!, m! - 1, d! - n));
    return `${dt.toISOString().slice(0, 10)}T23:59`;
  };
  const opts = [
    { label: "1週間前まで", v: before(7) },
    { label: "3日前まで", v: before(3) },
    { label: "前日まで", v: before(1) },
  ].filter((o) => o.v.slice(0, 10) >= jstToday());
  if (opts.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {opts.map((o) => (
        <button key={o.label} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={quickChip(value === o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
