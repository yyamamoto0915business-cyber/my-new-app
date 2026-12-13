"use client";

import { useState } from "react";
import { ChevronDown, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  type ApplicationFormConfig,
  type ApplicationFormFieldDef,
  type CustomQuestion,
  newCustomQuestionId,
} from "@/lib/recruitment-application-form";

/**
 * 募集の応募フォームの設定（PC・スマホ共通）。
 * 項目ごとに「聞かない／任意／必須」を1つ選ぶ（前はチェックとスイッチの2つで分かりにくかった）。
 * 追加の質問は、質問文・答え方・必須を大きなボタンで選び、選択肢は1つずつの欄で足す
 * （前は1つの欄に「、」区切りで、「、」を打つと消えて選択肢を足せなかった）。
 */

type Props = {
  config: ApplicationFormConfig;
  onChange: (next: ApplicationFormConfig) => void;
};

type Ask = "off" | "optional" | "required";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-full bg-[#f1eee5] p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-[32px] whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold transition",
              on
                ? o.value === "off"
                  ? "bg-white text-[#6b6762] shadow-sm"
                  : o.value === "required"
                    ? "bg-[#173f2c] text-[#f6ebc8] shadow-sm"
                    : "bg-white text-[#173f2c] shadow-sm ring-1 ring-[#cfe0d4]"
                : "text-[#8a8678]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const ASK_OPTIONS: { value: Ask; label: string }[] = [
  { value: "off", label: "聞かない" },
  { value: "optional", label: "任意" },
  { value: "required", label: "必須" },
];

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[18px] border border-[#e6e2d6] bg-white">
      <div className="border-b border-[#f0ede4] px-4 pb-2.5 pt-3">
        <h3 className="text-[14px] font-bold text-[#163828]">{title}</h3>
        {hint ? <p className="mt-0.5 text-[12px] text-[#7b877f]">{hint}</p> : null}
      </div>
      <div className="divide-y divide-[#f2f0ea]">{children}</div>
    </section>
  );
}

function FieldRow({
  field,
  onAsk,
  onPlaceholderChange,
}: {
  field: ApplicationFormFieldDef;
  onAsk: (v: Ask) => void;
  onPlaceholderChange?: (v: string) => void;
}) {
  const ask: Ask = !field.enabled ? "off" : field.required ? "required" : "optional";
  return (
    <div className="px-4 py-2.5">
      <div className="flex min-h-[40px] items-center justify-between gap-2">
        <span className={cn("min-w-0 text-[14px] font-semibold", field.enabled ? "text-[#163828]" : "text-[#9aa29c]")}>
          {field.label}
          {field.autoFromProfile ? (
            <span className="ml-1.5 rounded-full bg-[#eef3ea] px-1.5 py-0.5 align-middle text-[10px] font-bold text-[#3a7a10]">
              登録情報から
            </span>
          ) : null}
        </span>
        {field.locked ? (
          <span className="shrink-0 rounded-full bg-[#eef3ea] px-3 py-1.5 text-[12px] font-bold text-[#2f6b4a]">いつも聞く</span>
        ) : (
          <Segmented label={`${field.label}を聞くか`} value={ask} options={ASK_OPTIONS} onChange={onAsk} />
        )}
      </div>
      {field.id === "message" && field.enabled && onPlaceholderChange ? (
        <textarea
          rows={2}
          value={field.placeholder ?? ""}
          onChange={(e) => onPlaceholderChange(e.target.value.replace(/\n/g, ""))}
          placeholder="応募する人への案内（例：お店の紹介をひとこと）"
          aria-label={`${field.label}の案内文`}
          className="mt-1.5 block w-full resize-none rounded-[10px] border border-[#e6e2d6] bg-[#fbfaf6] px-3 py-2 text-[16px] leading-snug outline-none [field-sizing:content] focus:border-[#173f2c] focus:bg-white min-[900px]:text-[13px]"
        />
      ) : null}
    </div>
  );
}

function QuestionCard({
  q,
  index,
  open,
  onToggle,
  onChange,
  onRemove,
}: {
  q: CustomQuestion;
  index: number;
  /** たたんでいるときは1行の要約だけ（質問が多いと縦に長くなるため） */
  open: boolean;
  onToggle: () => void;
  onChange: (next: CustomQuestion) => void;
  onRemove: () => void;
}) {
  const options = q.options ?? [];
  if (!open) {
    const filled = options.filter((o) => o.trim());
    return (
      <button type="button" onClick={onToggle} className="flex min-h-[52px] w-full items-center gap-2 px-4 py-2.5 text-left active:bg-[#fafaf6]">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f4f1e6] text-[11.5px] font-bold text-[#8a6d1f]">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[14px] font-semibold", q.label.trim() ? "text-[#163828]" : "text-[#a3aba5]")}>
            {q.label.trim() || "（質問を入力）"}
          </span>
          <span className="block truncate text-[11.5px] text-[#7b877f]">
            {q.answerType === "select" ? `選んでもらう（${filled.length}つ）` : "自由に書く"}
            {q.answerType === "select" && filled.length > 0 ? `：${filled.join("・")}` : ""}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
            q.required ? "bg-[#173f2c] text-[#f6ebc8]" : "bg-[#f1eee5] text-[#6b6762]",
          )}
        >
          {q.required ? "必須" : "任意"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[#a3ada6]" aria-hidden />
      </button>
    );
  }
  return (
    <div className="space-y-2.5 bg-[#fdfcf8] px-4 py-3.5">
      <div className="flex items-start gap-2">
        <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f4f1e6] text-[11.5px] font-bold text-[#8a6d1f]">
          {index + 1}
        </span>
        <input
          type="text"
          value={q.label}
          onChange={(e) => onChange({ ...q, label: e.target.value })}
          placeholder="質問（例：屋号・お店の名前）"
          aria-label={`質問${index + 1}`}
          className="min-w-0 flex-1 rounded-[10px] border border-[#e6e2d6] bg-[#fbfaf6] px-3 py-2 text-[16px] font-semibold outline-none focus:border-[#173f2c] focus:bg-white min-[900px]:text-[13.5px]"
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`質問${index + 1}を消す`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[#a3958a] hover:bg-[#fdf1ec] hover:text-[#b5482a]"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-8 max-[480px]:pl-0">
        <Segmented
          label="答え方"
          value={q.answerType}
          options={[
            { value: "text", label: "自由に書く" },
            { value: "select", label: "選んでもらう" },
          ]}
          onChange={(answerType) =>
            onChange({
              ...q,
              answerType,
              options: answerType === "select" && options.length === 0 ? ["", ""] : q.options,
            })
          }
        />
        <Segmented
          label="必須かどうか"
          value={q.required ? "required" : "optional"}
          options={[
            { value: "optional", label: "任意" },
            { value: "required", label: "必須" },
          ]}
          onChange={(v) => onChange({ ...q, required: v === "required" })}
        />
      </div>
      {q.answerType === "select" ? (
        <div className="space-y-1.5 pl-8 max-[480px]:pl-0">
          {options.map((opt, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-[#c9c2ad]" aria-hidden />
              <input
                type="text"
                value={opt}
                onChange={(e) => {
                  const next = [...options];
                  next[i] = e.target.value;
                  onChange({ ...q, options: next });
                }}
                placeholder={`選択肢${i + 1}`}
                aria-label={`選択肢${i + 1}`}
                className="min-w-0 flex-1 rounded-[10px] border border-[#e6e2d6] bg-[#fbfaf6] px-3 py-1.5 text-[16px] outline-none focus:border-[#173f2c] focus:bg-white min-[900px]:text-[13px]"
              />
              <button
                type="button"
                onClick={() => onChange({ ...q, options: options.filter((_, j) => j !== i) })}
                aria-label={`選択肢${i + 1}を消す`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#a3958a] hover:bg-[#fdf1ec] hover:text-[#b5482a]"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...q, options: [...options, ""] })}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-dashed border-[#cfc6ab] px-3 text-[12.5px] font-bold text-[#7a5f1c] hover:bg-[#fbf6e9]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            選択肢を追加
          </button>
        </div>
      ) : null}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex min-h-[36px] items-center rounded-full bg-[#173f2c] px-4 text-[12.5px] font-bold text-[#f6ebc8]"
        >
          できた
        </button>
      </div>
    </div>
  );
}

export function ApplicationFormSettingsPc({ config, onChange }: Props) {
  /** 開いている追加の質問（1つだけ。新しく足した質問は開いて出す） */
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);
  const updateField = (id: string, patch: Partial<ApplicationFormFieldDef>) => {
    onChange({
      ...config,
      fields: config.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  };

  const setCustom = (customQuestions: CustomQuestion[]) => {
    onChange({ ...config, customQuestions });
  };

  const bindField = (field: ApplicationFormFieldDef) => (
    <FieldRow
      key={field.id}
      field={field}
      onAsk={(ask) => {
        if (field.locked) return;
        updateField(field.id, { enabled: ask !== "off", required: ask === "required" });
      }}
      onPlaceholderChange={field.id === "message" ? (placeholder) => updateField(field.id, { placeholder }) : undefined}
    />
  );

  const profile = config.fields.filter((f) => f.section === "profile");
  const application = config.fields.filter((f) => f.section === "application");
  const extra = config.fields.filter((f) => f.section === "extra");
  const askedCount =
    config.fields.filter((f) => f.enabled).length + config.customQuestions.filter((q) => q.label.trim()).length;

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[16px] font-bold text-[#163828]">応募フォームの設定</h2>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#6b776f]">
          応募する人に聞くことを選びます（いま {askedCount} 項目）。あとから変えられます。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 min-[1100px]:grid-cols-2">
        <Section title="基本プロフィール" hint="名前は登録情報から。電話・年齢などは応募のときに入力">
          {profile.map(bindField)}
        </Section>

        <Section title="今回の応募について" hint="この募集ごとに聞くこと">
          {application.map(bindField)}
        </Section>

        <Section title="確認すること">{extra.map(bindField)}</Section>

        <section className="overflow-hidden rounded-[18px] border border-[#e6e2d6] bg-white">
          <div className="border-b border-[#f0ede4] px-4 pb-2.5 pt-3">
            <h3 className="text-[14px] font-bold text-[#163828]">追加の質問</h3>
            <p className="mt-0.5 text-[12px] text-[#7b877f]">ほかに聞きたいことがあれば足せます</p>
          </div>
          {config.customQuestions.length > 0 ? (
            <div className="divide-y divide-[#f2f0ea]">
              {config.customQuestions.map((q, index) => (
                <QuestionCard
                  key={q.id}
                  q={q}
                  index={index}
                  open={openQuestionId === q.id}
                  onToggle={() => setOpenQuestionId((id) => (id === q.id ? null : q.id))}
                  onChange={(nextQ) => {
                    const next = [...config.customQuestions];
                    next[index] = nextQ;
                    setCustom(next);
                  }}
                  onRemove={() => setCustom(config.customQuestions.filter((x) => x.id !== q.id))}
                />
              ))}
            </div>
          ) : null}
          <div className="px-4 py-3">
            <button
              type="button"
              onClick={() => {
                const id = newCustomQuestionId();
                setCustom([...config.customQuestions, { id, label: "", answerType: "text", required: false }]);
                setOpenQuestionId(id);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-[#cfc6ab] text-[13.5px] font-bold text-[#7a5f1c] hover:bg-[#fbf6e9]"
            >
              <Plus className="h-4 w-4" aria-hidden />
              質問を追加
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
