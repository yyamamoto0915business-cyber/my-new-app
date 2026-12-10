"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { PREFECTURES, REGIONS } from "@/lib/prefectures";

type ProfileTab = "participant" | "organizer";

/** スマホ用の入力欄。16px 未満だと iPhone がタップ時に拡大してしまう */
const M_INP =
  "w-full px-[14px] py-[12px] rounded-[12px] border border-[#DEDAD2] bg-[#F5F4EF] text-[16px] text-[#18181a] outline-none placeholder:text-[#b5b2ac] disabled:text-[#8c8a84] disabled:cursor-not-allowed focus:border-[#1f5e3a] focus:bg-white transition-[border-color,background]";

const INP_PC =
  "w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] text-[#18181a] outline-none placeholder:text-[#A0AEC0] disabled:cursor-not-allowed disabled:bg-[#F7FAFC] disabled:text-[#8c8a84] focus:border-[#2B3A6B] focus:shadow-[0_0_0_2px_rgba(43,58,107,.08)] transition-[border-color,box-shadow]";

/** PC プロフィール編集 — モック準拠の色 */
const PC = {
  page: "#F0F4F8",
  card: "#FFFFFF",
  border: "#E2E8F0",
  ink: "#1A202C",
  muted: "#718096",
  navy: "#2B3A6B",
  green: "#48BB78",
  greenHover: "#38A169",
  pro: "#ED8936",
  proSoft: "#FFFAF0",
  inset: "#F7FAFC",
  infoBlue: "#EBF8FF",
  infoBlueBorder: "#BEE3F8",
  infoBlueInk: "#2C5282",
  infoTeal: "#E6FFFA",
  infoTealBorder: "#B2F5EA",
  infoTealInk: "#285E61",
  infoGreen: "#F0FFF4",
  infoGreenBorder: "#9AE6B4",
  infoGreenInk: "#276749",
} as const;

function CheckIco({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function UploadIco() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
function CamIco() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}
function ImgIco({ stroke = "currentColor" }: { stroke?: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function Opt({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[9px] min-[900px]:text-[10px] text-[#8c8a84] px-[6px] min-[900px]:px-[7px] py-[1px] bg-[#F5F4EF] rounded-[20px] border-[0.5px] border-[#DEDAD2]">
      {children}
    </span>
  );
}
function Fl({ opt, children }: { opt?: boolean; children: React.ReactNode }) {
  return (
    <div className="text-[12px] font-[500] mb-[5px] flex items-center gap-[5px]">
      {children}
      {opt && <Opt>任意</Opt>}
    </div>
  );
}
function Fh({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] text-[#8c8a84] mt-[3px] leading-[1.5]">{children}</div>;
}
function MCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-[12px] border border-[#DEDAD2] p-[14px] mb-[10px] shadow-[0_1px_3px_rgba(0,0,0,.05),0_2px_8px_rgba(0,0,0,.06)]">
      {children}
    </div>
  );
}
function MCardTitle({ color, children }: { color?: string; children: React.ReactNode }) {
  return (
    <div className="text-[13px] font-[600] mb-[3px] flex items-center gap-[6px]" style={color ? { color } : undefined}>
      {children}
    </div>
  );
}
function MCardSub({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] text-[#8c8a84] mb-[12px] leading-[1.5]">{children}</div>;
}
function MToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 text-[12px] font-[500] text-[#52504c]"
    >
      {checked ? "公開する" : "公開しない"}
      <span className={["relative h-[26px] w-[44px] rounded-full transition-colors", checked ? "bg-[#4fa82a]" : "bg-[#D6D3CC]"].join(" ")}>
        <span className={["absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[21px]" : "left-[3px]"].join(" ")} />
      </span>
    </button>
  );
}
function MField({ children }: { children: React.ReactNode }) {
  return <div className="mb-[12px] last:mb-0">{children}</div>;
}

/** Instagram 風：左に項目名・右に入力欄が並ぶフラットな行 */
function IgRow({ label, children, top }: { label: string; children: React.ReactNode; top?: boolean }) {
  return (
    <div className="flex items-start pl-4">
      <div className={["w-[104px] shrink-0 text-[15px] text-[#18181a]", top ? "pt-[14px]" : "pt-[14px]"].join(" ")}>{label}</div>
      <div className="min-w-0 flex-1 border-b border-[#ECEAE4] pr-4">{children}</div>
    </div>
  );
}
const IG_INP =
  "block w-full bg-transparent py-[14px] text-[16px] leading-[1.4] text-[#18181a] outline-none placeholder:text-[#b5b2ac]";
/** 都道府県の選択肢。前に自由入力で入れた値（例：東京都渋谷区）も、消えないよう残す */
function RegionOptions({ value }: { value: string }) {
  const extra = value && !(PREFECTURES as readonly string[]).includes(value) ? value : null;
  return (
    <>
      <option value="">選択してください</option>
      {extra ? <option value={extra}>{extra}</option> : null}
      {PREFECTURES.map((pref) => (
        <option key={pref} value={pref}>{pref}</option>
      ))}
    </>
  );
}

/** スマホ用の都道府県えらび：下から出るシートに、地域ごとの大きなボタンを並べて1タップで選ぶ */
function RegionSheetField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const extra = value && !(PREFECTURES as readonly string[]).includes(value) ? value : null;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const pick = (v: string) => { onChange(v); setOpen(false); };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={[IG_INP, "flex cursor-pointer items-center justify-between text-left", value ? "" : "!text-[#b5b2ac]"].join(" ")}
        aria-haspopup="dialog"
        aria-label="地域（都道府県）を選ぶ"
      >
        <span className="truncate">{value || "選択してください"}</span>
        <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#b5b2ac" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[200] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="地域を選ぶ">
          <button type="button" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-label="閉じる" />
          <div className="relative mx-auto flex max-h-[82dvh] w-full max-w-[600px] flex-col rounded-t-[20px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,.18)]">
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#DEDAD2]" aria-hidden />
            <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-2">
              <div className="text-[16px] font-[700] text-[#18181a]">地域を選ぶ</div>
              <button type="button" onClick={() => setOpen(false)} className="px-2 py-1 text-[14px] font-[600] text-[#8c8a84]">
                閉じる
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(20px,env(safe-area-inset-bottom,0px))]">
              {extra ? (
                <div className="mb-3">
                  <div className="mb-1.5 text-[12px] font-[700] text-[#8a9a90]">いまの入力</div>
                  <button
                    type="button"
                    onClick={() => pick(extra)}
                    className="min-h-[46px] w-full rounded-[12px] border border-[#2F8F57] bg-[#EAF6EF] px-3 text-left text-[14px] font-[600] text-[#1f5e3a]"
                  >
                    {extra}
                  </button>
                </div>
              ) : null}
              {REGIONS.map((r) => (
                <div key={r.id} className="mb-3">
                  <div className="mb-1.5 text-[12px] font-[700] text-[#8a9a90]">{r.label}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {r.prefectures.map((pref) => {
                      const on = pref === value;
                      return (
                        <button
                          key={pref}
                          type="button"
                          onClick={() => pick(pref)}
                          aria-pressed={on}
                          className={[
                            "min-h-[46px] rounded-[12px] border px-1 text-[14px] transition-colors",
                            on
                              ? "border-[#2F8F57] bg-[#2F8F57] font-[700] text-white"
                              : "border-[#DEDAD2] bg-[#FAFAF8] font-[500] text-[#18181a] active:bg-[#EAF6EF]",
                          ].join(" ")}
                        >
                          {pref}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {value ? (
                <button
                  type="button"
                  onClick={() => pick("")}
                  className="mt-1 w-full rounded-[12px] border border-[#DEDAD2] py-3 text-[14px] font-[600] text-[#8c8a84] active:bg-[#F5F4EF]"
                >
                  未設定にする
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function IgSection({ title, note }: { title: string; note?: string }) {
  return (
    <div className="border-t-[8px] border-[#F5F4EF] px-4 pb-1 pt-4">
      <div className="text-[15px] font-bold text-[#18181a]">{title}</div>
      {note ? <p className="mt-1 text-[12px] leading-[1.6] text-[#8c8a84]">{note}</p> : null}
    </div>
  );
}

function AvatarImg({ url, size, rounded = "full", initials = "?" }: {
  url: string; size: number; rounded?: "full" | "10"; initials?: string;
}) {
  const [err, setErr] = useState(false);
  const br = rounded === "full" ? "50%" : "10px";
  const bg = rounded === "10" ? "#2B3A6B" : "#5a8a70";
  if (url && !err) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" width={size} height={size} onError={() => setErr(true)}
        style={{ width: size, height: size, borderRadius: br, objectFit: "cover", display: "block" }} />
    );
  }
  return (
    <div style={{ width: size, height: size, borderRadius: br, background: bg, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: Math.floor(size * 0.3), fontWeight: 700 }}>
      {initials.slice(0, 2)}
    </div>
  );
}

function CoverPreview({ url, height }: { url: string; height: number }) {
  const [err, setErr] = useState(false);
  if (url && !err) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" onError={() => setErr(true)}
        style={{ width: "100%", height, borderRadius: 8, objectFit: "cover", display: "block", border: "1px solid #DEDAD2" }} />
    );
  }
  return (
    <div style={{ width: "100%", height, borderRadius: 8, background: "#3a6a50", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #DEDAD2" }}>
      <ImgIco stroke="rgba(255,255,255,.5)" />
    </div>
  );
}

function PcSectionTitle({ icBg, icon, opt, children }: { icBg: string; icon: React.ReactNode; opt?: string; children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md" style={{ background: icBg }}>
        {icon}
      </div>
      <span className="text-[13px] font-semibold" style={{ color: PC.ink }}>{children}</span>
      {opt && <Opt>{opt}</Opt>}
    </div>
  );
}

const PC_CARD =
  "rounded-[12px] border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,.04),0_2px_8px_rgba(15,23,42,.04)]";

function PcCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`${PC_CARD} ${className ?? ""}`} style={{ borderColor: PC.border, backgroundColor: PC.card }}>
      {children}
    </div>
  );
}

function PcCol({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain ${className ?? ""}`}>
      {children}
    </div>
  );
}

function PcField({
  label,
  hint,
  opt,
  children,
}: {
  label: string;
  hint?: string;
  opt?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1 text-[12px] font-medium" style={{ color: PC.ink }}>
        {label}
        {opt && <Opt>任意</Opt>}
      </div>
      {children}
      {hint ? <p className="text-[10px] leading-snug" style={{ color: PC.muted }}>{hint}</p> : null}
    </div>
  );
}

function PcIconBlock({
  label,
  url,
  onFile,
  onCamera,
  urlValue,
  onUrlChange,
  rounded = "full",
  initials = "?",
}: {
  label: string;
  url: string;
  onFile: () => void;
  onCamera: () => void;
  urlValue: string;
  onUrlChange: (v: string) => void;
  rounded?: "full" | "10";
  initials?: string;
}) {
  return (
    <div className="rounded-[8px] border p-2" style={{ borderColor: PC.border, backgroundColor: PC.inset }}>
      <div className="mb-1 text-[11px] font-semibold" style={{ color: PC.ink }}>{label}</div>
      <div className="mb-1.5 flex items-center gap-2">
        <div
          className="shrink-0 overflow-hidden border border-[#DEDAD2]"
          style={{ width: 36, height: 36, borderRadius: rounded === "full" ? "50%" : "8px" }}
        >
          <AvatarImg url={url} size={36} rounded={rounded} initials={initials} />
        </div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={onFile}
            className="flex items-center gap-0.5 rounded-[6px] border bg-white px-2 py-1 text-[10px] transition-colors hover:bg-[#EDF2F7]"
            style={{ borderColor: PC.border, color: PC.ink }}
          >
            <UploadIco /> アルバム
          </button>
          <button
            type="button"
            onClick={onCamera}
            className="flex items-center gap-0.5 rounded-[6px] border bg-white px-2 py-1 text-[10px] transition-colors hover:bg-[#EDF2F7]"
            style={{ borderColor: PC.border, color: PC.ink }}
          >
            <CamIco /> カメラ
          </button>
        </div>
      </div>
      <input
        type="text"
        value={urlValue}
        onChange={(e) => onUrlChange(e.target.value)}
        placeholder="または URL を入力"
        className={INP_PC}
      />
    </div>
  );
}

function PcProgressList({
  items,
}: {
  items: { label: string; done: boolean; st: string }[];
}) {
  return (
    <div className="mt-2 overflow-hidden rounded-[8px] border" style={{ borderColor: PC.border, backgroundColor: PC.inset }}>
      {items.map(({ label, done, st }) => (
        <div
          key={label}
          className="flex items-center gap-1.5 border-b px-2 py-1.5 last:border-0"
          style={{ borderColor: PC.border }}
        >
          <div
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: done ? PC.green : "#CBD5E0" }}
          />
          <div className="min-w-0 flex-1 truncate text-[11px]" style={{ color: PC.ink }}>{label}</div>
          <div
            className="shrink-0 text-[10px] font-medium"
            style={{ color: done ? PC.green : PC.muted }}
          >
            {st}
          </div>
        </div>
      ))}
    </div>
  );
}

function InfoBalloonDecor() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" fill="none" aria-hidden className="text-[#90CDF4]">
      <ellipse cx="52" cy="18" rx="14" ry="16" fill="currentColor" opacity="0.35" />
      <path d="M52 34v6" stroke="currentColor" strokeWidth="1.5" opacity="0.4" />
      <rect x="48" y="40" width="8" height="5" rx="1" fill="currentColor" opacity="0.3" />
      <ellipse cx="30" cy="28" rx="11" ry="13" fill="currentColor" opacity="0.25" />
      <path d="M30 41v5" stroke="currentColor" strokeWidth="1.2" opacity="0.35" />
      <ellipse cx="58" cy="42" rx="8" ry="6" fill="currentColor" opacity="0.2" />
      <ellipse cx="18" cy="38" rx="7" ry="5" fill="currentColor" opacity="0.18" />
      <circle cx="45" cy="12" r="3" fill="currentColor" opacity="0.2" />
      <circle cx="62" cy="8" r="2.5" fill="currentColor" opacity="0.15" />
    </svg>
  );
}

function InfoPrivacyDecor() {
  return (
    <svg width="64" height="56" viewBox="0 0 64 56" fill="none" aria-hidden>
      <path
        d="M38 8c-6 0-11 4-11 10v4h-3v6h28v-6h-3v-4c0-6-5-10-11-10z"
        fill="#9AE6B4"
        opacity="0.45"
      />
      <rect x="30" y="26" width="16" height="12" rx="2" fill="#ECC94B" opacity="0.55" />
      <circle cx="38" cy="32" r="2.5" fill="#D69E2E" opacity="0.7" />
      <path
        d="M48 38c4 6 8 10 12 14"
        stroke="#68D391"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.5"
      />
      <ellipse cx="54" cy="48" rx="6" ry="4" fill="#9AE6B4" opacity="0.35" />
      <ellipse cx="50" cy="44" rx="4" ry="3" fill="#68D391" opacity="0.3" />
    </svg>
  );
}

function PcInfoCallout({
  variant,
  title,
  children,
}: {
  variant: "blue" | "green";
  title: string;
  children: React.ReactNode;
}) {
  const isBlue = variant === "blue";
  const border = isBlue ? PC.infoBlueBorder : PC.infoGreenBorder;
  const bg = isBlue ? PC.infoBlue : PC.infoGreen;
  const titleColor = isBlue ? PC.infoBlueInk : PC.infoGreenInk;
  const bodyColor = isBlue ? "#4A5568" : "#4A5568";

  const icon = isBlue ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3182CE" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38A169" strokeWidth="2" strokeLinecap="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );

  return (
    <div
      className="relative overflow-hidden rounded-[12px] border"
      style={{ borderColor: border, backgroundColor: bg }}
    >
      <div className="relative z-[1] px-3.5 py-3 pr-[4.5rem]">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 shrink-0">{icon}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold leading-tight" style={{ color: titleColor }}>
              {title}
            </div>
            <p className="mt-1.5 text-[11px] leading-[1.65]" style={{ color: bodyColor }}>
              {children}
            </p>
          </div>
        </div>
      </div>
      <div
        className="pointer-events-none absolute right-1 top-1/2 z-0 -translate-y-1/2 opacity-70"
        aria-hidden
      >
        {isBlue ? <InfoBalloonDecor /> : <InfoPrivacyDecor />}
      </div>
    </div>
  );
}

function SnsRow({ bg, icon, value, onChange, placeholder }: {
  bg: string; icon: React.ReactNode; value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <div className="flex items-center gap-[8px] flex-shrink-0">
      <div className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center flex-shrink-0" style={{ background: bg }}>{icon}</div>
      <input type="url" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={INP_PC} />
    </div>
  );
}

function ProfileEditPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useSupabaseUser();
  const fromSignup = searchParams.get("from") === "signup";
  const tabParam = searchParams.get("tab");
  // 主催者モード（/organizer/settings/profile）では主催者のプロフィールだけ、
  // 利用者モード（/profile/edit）では参加者のプロフィールだけを出す。タブで行き来はしない
  const pathname = usePathname();
  const organizerRoute = pathname?.startsWith("/organizer/") ?? false;
  const asParam = searchParams.get("as");
  const registerAs =
    asParam === "individual" || asParam === "organization" ? asParam : null;
  const orgNameLabel =
    registerAs === "individual"
      ? "お名前・活動名"
      : registerAs === "organization"
        ? "団体名"
        : "団体名・主催者名";
  const orgNamePlaceholder =
    registerAs === "individual"
      ? "例：山田太郎 / まち歩きクラブ"
      : registerAs === "organization"
        ? "例：地域振興会 / ○○実行委員会"
        : "例：地域振興会 / 山田太郎";

  const tab: ProfileTab = organizerRoute ? "organizer" : "participant";
  const [loading, setLoading] = useState(true);
  const [pSaving, setPSaving] = useState(false);
  const [oSaving, setOSaving] = useState(false);
  const [pError, setPError] = useState<string | null>(null);
  const [pSuccess, setPSuccess] = useState(false);
  const [oError, setOError] = useState<string | null>(null);
  const [oSuccess, setOSuccess] = useState(false);
  const [noSupabase, setNoSupabase] = useState(false);
  const [isOrganizer, setIsOrganizer] = useState(false);
  const [organizerId, setOrganizerId] = useState<string | null>(null);

  // Participant fields
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [region, setRegion] = useState("");
  const [bio, setBio] = useState("");
  const [pAvatarUrl, setPAvatarUrl] = useState("");

  // Organizer fields
  const [organizationName, setOrganizationName] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [orgBio, setOrgBio] = useState("");
  const [activityArea, setActivityArea] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [orgAvatarUrl, setOrgAvatarUrl] = useState("");
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [publicEmail, setPublicEmail] = useState("");
  const [publicPhone, setPublicPhone] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const pFileRef = useRef<HTMLInputElement>(null);
  const pCamRef = useRef<HTMLInputElement>(null);
  const orgAvatarRef = useRef<HTMLInputElement>(null);
  const orgCoverRef = useRef<HTMLInputElement>(null);
  const orgGalleryRef = useRef<HTMLInputElement>(null);

  // 「保存しました」は少し見せてから元の「保存する」に戻す
  useEffect(() => {
    if (!pSuccess && !oSuccess) return;
    const t = window.setTimeout(() => {
      setPSuccess(false);
      setOSuccess(false);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [pSuccess, oSuccess]);

  // 前のリンク（/profile/edit?tab=organizer）は主催者モードのプロフィールへ移す（from・as はそのまま渡す）
  useEffect(() => {
    if (organizerRoute || tabParam !== "organizer") return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    const qs = params.toString();
    router.replace(`/organizer/settings/profile${qs ? `?${qs}` : ""}`);
  }, [organizerRoute, tabParam, searchParams, router]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) { setNoSupabase(true); setLoading(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser || cancelled) { setLoading(false); return; }
        setEmail(authUser.email ?? "");
        const { data: profile } = await supabase
          .from("profiles")
          .select("display_name, participant_avatar_url, avatar_url, organizer_avatar_url, active_profile_role, phone, address, region, bio")
          .eq("id", authUser.id)
          .single();
        if (!cancelled && profile) {
          setDisplayName((profile.display_name as string) ?? "");
          setPAvatarUrl((profile.participant_avatar_url as string) ?? (profile.avatar_url as string) ?? "");
          setPhone((profile.phone as string) ?? "");
          setAddress((profile.address as string) ?? "");
          setRegion((profile.region as string) ?? "");
          setBio((profile.bio as string) ?? "");
        }
        const { data: org } = await supabase
          .from("organizers")
          .select("id, organization_name")
          .eq("profile_id", authUser.id)
          .maybeSingle();
        if (!cancelled && org) {
          setIsOrganizer(true);
          setOrganizerId(org.id as string);
          setOrganizationName((org.organization_name as string) ?? "");
          const { data: op } = await supabase
            .from("organizer_profiles")
            .select("avatar_url, short_bio, bio, activity_area, cover_image_url, gallery_images, website_url, instagram_url, x_url, facebook_url, public_email, public_phone, show_email, show_phone")
            .eq("organizer_id", org.id)
            .maybeSingle();
          if (!cancelled && op) {
            // 主催者のプロフィール画像がまだなく、前の「主催者モードのアイコン」がある人は、それを引き継いで出す
            setOrgAvatarUrl((op.avatar_url as string) || (profile?.organizer_avatar_url as string) || "");
            setShortBio((op.short_bio as string) ?? "");
            setOrgBio((op.bio as string) ?? "");
            setActivityArea((op.activity_area as string) ?? "");
            setCoverImageUrl((op.cover_image_url as string) ?? "");
            setGalleryImages(Array.isArray(op.gallery_images) ? (op.gallery_images as string[]) : []);
            setWebsiteUrl((op.website_url as string) ?? "");
            setInstagramUrl((op.instagram_url as string) ?? "");
            setXUrl((op.x_url as string) ?? "");
            setFacebookUrl((op.facebook_url as string) ?? "");
            setPublicEmail((op.public_email as string) ?? "");
            setPublicPhone((op.public_phone as string) ?? "");
            setShowEmail(Boolean(op.show_email));
            setShowPhone(Boolean(op.show_phone));
          } else if (!cancelled && profile?.organizer_avatar_url) {
            setOrgAvatarUrl(profile.organizer_avatar_url as string);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const uploadToStorage = useCallback(async (bucket: string, path: string, file: File): Promise<string> => {
    const supabase = createClient();
    if (!supabase) throw new Error("ストレージが利用できません");
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
    if (error) throw error;
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }, []);

  const handlePAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !user?.id) return;
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const url = await uploadToStorage("avatars", `${user.id}/participant/avatar.${ext}`, file);
      setPAvatarUrl(url);
    } catch (err) { setPError(err instanceof Error ? err.message : "アップロードに失敗しました"); }
  };
  const handleOrgAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !user?.id) return;
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const url = await uploadToStorage("organizer-avatars", `${user.id}/organizer-avatar.${ext}`, file);
      setOrgAvatarUrl(url);
    } catch (err) { setOError(err instanceof Error ? err.message : "アップロードに失敗しました"); }
  };
  const handleOrgCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !user?.id) return;
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const url = await uploadToStorage("organizer-covers", `${user.id}/organizer-cover.${ext}`, file);
      setCoverImageUrl(url);
    } catch (err) { setOError(err instanceof Error ? err.message : "アップロードに失敗しました"); }
  };
  const handleOrgGalleryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(f => f.type.startsWith("image/"));
    e.target.value = "";
    if (!files.length || !user?.id) return;
    const toUpload = files.slice(0, 6 - galleryImages.length);
    if (!toUpload.length) { setOError("ギャラリー画像は最大6枚までです"); return; }
    try {
      const urls: string[] = [];
      for (const file of toUpload) {
        const ext = file.name.split(".").pop() || "jpg";
        const url = await uploadToStorage("organizer-gallery", `${user.id}/${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`, file);
        urls.push(url);
      }
      setGalleryImages(prev => [...prev, ...urls].slice(0, 6));
    } catch (err) { setOError(err instanceof Error ? err.message : "アップロードに失敗しました"); }
  };

  const saveParticipant = async () => {
    setPError(null); setPSuccess(false); setPSaving(true);
    const supabase = createClient();
    if (!supabase || !user?.id) { setPError("ログインが必要です"); setPSaving(false); return; }
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id, email: email || null, display_name: displayName || null,
        // 主催者のアイコンは主催者モードのプロフィールで設定するので、ここでは書き換えない
        avatar_url: pAvatarUrl || null, participant_avatar_url: pAvatarUrl || null,
        phone: phone.trim() || null, address: address.trim() || null,
        region: region.trim() || null, bio: bio.trim() || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (error) throw error;
      await supabase.auth.updateUser({ data: { display_name: displayName || undefined } });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("mg:profile-avatar-updated"));
      }
      setPSuccess(true);
      if (fromSignup) {
        router.push("/");
        router.refresh();
        return;
      }
    } catch (err) { setPError(err instanceof Error ? err.message : "保存に失敗しました"); }
    finally { setPSaving(false); }
  };

  const saveOrganizer = async () => {
    if (!organizerId) { setOError("主催者情報が取得できていません"); return; }
    setOError(null); setOSuccess(false); setOSaving(true);
    const supabase = createClient();
    if (!supabase || !user?.id) { setOError("ログインが必要です"); setOSaving(false); return; }
    try {
      const orgName = organizationName.trim();
      if (!orgName) throw new Error(`${orgNameLabel}は必須です`);
      await supabase.from("organizers").update({ organization_name: orgName, updated_at: new Date().toISOString() }).eq("profile_id", user.id);
      // 主催者のアイコンは1つにまとめる：プロフィール画像を、チャットで主催者として話すときのアイコンにも使う
      await supabase
        .from("profiles")
        .update({ organizer_avatar_url: orgAvatarUrl || null, updated_at: new Date().toISOString() })
        .eq("id", user.id);
      const { error } = await supabase.from("organizer_profiles").upsert({
        organizer_id: organizerId, avatar_url: orgAvatarUrl || null,
        short_bio: shortBio.trim() || null, bio: orgBio.trim() || null,
        activity_area: activityArea.trim() || null,
        cover_image_url: coverImageUrl || null, gallery_images: galleryImages,
        website_url: websiteUrl.trim() || null, instagram_url: instagramUrl.trim() || null,
        x_url: xUrl.trim() || null, facebook_url: facebookUrl.trim() || null,
        public_email: publicEmail.trim() || null, public_phone: publicPhone.trim() || null,
        show_email: showEmail, show_phone: showPhone, updated_at: new Date().toISOString(),
      }, { onConflict: "organizer_id" });
      if (error) throw error;
      setOSuccess(true);
      if (fromSignup) {
        router.push("/");
        router.refresh();
        return;
      }
    } catch (err) { setOError(err instanceof Error ? err.message : "保存に失敗しました"); }
    finally { setOSaving(false); }
  };

  const goBackOrSkip = () => {
    if (fromSignup) {
      router.push("/");
      return;
    }
    router.push(organizerRoute ? "/organizer/settings" : "/profile");
  };

  const initials = displayName.trim().slice(0, 2) || "?";
  if (loading) return (
    <div className="flex min-h-screen-dvh items-center justify-center">
      <p className="text-[13px] text-[#8c8a84]">読み込み中...</p>
    </div>
  );
  if (noSupabase) return (
    <div className="flex min-h-screen-dvh items-center justify-center p-6">
      <p className="text-[13px] text-[#8c8a84]">Supabase の設定が必要です</p>
    </div>
  );

  return (
    <div className="mg-profile-mobile-page flex min-h-0 w-full flex-1 flex-col bg-[#EDECE7] max-[899px]:h-dvh max-[899px]:max-h-dvh max-[899px]:overflow-hidden min-[900px]:mx-0 min-[900px]:mt-0 min-[900px]:h-full min-[900px]:max-h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[900px]:w-full min-[900px]:overflow-hidden">
      {/* Hidden file inputs */}
      <input ref={pFileRef} type="file" accept="image/*" className="hidden" onChange={handlePAvatarFile} />
      <input ref={pCamRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePAvatarFile} />
      <input ref={orgAvatarRef} type="file" accept="image/*" className="hidden" onChange={handleOrgAvatarFile} />
      <input ref={orgCoverRef} type="file" accept="image/*" className="hidden" onChange={handleOrgCoverFile} />
      <input ref={orgGalleryRef} type="file" accept="image/*" multiple className="hidden" onChange={handleOrgGalleryFiles} />

      {/* ══ MOBILE — 1ページで全部編集でき、下の「保存する」1つで保存する ══ */}
      {/* タブレット縦（640〜899px）では横に伸ばさず、真ん中に 600px の幅でまとめる */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden min-[640px]:mx-auto min-[640px]:w-full min-[640px]:max-w-[600px] min-[640px]:border-x min-[640px]:border-[#DEDAD2] min-[640px]:bg-white min-[900px]:hidden">
        {/* Header（グローバル MobileTopHeader 非表示のため safe-area をここで確保）。Instagram と同じく、真ん中にタイトル・右上に「完了」 */}
        <div className="grid shrink-0 grid-cols-[72px_1fr_72px] items-center border-b border-[#ECEAE4] bg-white px-3 pb-2 pt-[max(8px,env(safe-area-inset-top,0px))]">
          <button
            type="button"
            onClick={goBackOrSkip}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,.12)] active:bg-[#F5F4EF]"
            aria-label={fromSignup ? "あとで整える" : "戻る"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#18181a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <div className="truncate text-center text-[16px] font-[700] text-[#18181a]">
            {fromSignup ? "プロフィールを登録" : "プロフィールを編集"}
          </div>
          <div className="flex justify-end">
            {tab === "participant" ? (
              <button
                type="button"
                onClick={saveParticipant}
                disabled={pSaving}
                className="px-2 py-2 text-[15px] font-[700] text-[#2F8F57] disabled:opacity-50"
              >
                {pSaving ? "保存中…" : pSuccess ? "保存しました" : "完了"}
              </button>
            ) : fromSignup ? (
              <button type="button" onClick={goBackOrSkip} className="px-2 py-2 text-[12px] font-[500] text-[#8c8a84]">
                あとで
              </button>
            ) : null}
          </div>
        </div>

        {fromSignup ? (
          <p className="shrink-0 bg-[#F5F4EF] px-3 py-2 text-center text-[12px] leading-snug text-[#52504c]">
            はじめのプロフィール設定です。空いている項目はあとからでも大丈夫です
          </p>
        ) : null}

        <div className={["min-h-0 flex-1 overflow-y-auto overscroll-contain", tab === "participant" ? "bg-white" : "px-3 pb-4 pt-3"].join(" ")}>
          {tab === "participant" ? (
            <>
              {pError ? (
                <p className="px-4 pb-1 pt-3 text-center text-[12px] text-red-600" role="alert">{pError}</p>
              ) : null}

              {/* アイコン：真ん中に大きく、下に青（緑）のリンク */}
              <div className="flex flex-col items-center px-4 pb-5 pt-5">
                <button
                  type="button"
                  onClick={() => pFileRef.current?.click()}
                  className="rounded-full"
                  aria-label="アイコンの写真を変える"
                >
                  <AvatarImg url={pAvatarUrl} size={92} initials={initials} />
                </button>
                <div className="mt-3 flex items-center gap-2 text-[14px] font-[600] text-[#2F8F57]">
                  <button type="button" onClick={() => pFileRef.current?.click()}>写真を編集</button>
                  <span className="text-[#c5c2ba]" aria-hidden>・</span>
                  <button type="button" onClick={() => pCamRef.current?.click()}>撮影する</button>
                </div>
              </div>

              <div className="border-t border-[#ECEAE4]">
                <IgRow label="名前">
                  <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="例: 山田 太郎" className={IG_INP} autoComplete="nickname" enterKeyHint="next" />
                </IgRow>
                <IgRow label="自己紹介">
                  <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="好きなこと、よく行く場所など" rows={4} maxLength={300} className={IG_INP + " resize-none leading-[1.6]"} />
                  <div className="-mt-1 pb-2 text-right text-[11px] text-[#b5b2ac]">{bio.length} / 300</div>
                </IgRow>
                <IgRow label="地域">
                  <RegionSheetField value={region} onChange={setRegion} />
                </IgRow>
              </div>
              <p className="px-4 pb-4 pt-2 text-[12px] leading-[1.6] text-[#8c8a84]">
                名前は、投稿やイベントの申し込みで表示されます。地域はマイページのプロフィールに表示されます。
              </p>

              <IgSection
                title="連絡先"
                note="プロフィールには表示されません。電話番号は、ボランティアの応募のときに自動で入ります。"
              />
              <div>
                <IgRow label="メール">
                  <div className="py-[14px] text-[16px] leading-[1.4] text-[#8c8a84]">
                    <span className="break-all">{email || "—"}</span>
                    <span className="mt-0.5 block text-[11px] text-[#b5b2ac]">ここでは変えられません</span>
                  </div>
                </IgRow>
                <IgRow label="電話番号">
                  <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="例: 090-1234-5678" className={IG_INP} autoComplete="tel" />
                </IgRow>
                <IgRow label="住所">
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="例: 〇〇町1-2-3" className={IG_INP} autoComplete="street-address" />
                </IgRow>
              </div>
              <div className="h-6" />
            </>
          ) : !isOrganizer ? (
            <MCard>
              <MCardTitle>主催者登録が必要です</MCardTitle>
              <MCardSub>主催者プロフィールを編集するには、先に主催者登録を完了してください。</MCardSub>
              <Link
                href="/organizer/register"
                className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-[12px] bg-[#c8a84b] px-4 text-[14px] font-[600] text-white"
              >
                活動者登録をはじめる
              </Link>
            </MCard>
          ) : (
            <>
              {/* カバーとプロフィール画像（公開ページの見え方に近い形） */}
              <div className="mb-[10px] overflow-hidden rounded-[12px] border border-[#DEDAD2] bg-white shadow-[0_1px_3px_rgba(0,0,0,.05),0_2px_8px_rgba(0,0,0,.06)]">
                <button type="button" onClick={() => orgCoverRef.current?.click()} className="relative block w-full" aria-label="カバー画像を変える">
                  <CoverPreview url={coverImageUrl} height={128} />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-[600] text-white">
                    <CamIco /> カバーを変える
                  </span>
                </button>
                <div className="flex items-end gap-3 px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => orgAvatarRef.current?.click()}
                    className="relative -mt-8 flex-shrink-0 rounded-[14px] border-[3px] border-white bg-white shadow-[0_2px_8px_rgba(0,0,0,.15)]"
                    aria-label="プロフィール画像を変える"
                  >
                    <AvatarImg url={orgAvatarUrl} size={72} rounded="10" initials={initials} />
                    <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#c8a84b] text-white">
                      <CamIco />
                    </span>
                  </button>
                  <p className="pb-1 text-[11px] leading-[1.5] text-[#8c8a84]">写真をタップすると変えられます</p>
                </div>
              </div>

              <MCard>
                <MCardTitle color="#86620a">紹介</MCardTitle>
                <MCardSub>どんな活動をしているかが伝わるように書きましょう</MCardSub>
                <MField>
                  <Fl>{orgNameLabel}</Fl>
                  <input type="text" value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder={orgNamePlaceholder} className={M_INP} autoComplete="organization" />
                </MField>
                <MField>
                  <Fl opt>活動エリア</Fl>
                  <input type="text" value={activityArea} onChange={(e) => setActivityArea(e.target.value)} placeholder="例：神奈川県藤沢市 / オンライン" className={M_INP} />
                </MField>
                <MField>
                  <Fl opt>ひとこと紹介</Fl>
                  <input type="text" value={shortBio} onChange={(e) => setShortBio(e.target.value)} maxLength={80} placeholder="例：地域の魅力を伝える体験づくりをしています" className={M_INP} />
                  <Fh>{shortBio.length} / 80（「注目の主催者」に表示されます）</Fh>
                </MField>
                <MField>
                  <Fl opt>くわしい紹介</Fl>
                  <textarea value={orgBio} onChange={(e) => setOrgBio(e.target.value)} rows={4} placeholder="活動への想い、参加者へのメッセージなど" className={M_INP + " min-h-[120px] resize-none leading-[1.7]"} />
                </MField>
              </MCard>

              <MCard>
                <MCardTitle color="#86620a">活動の写真</MCardTitle>
                <MCardSub>主催者ページに並びます（6枚まで）</MCardSub>
                <div className="grid grid-cols-3 gap-2">
                  {galleryImages.map((url, idx) => (
                    <div key={url + idx} className="relative aspect-square overflow-hidden rounded-[10px] border border-[#DEDAD2]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setGalleryImages((p) => p.filter((_, i) => i !== idx))}
                        className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[14px] text-white"
                        aria-label="この写真を外す"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {galleryImages.length < 6 ? (
                    <button
                      type="button"
                      onClick={() => orgGalleryRef.current?.click()}
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[10px] border-[1.5px] border-dashed border-[#d9c690] bg-[#FBF7EC] text-[12px] font-[600] text-[#86620a]"
                    >
                      <span className="text-[22px] leading-none">＋</span>
                      追加
                    </button>
                  ) : null}
                </div>
              </MCard>

              <MCard>
                <MCardTitle color="#86620a">SNS・ホームページ</MCardTitle>
                <MCardSub>すべて任意です</MCardSub>
                {[
                  { label: "ホームページ", v: websiteUrl, set: setWebsiteUrl, ph: "https://" },
                  { label: "Instagram", v: instagramUrl, set: setInstagramUrl, ph: "https://instagram.com/…" },
                  { label: "X（旧Twitter）", v: xUrl, set: setXUrl, ph: "https://x.com/…" },
                  { label: "Facebook", v: facebookUrl, set: setFacebookUrl, ph: "https://facebook.com/…" },
                ].map(({ label, v, set, ph }) => (
                  <MField key={label}>
                    <Fl>{label}</Fl>
                    <input type="url" inputMode="url" autoCapitalize="none" value={v} onChange={(e) => set(e.target.value)} placeholder={ph} className={M_INP} />
                  </MField>
                ))}
              </MCard>

              <MCard>
                <MCardTitle color="#86620a">公開する連絡先</MCardTitle>
                <MCardSub>「公開する」をオンにしたものだけ主催者ページに表示されます</MCardSub>
                <MField>
                  <div className="mb-[6px] flex items-center justify-between">
                    <Fl opt>メール</Fl>
                    <MToggle checked={showEmail} onChange={setShowEmail} label="メールを公開する" />
                  </div>
                  <input type="email" inputMode="email" autoCapitalize="none" value={publicEmail} onChange={(e) => setPublicEmail(e.target.value)} placeholder="contact@example.com" className={M_INP} />
                </MField>
                <MField>
                  <div className="mb-[6px] flex items-center justify-between">
                    <Fl opt>電話番号</Fl>
                    <MToggle checked={showPhone} onChange={setShowPhone} label="電話番号を公開する" />
                  </div>
                  <input type="tel" inputMode="tel" value={publicPhone} onChange={(e) => setPublicPhone(e.target.value)} placeholder="090-1234-5678" className={M_INP} />
                  <Fh>電話番号は公開しないのがおすすめです</Fh>
                </MField>
              </MCard>
            </>
          )}
        </div>

        {/* 保存ボタン（いつでも押せる） */}
        {tab === "organizer" && isOrganizer ? (
          <div className="shrink-0 border-t border-[#DEDAD2] bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom,0px))] pt-2.5">
            {oError ? (
              <p className="mb-2 text-center text-[12px] text-red-600" role="alert">{oError}</p>
            ) : null}
            <button
              type="button"
              onClick={saveOrganizer}
              disabled={oSaving}
              className={[
                "flex w-full items-center justify-center gap-[6px] rounded-[12px] bg-[#c8a84b] py-[14px] text-[15px] font-[700] text-white transition-colors disabled:opacity-60",
                oSuccess ? "!bg-[#4fa82a]" : "",
              ].join(" ")}
            >
              <CheckIco size={15} />
              {oSaving ? "保存しています…" : oSuccess ? "保存しました" : "保存する"}
            </button>
          </div>
        ) : null}
      </div>

      {/* ══ PC ══ */}
      <div className="hidden min-h-0 min-[900px]:flex min-[900px]:flex-1 min-[900px]:w-full min-[900px]:flex-col min-[900px]:overflow-hidden">
        {/* Page header */}
        <div className="flex shrink-0 items-center gap-3 border-b bg-white px-5 py-2" style={{ borderColor: PC.border }}>
          <button
            type="button"
            onClick={goBackOrSkip}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors hover:bg-[#F7FAFC]"
            style={{ borderColor: PC.border, color: PC.muted }}
            aria-label={fromSignup ? "あとで整える" : "マイページへ戻る"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[16px] font-bold leading-tight" style={{ color: PC.ink }}>
              {fromSignup ? "プロフィールを整える" : "プロフィール編集"}
            </h1>
            <p className="text-[11px] leading-tight" style={{ color: PC.muted }}>
              {fromSignup ? "あとからいつでも変更できます" : "あなたの情報を登録・更新できます"}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={goBackOrSkip}
              className="rounded-[8px] border bg-white px-3 py-1.5 text-[12px] transition-colors hover:bg-[#F7FAFC]"
              style={{ borderColor: PC.border, color: PC.ink }}
            >
              {fromSignup ? "あとで整える" : "キャンセル"}
            </button>
            <button
              type="button"
              onClick={tab === "participant" ? saveParticipant : saveOrganizer}
              disabled={tab === "participant" ? pSaving : oSaving}
              className="flex items-center gap-1 rounded-[8px] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: tab === "participant" ? PC.green : PC.pro }}
            >
              <CheckIco size={12} />
              {(tab === "participant" ? pSaving : oSaving) ? "保存中..." : "保存する"}
            </button>
          </div>
        </div>

        {/* Participant panels */}
        {tab === "participant" && (
          <div className="min-h-0 flex-1 overflow-hidden p-3" style={{ backgroundColor: PC.page }}>
            <div className="grid h-full min-h-0 grid-cols-3 gap-3">
              {/* Left: 基本情報 */}
              <PcCol>
                <PcCard className="flex flex-col gap-2.5">
                  <PcSectionTitle
                    icBg="#EBF8FF"
                    icon={
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3182CE" strokeWidth="2" strokeLinecap="round">
                        <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    }
                  >
                    基本情報
                  </PcSectionTitle>
                  <PcField label="メールアドレス" hint="変更はできません">
                    <input type="email" value={email} disabled className={INP_PC} />
                  </PcField>
                  <PcField label="表示名">
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="例: 山田 太郎"
                      className={INP_PC}
                    />
                  </PcField>
                  <div className="h-px shrink-0" style={{ backgroundColor: PC.border }} />
                  <PcSectionTitle
                    icBg="#EDF2F7"
                    icon={
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2" strokeLinecap="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                    }
                    opt="任意"
                  >
                    個人情報
                  </PcSectionTitle>
                  <div className="grid grid-cols-2 gap-2">
                    <PcField label="電話番号" opt>
                      <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="090-1234-5678" className={INP_PC} />
                    </PcField>
                    <PcField label="地域" opt>
                      <select value={region} onChange={(e) => setRegion(e.target.value)} className={INP_PC} aria-label="地域（都道府県）">
                        <RegionOptions value={region} />
                      </select>
                    </PcField>
                  </div>
                  <PcField label="住所" opt>
                    <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="例: 〇〇町1-2-3" className={INP_PC} />
                  </PcField>
                  <PcField label="自己紹介" opt>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="あなたについて簡単に紹介してください"
                      rows={2}
                      className={INP_PC + " min-h-[44px] resize-none leading-snug"}
                    />
                  </PcField>
                  {pError && <p className="text-[12px] text-red-600">{pError}</p>}
                  {pSuccess && <p className="text-[12px] font-medium" style={{ color: PC.green }}>保存しました</p>}
                </PcCard>
              </PcCol>

              {/* Middle: アイコン（参加者用だけ。主催者のアイコン・表示モードは主催者モードと利用者モードを分けたのでなくした） */}
              <PcCol>
                <PcCard className="flex flex-col gap-2.5">
                  <PcSectionTitle
                    icBg="#FFFAF0"
                    icon={
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#DD6B20" strokeWidth="2" strokeLinecap="round">
                        <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                        <circle cx="12" cy="13" r="4" />
                      </svg>
                    }
                    opt="任意"
                  >
                    アイコン設定
                  </PcSectionTitle>
                  <PcIconBlock
                    label="参加者用アイコン"
                    url={pAvatarUrl}
                    onFile={() => pFileRef.current?.click()}
                    onCamera={() => pCamRef.current?.click()}
                    urlValue={pAvatarUrl}
                    onUrlChange={setPAvatarUrl}
                    initials={initials}
                  />
                </PcCard>
              </PcCol>

              {/* Right: 進捗・案内 */}
              <PcCol className="justify-between gap-2">
                <div className="flex min-h-0 flex-col gap-2">
                  <PcCard className="flex flex-col gap-2">
                    <PcSectionTitle
                      icBg="#F0FFF4"
                      icon={
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38A169" strokeWidth="2" strokeLinecap="round">
                          <polyline points="9 11 12 14 22 4" />
                          <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                        </svg>
                      }
                    >
                      入力の進捗
                    </PcSectionTitle>
                    <PcProgressList
                      items={[
                        { label: "メールアドレス", done: !!email, st: email ? "✓" : "未入力" },
                        { label: "表示名", done: !!displayName, st: displayName ? "✓" : "未入力" },
                        { label: "参加者用アイコン", done: !!pAvatarUrl, st: "任意" },
                        {
                          label: "個人情報（任意）",
                          done: !!(phone || address || region || bio),
                          st: phone || address || region || bio ? "入力済み" : "未入力",
                        },
                      ]}
                    />
                  </PcCard>
                  <div className="flex shrink-0 flex-col gap-2">
                    <PcInfoCallout variant="blue" title="アイコンについて">
                      ここで設定するのは参加者としてのアイコンです。主催者のアイコンは、主催者モードのプロフィールで設定します。
                    </PcInfoCallout>
                    <PcInfoCallout variant="green" title="プライバシー">
                      住所・電話番号は他のユーザーには表示されません。
                    </PcInfoCallout>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={saveParticipant}
                  disabled={pSaving}
                  className="flex w-full shrink-0 items-center justify-center gap-1.5 rounded-[8px] py-2 text-[13px] font-semibold text-white transition-colors hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: PC.green }}
                >
                  <CheckIco size={13} />
                  {pSaving ? "保存中..." : "変更を保存する"}
                </button>
              </PcCol>
            </div>
          </div>
        )}

        {/* Organizer panels */}
        {tab === "organizer" && (!isOrganizer ? (
          <div className="flex flex-1 items-center justify-center" style={{ backgroundColor: PC.page }}>
            <PcCard>
              <p className="text-[14px] font-medium text-[#18181a]">主催者登録が必要です</p>
              <p className="mt-1 text-[12px] text-[#8c8a84]">
                主催者プロフィールを編集するには、先に主催者登録を完了してください。
              </p>
              <Link
                href="/organizer/register"
                className="mt-4 inline-flex min-h-10 items-center justify-center rounded-[8px] px-4 text-[13px] font-semibold text-white"
                style={{ backgroundColor: PC.pro }}
              >
                活動者登録をはじめる
              </Link>
            </PcCard>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-hidden p-3" style={{ backgroundColor: PC.page }}>
            <div className="grid h-full min-h-0 grid-cols-3 gap-3">
              {/* Left: 紹介文 */}
              <PcCol>
                <PcCard className="flex flex-col gap-2.5">
                  <PcSectionTitle
                    icBg="#FFFAF0"
                    icon={
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#DD6B20" strokeWidth="2" strokeLinecap="round">
                        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                    }
                  >
                    紹介文
                  </PcSectionTitle>
                  <p className="text-[10px] leading-snug" style={{ color: PC.muted }}>
                    信頼感・雰囲気・活動内容が伝わるように記載できます
                  </p>
                  <PcField
                    label={orgNameLabel}
                    hint="個人名・活動名でも団体名でもOK。あとから変更できます"
                  >
                    <input
                      type="text"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder={orgNamePlaceholder}
                      className={INP_PC}
                    />
                  </PcField>
                  <PcField label="活動エリア" opt hint="公開プロフィールの活動地域に表示されます">
                    <input
                      type="text"
                      value={activityArea}
                      onChange={(e) => setActivityArea(e.target.value)}
                      placeholder="例：神奈川県藤沢市 / オンライン"
                      className={INP_PC}
                    />
                  </PcField>
                  <PcField label="一言紹介" opt hint="80文字程度がおすすめです（注目の主催者に表示）">
                    <input
                      type="text"
                      value={shortBio}
                      onChange={(e) => setShortBio(e.target.value)}
                      placeholder="例：地域の魅力を伝える体験づくりをしています"
                      className={INP_PC}
                    />
                  </PcField>
                  <PcField label="詳細紹介" opt>
                    <textarea
                      value={orgBio}
                      onChange={(e) => setOrgBio(e.target.value)}
                      placeholder="主催者について、活動への想い、参加者へのメッセージなど"
                      rows={3}
                      className={INP_PC + " min-h-[56px] resize-none leading-snug"}
                    />
                  </PcField>
                  {oError && <p className="text-[11px] text-red-600">{oError}</p>}
                  {oSuccess && <p className="text-[11px] font-medium" style={{ color: PC.green }}>保存しました</p>}
                </PcCard>
              </PcCol>
              {/* Middle: 画像 */}
              <PcCol>
                <PcCard className="flex flex-col gap-2.5">
                  <PcSectionTitle icBg="#FFFAF0" icon={<ImgIco stroke="#DD6B20" />} opt="任意">
                    画像
                  </PcSectionTitle>
                  <p className="text-[10px] leading-snug" style={{ color: PC.muted }}>
                    画像はアップロード後すぐにプレビューできます（未設定でもOK）
                  </p>
                  <div className="rounded-[10px] border p-3" style={{ borderColor: PC.border, backgroundColor: PC.inset }}>
                    <div className="mb-2 text-[12px] font-semibold" style={{ color: PC.ink }}>
                      カバー画像 <span className="font-normal" style={{ color: PC.muted }}>任意</span>
                    </div>
                    <div className="mb-2">
                      <CoverPreview url={coverImageUrl} height={56} />
                    </div>
                    <button
                      type="button"
                      onClick={() => orgCoverRef.current?.click()}
                      className="mb-2 flex items-center gap-1 rounded-[7px] border border-[#DEDAD2] bg-white px-2.5 py-1.5 text-[11px] transition-colors hover:bg-[#eae8e2]"
                    >
                      <UploadIco />
                      ファイルを選択
                    </button>
                    <input
                      type="url"
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      placeholder="または URL を入力"
                      className={INP_PC}
                    />
                  </div>
                  <div className="rounded-[10px] border p-3" style={{ borderColor: PC.border, backgroundColor: PC.inset }}>
                    <div className="mb-2 text-[12px] font-semibold" style={{ color: PC.ink }}>
                      プロフィール画像 <span className="font-normal" style={{ color: PC.muted }}>任意</span>
                    </div>
                    <div className="mb-2 flex items-center gap-2.5">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-[10px] border-2 border-[#DEDAD2]">
                        <AvatarImg url={orgAvatarUrl} size={44} rounded="10" initials={initials} />
                      </div>
                      <button
                        type="button"
                        onClick={() => orgAvatarRef.current?.click()}
                        className="flex items-center gap-1 rounded-[7px] border border-[#DEDAD2] bg-white px-2.5 py-1.5 text-[11px] transition-colors hover:bg-[#eae8e2]"
                      >
                        <UploadIco />
                        ファイルを選択
                      </button>
                    </div>
                    <input
                      type="url"
                      value={orgAvatarUrl}
                      onChange={(e) => setOrgAvatarUrl(e.target.value)}
                      placeholder="または URL を入力"
                      className={INP_PC}
                    />
                  </div>
                  <PcField label="ギャラリー" opt>
                    <div className="grid grid-cols-3 gap-1.5">
                      {galleryImages.map((url, idx) => (
                        <div key={idx} className="relative aspect-square overflow-hidden rounded-[8px] border border-[#DEDAD2]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setGalleryImages((p) => p.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/60 text-[10px] text-white"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {galleryImages.length < 6 && (
                        <button
                          type="button"
                          onClick={() => orgGalleryRef.current?.click()}
                          className="flex aspect-square items-center justify-center rounded-[8px] border border-dashed border-[#DEDAD2] bg-[#F5F4EF] text-[11px] text-[#8c8a84] transition-colors hover:border-[#2B3A6B]"
                        >
                          ＋
                        </button>
                      )}
                    </div>
                  </PcField>
                </PcCard>
              </PcCol>
              {/* Right: SNS・連絡先 */}
              <PcCol className="justify-between gap-2">
                <PcCard className="flex flex-col gap-2.5">
                  <PcSectionTitle
                    icBg="#EDF2F7"
                    icon={
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2" strokeLinecap="round">
                        <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
                        <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
                      </svg>
                    }
                    opt="任意"
                  >
                    SNS / 外部リンク
                  </PcSectionTitle>
                  <SnsRow
                    bg="#F3F2EE"
                    icon={
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#8c8a84" strokeWidth="2" strokeLinecap="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="2" y1="12" x2="22" y2="12" />
                        <path d="M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20" />
                      </svg>
                    }
                    value={websiteUrl}
                    onChange={setWebsiteUrl}
                    placeholder="公式サイト URL"
                  />
                  <SnsRow
                    bg="#fce4ec"
                    icon={
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#c2185b" strokeWidth="2" strokeLinecap="round">
                        <rect x="2" y="2" width="20" height="20" rx="5" />
                        <path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" />
                        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                      </svg>
                    }
                    value={instagramUrl}
                    onChange={setInstagramUrl}
                    placeholder="Instagram URL"
                  />
                  <SnsRow
                    bg="#F3F2EE"
                    icon={
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round">
                        <path d="M4 4l16 16M4 20L20 4" />
                      </svg>
                    }
                    value={xUrl}
                    onChange={setXUrl}
                    placeholder="X（Twitter）URL"
                  />
                  <SnsRow
                    bg="#e8eaf6"
                    icon={
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#3949ab" strokeWidth="2" strokeLinecap="round">
                        <path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z" />
                      </svg>
                    }
                    value={facebookUrl}
                    onChange={setFacebookUrl}
                    placeholder="Facebook URL"
                  />
                  <div className="h-px" style={{ backgroundColor: PC.border }} />
                  <PcSectionTitle
                    icBg="#EDF2F7"
                    icon={
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2" strokeLinecap="round">
                        <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.4 9.27a2 2 0 012-2.18h3" />
                      </svg>
                    }
                    opt="任意"
                  >
                    公開連絡先
                  </PcSectionTitle>
                  <p className="text-[10px] leading-snug" style={{ color: PC.muted }}>
                    公開ONのものだけ主催者ページに表示されます
                  </p>
                  <PcField label="公開メール">
                    <input
                      type="email"
                      value={publicEmail}
                      onChange={(e) => setPublicEmail(e.target.value)}
                      placeholder="contact@example.com"
                      className={INP_PC}
                    />
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        checked={showEmail}
                        onChange={(e) => setShowEmail(e.target.checked)}
                        className="h-[15px] w-[15px] cursor-pointer accent-[#2B3A6B]"
                      />
                      メールを公開する
                    </label>
                  </PcField>
                  <PcField label="公開電話番号">
                    <input
                      type="tel"
                      value={publicPhone}
                      onChange={(e) => setPublicPhone(e.target.value)}
                      placeholder="090-1234-5678"
                      className={INP_PC}
                    />
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        checked={showPhone}
                        onChange={(e) => setShowPhone(e.target.checked)}
                        className="h-[15px] w-[15px] cursor-pointer accent-[#2B3A6B]"
                      />
                      電話番号を公開する
                      <span className="text-[10px] text-[#8c8a84]">（非公開推奨）</span>
                    </label>
                  </PcField>
                </PcCard>
                <button
                  type="button"
                  onClick={saveOrganizer}
                  disabled={oSaving}
                  className="flex w-full shrink-0 items-center justify-center gap-1.5 rounded-[8px] py-2 text-[13px] font-semibold text-white transition-colors hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: PC.pro }}
                >
                  <CheckIco size={13} />
                  {oSaving ? "保存中..." : "変更を保存する"}
                </button>
              </PcCol>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProfileEditPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen-dvh items-center justify-center">
          <p className="text-[13px] text-[#8c8a84]">読み込み中...</p>
        </div>
      }
    >
      <ProfileEditPageInner />
    </Suspense>
  );
}
