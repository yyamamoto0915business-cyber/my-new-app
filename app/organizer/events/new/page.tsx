"use client";

import { getOrganizerAccess } from "@/lib/organizer/team";
import { useState, useRef, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { OrganizerRegistrationGate } from "@/components/organizer/OrganizerRegistrationGate";
import type { Event, EventFormData } from "@/lib/events";
import { eventToForm } from "@/lib/organizer-event-to-form";
import { EVENT_TAGS } from "@/lib/db/types";
import { EventFormStepContent } from "@/components/organizer/events/EventFormStepContent";
import { PassSettingsPcView } from "@/components/organizer/events/PassSettingsPcView";
import {
  EventFormPcStepIndicator,
  EventFormSidePanel,
  EventFormStepIndicator,
  type EventFormStep,
} from "@/components/organizer/events/event-form-ui";
import { formatEventScheduleLabel } from "@/lib/event-recurrence";
import { buildPlanSummary, type PlanSummary } from "@/lib/organizer-plan-summary";
import { getJstNowHm, getJstTodayYmd, toJstTimestamp } from "@/lib/jst-date";
import { createClient } from "@/lib/supabase/client";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { validateOnlineEventFormFields } from "@/lib/event-online-validation";
import { needsVenueFields, normalizeEventFormat } from "@/lib/event-online";
import { EventPublishSuccess } from "@/components/organizer/events/EventPublishSuccess";
import { isDevPreviewSuccessQuery } from "@/lib/dev-publish-success-preview";
import { OrgEyebrow, ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";

type Step = EventFormStep;
type FormErrors = Partial<Record<keyof EventFormData, string>>;

const initialForm: EventFormData = {
  title:"",imageUrl:"",galleryImages:[],description:"",date:"",startTime:"",endTime:"",
  location:"",address:"",storeId:null,price:0,priceNote:"",organizerName:"",organizerContact:"",
  rainPolicy:"",itemsToBring:[],access:"",childFriendly:false,prefecture:"",city:"",
  area:"",tags:[],sponsorTicketPrices:[],sponsorPerks:{},prioritySlots:0,
  englishGuideAvailable:false,capacity:undefined,requiresRegistration:false,
  participationMode:"none",paymentMethod:null,checkInMethod:null,passConfigured:false,
  registrationDeadline:undefined,registrationNote:undefined,
  recurrence:"none",recurrenceCount:null,endDate:null,
  eventFormat:"onsite",
  onlineService:null,
  onlineJoinUrl:"",
  onlineMeetingId:"",
  onlinePasscode:"",
  onlineGuideMessage:"",
  onlineLinkVisibility:"pass_holders_only",
  onlineLinkDisplayTiming:"15_minutes_before",
  publicPageLinkVisible:false,
};

function validateForm(data: EventFormData): FormErrors {
  const errors: FormErrors = {};
  if (!data.title.trim()) errors.title = "イベント名を入力してください";
  if (!data.description.trim()) errors.description = "イベント概要を入力してください";
  if (!data.date) errors.date = "開催日を選択してください";
  if (!data.startTime) errors.startTime = "開始時刻を入力してください";
  if (data.date && data.startTime) {
    const startTs = toJstTimestamp(data.date, data.startTime);
    if (startTs == null) errors.startTime = "開始時刻の形式が正しくありません";
    else if (startTs < Date.now()) errors.startTime = "開始日時が過去になっています";
  }
  if (data.endTime && data.startTime) {
    const [sh,sm] = data.startTime.split(":").map(Number);
    const [eh,em] = data.endTime.split(":").map(Number);
    if (eh < sh || (eh === sh && em <= sm)) errors.endTime = "終了時刻は開始時刻より後にしてください";
  }
  if (data.price < 0) errors.price = "料金は0以上で入力してください";
  if (!data.organizerName?.trim()) errors.organizerName = "主催者名を入力してください";
  if (data.recurrence && data.recurrence !== "none" && (!data.recurrenceCount || data.recurrenceCount < 2)) {
    errors.recurrenceCount = "繰り返し回数を選択してください";
  }
  if (data.endDate && data.date && data.endDate < data.date) {
    errors.endDate = "終了日は開始日より後の日付にしてください";
  }
  const onlineErrors = validateOnlineEventFormFields({
    eventFormat: data.eventFormat,
    onlineService: data.onlineService,
    onlineJoinUrl: data.onlineJoinUrl,
    onlineGuideMessage: data.onlineGuideMessage,
    onlineLinkDisplayTiming: data.onlineLinkDisplayTiming,
    location: data.location,
    address: data.address,
    startTime: data.startTime,
  });
  Object.assign(errors, onlineErrors as FormErrors);
  // 都道府県は「地域から探す」に使うので、会場があるときは入れてもらう
  if (needsVenueFields(normalizeEventFormat(data.eventFormat)) && !data.prefecture?.trim()) {
    errors.prefecture = "都道府県を選んでください";
  }
  return errors;
}

/** 下書きで確かめるのは「イベント名・開催日・開始時刻」と、入れた値の形だけ（足りない分は公開のときに確かめる） */
const DRAFT_CHECK_KEYS: (keyof EventFormData)[] = ["title", "date", "startTime", "endTime", "price", "recurrenceCount", "endDate"];
function validateDraft(data: EventFormData): FormErrors {
  const all = validateForm(data);
  const errors: FormErrors = {};
  for (const key of DRAFT_CHECK_KEYS) if (all[key]) errors[key] = all[key];
  return errors;
}

/** 足りない項目の呼び名（確認の段階の「あと◯つ」に出す） */
const FIELD_LABEL: Partial<Record<keyof EventFormData, string>> = {
  title: "イベント名",
  description: "イベント概要",
  organizerName: "主催者名",
  date: "開催日",
  startTime: "開始時刻",
  endTime: "終了時刻",
  location: "開催場所",
  address: "住所",
  prefecture: "都道府県",
  recurrenceCount: "繰り返し回数",
  endDate: "終了日",
  price: "参加費",
};

/** 入力が足りない項目が、どのステップにあるか */
const FIELD_STEP: Partial<Record<keyof EventFormData, Step>> = {
  title: 1,
  description: 1,
  organizerName: 1,
  organizerContact: 1,
};

// ── PC step bar ──
function PcStepBar({
  current, onGo, onBack, onDraft, onPublish, submitting, planSummary, publishDisabledReason, backLabelOverride, hideActions, onNext, nextLabel,
}: {
  current: Step; onGo: (s: Step) => void; onBack: () => void;
  onDraft: () => void; onPublish: () => void;
  submitting: null | "draft" | "publish";
  planSummary: PlanSummary | null;
  publishDisabledReason: null | "required_missing" | "no_slots";
  backLabelOverride?: string;
  hideActions?: boolean;
  /** 手順1〜3：上の帯の右に「次へ」を出す（「公開する」は確認の手順だけ） */
  onNext?: () => void;
  nextLabel?: string;
}) {
  const backLabel = backLabelOverride ?? (current === 1 ? "掲載管理に戻る" : ["","基本情報に戻る","開催情報に戻る","詳細情報に戻る",""][current - 1]);
  const planLabel = planSummary
    ? planSummary.publishLimit === null
      ? "公開枠 無制限"
      : `公開枠 ${planSummary.monthlyPublished}/${planSummary.publishLimit}件`
    : "";
  const planName = planSummary?.planLabel ?? "—";
  const canPublish = publishDisabledReason === null && !submitting;

  return (
    <header className="z-10 hidden shrink-0 border-b border-[#d8d4cc] bg-white shadow-[0_1px_0_rgba(15,23,42,0.04)] min-[1100px]:block">
      {/* 戻る・手順・下書き保存・公開を1段に */}
      <div className="flex items-center gap-4 px-6 py-1.5">
        <button
          type="button"
          onClick={onBack}
          className="flex w-[9rem] shrink-0 items-center gap-1 text-left text-[11px] font-medium text-[#4a4844] hover:text-[#173f2c]"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          <span className="truncate">{backLabel}</span>
        </button>
        <EventFormPcStepIndicator current={current} onGo={onGo} />
        {/* 下書き保存・公開は、手順の帯と同じ1段に置く（前は2段目に分かれていた） */}
        {!hideActions ? (
          <div className="ml-auto flex shrink-0 items-center gap-2">
        <div className="flex min-w-0 shrink-0 items-center gap-1.5 rounded-full max-[1439px]:!hidden border border-[#d0ccc4] bg-white px-3 py-1 text-[11px] text-[#5c5a54]">
          <strong className="font-semibold text-[#1a1a1a]">{planName}</strong>
          {planLabel && <span className="whitespace-nowrap">｜ {planLabel}</span>}
        </div>

        <div className="flex shrink-0 flex-nowrap items-center justify-end gap-2">
          <Link
            href="/organizer/listings?kind=event"
            className="max-[1439px]:hidden rounded-[8px] border border-[#d0ccc4] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#1a1a1a] hover:bg-[#f5f4f0]"
          >
            キャンセル
          </Link>
          <button
            type="button"
            onClick={onDraft}
            disabled={!!submitting}
            className="flex items-center gap-1.5 rounded-[8px] border border-[#d0ccc4] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#1a1a1a] hover:bg-[#f5f4f0] disabled:opacity-50"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
            {submitting === "draft" ? "保存中…" : "下書き保存"}
          </button>
          {current < 4 && onNext ? (
            <button
              type="button"
              onClick={onNext}
              className="flex min-w-[6rem] items-center justify-center gap-1 rounded-[8px] bg-[#173f2c] px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#0e2a1d]"
            >
              次へ：{(nextLabel ?? "").replace(/へ$/, "")}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><polyline points="9 18 15 12 9 6" /></svg>
            </button>
          ) : (
          <button
            type="button"
            onClick={onPublish}
            disabled={!!submitting || publishDisabledReason !== null}
            className={[
              "min-w-[6rem] rounded-[8px] px-4 py-1.5 text-[11px] font-semibold transition",
              canPublish
                ? "bg-[#173f2c] text-white hover:bg-[#0e2a1d]"
                : "cursor-not-allowed bg-[#ebe8e2] text-[#8a8680]",
            ].join(" ")}
          >
            {submitting === "publish" ? "公開中…" : "公開する"}
          </button>
          )}
        </div>
          </div>
        ) : null}
      </div>

    </header>
  );
}

function NewEventPageSkeleton() {
  return (
    <div className="p-4 space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
      <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}

function NewEventPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const copyFromId = searchParams.get("copyFrom");
  const storeIdParam = searchParams.get("storeId");
  const previewSuccess = isDevPreviewSuccessQuery(searchParams.get("previewSuccess"));
  const formTopRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<EventFormData>(initialForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [itemsInput, setItemsInput] = useState("");
  const [submitting, setSubmitting] = useState<null | "draft" | "publish">(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [planSummary, setPlanSummary] = useState<PlanSummary | null>(null);
  const [copyLoading, setCopyLoading] = useState(false);
  const [toast, setToast] = useState<null | { type: "success" | "error"; message: string }>(null);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step>(previewSuccess ? 4 : 1);
  const [showPassSettings, setShowPassSettings] = useState(false);
  const [publishDone, setPublishDone] = useState(previewSuccess);
  const [publishedId, setPublishedId] = useState("");
  const { user } = useSupabaseUser();

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    if (!copyFromId) return;
    let cancelled = false;
    (async () => {
      setCopyLoading(true);
      try {
        const res = await fetch(`/api/organizer/events/${copyFromId}`);
        const data = (await res.json()) as Event | { error?: string };
        if (cancelled) return;
        if (!res.ok || !data || typeof (data as Event).title !== "string") {
          setSubmitError("複製元のイベントを読み込めませんでした");
          return;
        }
        const ev = data as Event;
        setForm(eventToForm(ev));
        setItemsInput((ev.itemsToBring ?? []).join("、"));
      } catch {
        if (!cancelled) setSubmitError("複製元のイベントを読み込めませんでした");
      } finally {
        if (!cancelled) setCopyLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [copyFromId]);

  useEffect(() => {
    if (!previewSuccess) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/events?limit=1");
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as Array<{ id?: string }> | null;
        const sample = Array.isArray(data)
          ? data.find((e) => typeof e.id === "string" && e.id.length > 0)?.id
          : null;
        if (!cancelled && sample) setPublishedId(sample);
      } catch {
        /* プレビュー用サンプルがなくても完了UIは表示する */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [previewSuccess]);

  useEffect(() => {
    if (!storeIdParam?.trim() || copyFromId) return;
    setForm((prev) => ({
      ...prev,
      storeId: prev.storeId || storeIdParam.trim(),
    }));
  }, [storeIdParam, copyFromId]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      if (!supabase) return;
      try {
        const access = await getOrganizerAccess(supabase, user.id);
        if (!access) return;
        const { data } = await supabase.from("organizers")
          .select("organization_name, contact_email, contact_phone")
          .eq("id", access.organizerId).maybeSingle();
        if (cancelled || !data) return;
        const d = data as { organization_name?: string; contact_email?: string; contact_phone?: string };
        setForm(prev => ({
          ...prev,
          organizerName: prev.organizerName?.trim() ? prev.organizerName : (d.organization_name?.trim() ?? ""),
          organizerContact: prev.organizerContact?.trim() ? prev.organizerContact : (d.contact_email?.trim() || d.contact_phone?.trim() || ""),
        }));
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/organizer/billing");
        const d = await res.json();
        if (!res.ok || cancelled) return;
        setPlanSummary(buildPlanSummary(
          {
            plan: d.organizer?.plan ?? null,
            subscription_status: d.organizer?.subscription_status ?? null,
            stripe_status: d.organizer?.stripe_status ?? null,
            founder30_end_at: d.organizer?.founder30_end_at ?? null,
            manual_grant_active: d.organizer?.manual_grant_active ?? false,
            manual_grant_plan: d.organizer?.manual_grant_plan ?? null,
            manual_grant_expires_at: d.organizer?.manual_grant_expires_at ?? null,
          },
          typeof d.monthlyPublished === "number" ? d.monthlyPublished : 0
        ));
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === "price") setForm(prev => ({ ...prev, [name]: parseInt(value, 10) || 0 }));
    else if (name === "prefecture") setForm(prev => ({ ...prev, prefecture: value, city: "" }));
    else setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleItemsBlur = () => {
    if (itemsInput.trim()) {
      const items = itemsInput.split(/[,、\n]/).map(s => s.trim()).filter(Boolean);
      setForm(prev => ({ ...prev, itemsToBring: items }));
      setItemsInput(items.join("、"));
    }
  };

  const saveDraft = async () => {
    const formErrors = validateDraft(form);
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      setSubmitError("入力内容をご確認ください");
      return;
    }
    setErrors({}); setSubmitError(null); setSubmitting("draft");
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ...form, imageUrl: form.imageUrl?.trim() || undefined, draft: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(typeof data.error === "string" && data.error.trim() ? data.error : "作成に失敗しました");
        return;
      }
      showToast("success", "下書きを保存しました。掲載管理から編集できます");
      router.refresh();
      setTimeout(() => router.push("/organizer/listings?kind=event"), 350);
    } catch {
      setSubmitError("通信に失敗しました");
    } finally {
      setSubmitting(null);
    }
  };

  const publishEvent = async () => {
    const formErrors = validateForm(form);
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors); setSubmitError("入力内容をご確認ください"); return;
    }
    setErrors({}); setSubmitError(null); setSubmitting("publish");
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ...form, imageUrl: form.imageUrl?.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(typeof data.error === "string" && data.error.trim() ? data.error : "作成に失敗しました");
        return;
      }
      const eventId = typeof data.id === "string" ? data.id : null;
      if (!eventId) { setSubmitError("イベントIDを取得できませんでした"); return; }
      const pubRes = await fetch(`/api/events/${eventId}/publish`, { method: "POST" });
      const pubJson = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok) {
        if (pubRes.status === 402) { showToast("error", typeof pubJson?.error === "string" ? pubJson.error : "今月の公開枠を使い切っています"); return; }
        setSubmitError(typeof pubJson?.error === "string" ? pubJson.error : "公開に失敗しました");
        return;
      }
      setPublishedId(eventId);
      setPublishDone(true);
      setCurrentStep(4);
      setShowPublishConfirm(false);
      router.refresh();
    } catch {
      setSubmitError("通信に失敗しました");
    } finally {
      setSubmitting(null);
    }
  };

  const publishLimit = planSummary?.publishLimit ?? null;
  const hasPublishSlot = publishLimit === null ? true : (planSummary?.monthlyPublished ?? 0) < publishLimit;
  const publishDisabledReason: null | "required_missing" | "no_slots" = (() => {
    if (!hasPublishSlot) return "no_slots";
    if (Object.keys(validateForm(form)).length > 0) return "required_missing";
    return null;
  })();

  const todayJst = getJstTodayYmd();
  const nowJstHm = getJstNowHm();
  const startTimeMin = form.date === todayJst ? nowJstHm : undefined;

  const goToStep = (s: Step) => {
    if (publishDone) return;
    setShowPassSettings(false);
    setCurrentStep(s);
  };
  /** 足りない項目を押したとき：そのステップへ移って、入力欄までスクロールして選ぶ */
  const goToField = (field: keyof EventFormData, step: Step) => {
    if (publishDone) return;
    setShowPassSettings(false);
    setCurrentStep(step);
    window.setTimeout(() => {
      const root = formTopRef.current;
      if (!root) return;
      const el = Array.from(root.querySelectorAll<HTMLElement>(`[name="${String(field)}"]`)).find(
        (n) => n.offsetParent !== null
      );
      if (!el) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }, 120);
  };
  const goNext = () => {
    if (publishDone) return;
    setShowPassSettings(false);
    if (currentStep < 4) setCurrentStep(s => (s + 1) as Step);
  };
  const goPrev = () => {
    if (publishDone) {
      router.push("/organizer/listings?kind=event");
      return;
    }
    if (showPassSettings) {
      setShowPassSettings(false);
      return;
    }
    if (currentStep === 1) router.push("/organizer/listings?kind=event");
    else setCurrentStep(s => (s - 1) as Step);
  };

  const stepLabels: Record<Step, string> = { 1: "基本情報", 2: "開催情報", 3: "詳細情報", 4: "確認・公開" };
  const nextLabels: Record<Step, string> = { 1: "開催情報へ", 2: "詳細情報へ", 3: "確認・公開へ", 4: "" };

  // ── Confirm summary values ──
  const selectedTagLabels = (form.tags ?? []).map(id => EVENT_TAGS.find(t => t.id === id)?.label ?? id).join("、") || "—";
  const dateStr =
    form.date && form.startTime
      ? formatEventScheduleLabel(
          form.date,
          form.startTime,
          form.endTime || undefined,
          form.recurrence ?? "none",
          form.recurrenceCount,
          form.endDate
        )
      : "—";
  const formErrors = validateForm(form);
  const missingRequired = Object.keys(formErrors).length > 0;
  /** 確認の段階で出す「足りない項目」（同じステップの項目はまとめて、どこへ戻ればよいかを出す） */
  const missingList = (Object.entries(formErrors) as [keyof EventFormData, string][]).map(([field, message]) => ({
    field,
    message,
    label: FIELD_LABEL[field] ?? message,
    step: FIELD_STEP[field] ?? 2,
  }));
  const missingCount = missingList.length;
  const missingRef = useRef<HTMLDivElement>(null);

  /** 足りない項目のお知らせ（スマホは確認の段階のいちばん上、PC は右の列） */
  const missingBox = (
    <div className="rounded-[14px] border border-[#f3d3c2] bg-[#fff7f2] p-3">
      <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#a8481c]">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        あと{missingCount}つ入れると公開できます
      </p>
      <p className="mt-0.5 text-[11.5px] text-[#9a6a52]">押すと、その入力欄へ移ります。下書き保存はいつでもできます。</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {missingList.map((m) => (
          <li key={m.field}>
            <button
              type="button"
              onClick={() => goToField(m.field, m.step)}
              title={m.message}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#f0c2aa] bg-white px-3 text-[12.5px] font-bold text-[#a8481c] active:bg-[#fff0e6]"
            >
              {m.label}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div
      ref={formTopRef}
      data-event-form
      className="relative z-[1] flex min-w-0 flex-col min-[1100px]:-mx-6 min-[1100px]:-my-2.5 min-[1100px]:flex min-[1100px]:h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[1100px]:max-h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[1100px]:min-h-0 min-[1100px]:flex-1 min-[1100px]:overflow-hidden min-[1100px]:bg-white"
    >

      {/* ── PC step bar ── */}
      <PcStepBar
        current={currentStep} onGo={goToStep} onBack={goPrev}
        onDraft={saveDraft} onPublish={() => { if (!agreedToTerms) { showToast("error","利用規約への同意が必要です"); return; } setShowPublishConfirm(true); }}
        submitting={submitting} planSummary={planSummary} publishDisabledReason={publishDisabledReason}
        hideActions={publishDone}
        onNext={goNext}
        nextLabel={nextLabels[currentStep]}
        backLabelOverride={publishDone ? "掲載管理に戻る" : showPassSettings ? "詳細情報に戻る" : undefined}
      />

      {/* ── Mobile header ── */}
      <div className="min-[1100px]:hidden sticky top-0 z-20 -mx-4 border-b border-[#ece8dc] bg-white pt-[env(safe-area-inset-top,0px)] sm:-mx-6">
        <div className="flex items-center gap-2 px-3 py-2">
          <button type="button" onClick={goPrev} aria-label="戻る" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F2EF]">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2.5" strokeLinecap="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          </button>
          <div className="min-w-0 flex-1 truncate text-[15px] font-[600]">
            {publishDone
              ? "公開完了"
              : showPassSettings
              ? "参加パス設定"
              : currentStep === 1
                ? "新しいイベントを作成"
                : currentStep === 4
                  ? "確認して公開"
                  : stepLabels[currentStep] + "を入力"}
          </div>
        </div>
        <div className="flex items-center px-4 pb-2.5">
          {!showPassSettings && !publishDone ? (
            <EventFormStepIndicator current={currentStep} onGo={goToStep} />
          ) : null}
        </div>
      </div>

      {/* ── Toast ── */}
      {toast && (
        <div className={`mx-4 mt-3 min-[1100px]:mx-6 rounded-xl border px-4 py-3 text-sm ${toast.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`} role="status">
          {toast.message}
        </div>
      )}
      {copyLoading && <p className="mx-4 mt-3 text-sm text-[#888]">複製元の内容を読み込み中…</p>}
      {submitError && (
        <div className="mx-4 mt-3 min-[1100px]:mx-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{submitError}</div>
      )}

      {/* ── Content area ── */}
      <div className="flex min-h-0 flex-1 flex-col min-[1100px]:flex-row min-[1100px]:overflow-hidden min-[1100px]:bg-white min-[1100px]:border-t min-[1100px]:border-[#e8e6e0]">

        {/* Left/main panels */}
        <div className="evf-main flex min-h-0 min-w-0 flex-1 flex-col min-[1100px]:overflow-hidden min-[1100px]:bg-white">
          {/* PC の見出し（スマホの作成画面と同じ「英字の小見出し＋明朝体の見出し」） */}
          {currentStep < 4 && !showPassSettings ? (
            <div className="mx-auto hidden w-full max-w-[720px] items-baseline gap-3 pt-4 pb-2.5 min-[1100px]:flex">
              <OrgEyebrow>EVENT</OrgEyebrow>
              <h1 className="text-[18px] font-semibold tracking-[0.04em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
                {currentStep === 1 ? "イベントを作る" : `${stepLabels[currentStep]}を入力`}
              </h1>
            </div>
          ) : null}

          {showPassSettings && currentStep === 3 ? (
            <PassSettingsPcView
              form={form}
              onCancel={() => setShowPassSettings(false)}
              onEditEventInfo={() => {
                setShowPassSettings(false);
                setCurrentStep(2);
              }}
              onSave={(next) => {
                setForm((prev) => ({
                  ...prev,
                  participationMode: next.participationMode,
                  paymentMethod: next.paymentMethod,
                  checkInMethod: next.checkInMethod,
                  passConfigured: next.passConfigured,
                  requiresRegistration: next.requiresRegistration,
                }));
                setShowPassSettings(false);
                showToast("success", "参加パス設定を保存しました");
              }}
            />
          ) : null}

          {currentStep < 4 && !showPassSettings && (
            <div className="contents">
              <EventFormStepContent
                currentStep={currentStep}
                form={form}
                errors={errors}
                itemsInput={itemsInput}
                setItemsInput={setItemsInput}
                handleChange={handleChange}
                handleItemsBlur={handleItemsBlur}
                setForm={setForm}
                todayJst={todayJst}
                startTimeMin={startTimeMin}
                onOpenPassSettings={() => {
                  setCurrentStep(3);
                  setShowPassSettings(true);
                }}
              />
            </div>
          )}

          {/* ══ STEP 4: 確認・公開 ══ */}
          {currentStep === 4 && (
            publishDone ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 min-[1100px]:p-6">
                <EventPublishSuccess eventId={publishedId} isPreview={previewSuccess} />
              </div>
            ) : (
            <div className="p-4 min-[1100px]:flex min-[1100px]:min-h-0 min-[1100px]:flex-1 min-[1100px]:flex-row min-[1100px]:overflow-hidden min-[1100px]:p-0">
              {missingRequired ? (
                <div ref={missingRef} className="mb-4 scroll-mt-28 min-[1100px]:hidden">
                  {missingBox}
                </div>
              ) : null}
              {/* 基本情報確認 */}
              <div className="min-[1100px]:flex-1 min-[1100px]:min-h-0 min-[1100px]:overflow-y-auto min-[1100px]:border-r min-[1100px]:border-[#e8e6e0] min-[1100px]:p-6 pb-4 min-[1100px]:pb-7 max-[1099px]:mb-3 max-[1099px]:rounded-[16px] max-[1099px]:border max-[1099px]:border-[#e6e2d6] max-[1099px]:bg-white max-[1099px]:px-4 max-[1099px]:pt-3 max-[1099px]:pb-2 max-[1099px]:shadow-[0_1px_4px_rgba(23,63,44,0.05)]">
                <div className="mb-[10px] flex items-center justify-between">
                  <span className="text-[12px] font-[600] tracking-[.05em] text-[#888] max-[1099px]:text-[14px] max-[1099px]:font-bold max-[1099px]:text-[#173f2c]">基本情報</span>
                  <button type="button" onClick={() => goToStep(1)} className="-my-1.5 -mr-2 rounded-[6px] px-2 py-1.5 text-[12px] font-[500] text-[#173f2c] hover:bg-[#eef5f0] max-[1099px]:mr-0 max-[1099px]:rounded-full max-[1099px]:border max-[1099px]:border-[#e1d6b4] max-[1099px]:px-3 max-[1099px]:py-1 max-[1099px]:font-semibold">編集</button>
                </div>
                {[
                  { label: "イベント名", val: form.title || null },
                  { label: "概要", val: form.description || null },
                  { label: "主催者名", val: form.organizerName || null },
                  { label: "連絡先", val: form.organizerContact || null },
                  { label: "タグ", val: selectedTagLabels !== "—" ? selectedTagLabels : null },
                  { label: "画像", val: form.imageUrl ? "設定済み" : null },
                ].map(({ label, val }) => (
                  <div key={label} className="flex items-start justify-between gap-[10px] border-b border-[#f5f3ef] py-[9px] last:border-b-0">
                    <span className="w-[90px] shrink-0 text-[12px] text-[#888]">{label}</span>
                    <span className="flex-1 text-right text-[13px] font-[500] leading-[1.5]" style={{ color: val ? "#1a1a1a" : "#ccc", fontWeight: val ? 500 : 400 }}>{val ?? "未入力"}</span>
                  </div>
                ))}
              </div>

              {/* 開催・詳細確認 */}
              <div className="min-[1100px]:flex-1 min-[1100px]:min-h-0 min-[1100px]:overflow-y-auto min-[1100px]:border-r min-[1100px]:border-[#e8e6e0] min-[1100px]:p-6 pb-4 min-[1100px]:pb-7 max-[1099px]:mb-3 max-[1099px]:rounded-[16px] max-[1099px]:border max-[1099px]:border-[#e6e2d6] max-[1099px]:bg-white max-[1099px]:px-4 max-[1099px]:pt-3 max-[1099px]:pb-2 max-[1099px]:shadow-[0_1px_4px_rgba(23,63,44,0.05)]">
                <div className="mb-[10px] flex items-center justify-between">
                  <span className="text-[12px] font-[600] tracking-[.05em] text-[#888] max-[1099px]:text-[14px] max-[1099px]:font-bold max-[1099px]:text-[#173f2c]">開催情報</span>
                  <button type="button" onClick={() => goToStep(2)} className="-my-1.5 -mr-2 rounded-[6px] px-2 py-1.5 text-[12px] font-[500] text-[#173f2c] hover:bg-[#eef5f0] max-[1099px]:mr-0 max-[1099px]:rounded-full max-[1099px]:border max-[1099px]:border-[#e1d6b4] max-[1099px]:px-3 max-[1099px]:py-1 max-[1099px]:font-semibold">編集</button>
                </div>
                {[
                  { label: "開催日時", val: dateStr !== "—" ? dateStr : null },
                  ...(form.endDate && form.endDate > form.date
                    ? [{ label: "開催パターン", val: "期間（毎日開催）" }]
                    : []),
                  ...(form.recurrence && form.recurrence !== "none"
                    ? [{
                        label: "開催パターン",
                        val: form.recurrence === "weekly"
                          ? `毎週開催（全${form.recurrenceCount ?? 4}回）`
                          : `毎月開催（全${form.recurrenceCount ?? 4}回）`,
                      }]
                    : []),
                  { label: "開催場所", val: form.location || null },
                  { label: "都道府県", val: form.prefecture || null },
                  { label: "住所", val: form.address || null },
                  { label: "参加費", val: `${form.price}円${form.price === 0 ? "（無料）" : ""}` },
                ].map(({ label, val }) => (
                  <div key={label} className="flex items-start justify-between gap-[10px] border-b border-[#f5f3ef] py-[9px] last:border-b-0">
                    <span className="w-[90px] shrink-0 text-[12px] text-[#888]">{label}</span>
                    <span className="flex-1 text-right text-[13px] font-[500] leading-[1.5]" style={{ color: val ? "#1a1a1a" : "#ccc", fontWeight: val ? 500 : 400 }}>{val ?? "未入力"}</span>
                  </div>
                ))}
                <div className="mt-[20px] mb-[10px] flex items-center justify-between">
                  <span className="text-[12px] font-[600] tracking-[.05em] text-[#888] max-[1099px]:text-[14px] max-[1099px]:font-bold max-[1099px]:text-[#173f2c]">詳細情報</span>
                  <button type="button" onClick={() => goToStep(3)} className="-my-1.5 -mr-2 rounded-[6px] px-2 py-1.5 text-[12px] font-[500] text-[#173f2c] hover:bg-[#eef5f0] max-[1099px]:mr-0 max-[1099px]:rounded-full max-[1099px]:border max-[1099px]:border-[#e1d6b4] max-[1099px]:px-3 max-[1099px]:py-1 max-[1099px]:font-semibold">編集</button>
                </div>
                {[
                  { label: "定員", val: form.capacity ? `${form.capacity}人` : "未設定（無制限）" },
                  { label: "締め切り", val: form.registrationDeadline ? new Date(form.registrationDeadline).toLocaleDateString("ja-JP") : null },
                  { label: "持ち物", val: form.itemsToBring?.length ? form.itemsToBring.join("、") : null },
                  { label: "備考", val: form.registrationNote || null },
                ].map(({ label, val }) => (
                  <div key={label} className="flex items-start justify-between gap-[10px] border-b border-[#f5f3ef] py-[9px] last:border-b-0">
                    <span className="w-[90px] shrink-0 text-[12px] text-[#888]">{label}</span>
                    <span className="flex-1 text-right text-[13px] leading-[1.5]" style={{ color: val && val !== "未設定（無制限）" ? "#1a1a1a" : "#999", fontWeight: val && val !== "未設定（無制限）" ? 500 : 400 }}>{val ?? "—"}</span>
                  </div>
                ))}
              </div>

              {/* 公開アクション */}
              <div className="min-[1100px]:flex-1 min-[1100px]:min-h-0 min-[1100px]:overflow-y-auto min-[1100px]:p-6 pb-20 min-[1100px]:pb-7">
                <div className="mb-[10px] text-[12px] font-[600] tracking-[.05em] text-[#888]">公開の確認</div>
                {missingRequired && <div className="mb-[16px] hidden min-[1100px]:block">{missingBox}</div>}
                <div className="mb-[16px] rounded-[10px] border border-[#e8e6e0] bg-[#fafaf8] p-[14px]">
                  <p className="mb-[8px] text-[13px] leading-[1.7] text-[#555]">
                    保存は下書きとして行われます。
                    <br />
                    下書きは「掲載管理」から編集できます。
                  </p>
                  <label className="flex cursor-pointer items-start gap-[6px]">
                    <input type="checkbox" checked={agreedToTerms} onChange={e => setAgreedToTerms(e.target.checked)} className="mt-[1px] h-[18px] w-[18px] shrink-0" style={{ accentColor: "#173f2c" }} />
                    <span className="text-[13px] leading-[1.5] text-[#555]">掲載内容の責任を理解し、<Link href="/terms" target="_blank" className="text-[#c8a84b]">利用規約</Link>に同意する</span>
                  </label>
                </div>
                <div className="flex flex-col gap-[7px]">
                  <button type="button" onClick={saveDraft} disabled={!!submitting} className="w-full rounded-[9px] border border-[#e8e6e0] bg-white py-[12px] text-[14px] font-[500] hover:bg-[#f5f4f0] disabled:opacity-50">
                    {submitting === "draft" ? "保存中…" : "下書き保存"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (!agreedToTerms) { showToast("error","利用規約への同意が必要です"); return; } if (missingRequired) { showToast("error","必須項目を入力してください"); return; } setShowPublishConfirm(true); }}
                    disabled={!!submitting}
                    className="w-full rounded-[9px] py-[12px] text-[14px] font-[600] text-white transition disabled:opacity-50 max-[1099px]:hidden"
                    style={{ background: !missingRequired && agreedToTerms ? "#2f7d4e" : "#bbb" }}
                  >
                    {submitting === "publish" ? "公開中…" : "公開する"}
                  </button>
                </div>
                <p className="mt-[10px] text-center text-[12px] text-[#888]">下書きは「掲載管理」から編集できます</p>
              </div>
            </div>
            )
          )}
        </div>

        {/* ── Side panel (PC, steps 1–3) ── */}
        {currentStep < 4 && !showPassSettings && (
          <EventFormSidePanel
            form={form}
            currentStep={currentStep}
            onNext={goNext}
            onPrev={goPrev}
            nextLabel={nextLabels[currentStep]}
            hideNav
            focusCurrentStep
          />
        )}
      </div>

      {/* 下に固定したボタン列のぶんの余白（スマホ） */}
      {!publishDone && !showPassSettings ? (
        <div className="h-[calc(76px+env(safe-area-inset-bottom,0px))] shrink-0 min-[1100px]:hidden" aria-hidden />
      ) : null}

      {/* ── Footer nav (mobile step 1–3) ── */}
      {currentStep < 4 && !showPassSettings && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e8e6e0] bg-white/95 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] backdrop-blur min-[1100px]:hidden">
          <div className="mx-auto flex max-w-[680px] items-center gap-2">
            {/* 戻る（2ページ目から）・下書き保存は控えめに、「次へ」をいちばん目立たせる */}
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={goPrev}
                aria-label="戻る"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white text-[#2f4a3a]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
              </button>
            ) : null}
            <button
              type="button"
              onClick={saveDraft}
              disabled={submitting === "draft"}
              className="flex h-12 shrink-0 flex-col items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white px-3 text-[#2f4a3a] disabled:opacity-50"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
              <span className="mt-0.5 text-[10px] font-bold leading-none">{submitting === "draft" ? "保存中" : "下書き"}</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] px-4 text-[15px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.22)]"
            >
              <span className="truncate">{nextLabels[currentStep]}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>
      )}
      {currentStep === 4 && !publishDone && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e8e6e0] bg-white/95 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] backdrop-blur min-[1100px]:hidden">
          <div className="mx-auto flex max-w-[680px] items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              aria-label="戻る"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#e3ece5] bg-white text-[#2f4a3a]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            {missingRequired ? (
              // 足りない項目があるときは、押すと上のお知らせへ（何が足りないか分かるように）
              // 足りない項目があるときは、いちばん上の足りない項目へそのまま移る（上のお知らせと同じ文を2回出さない）
              <button
                type="button"
                onClick={() => goToField(missingList[0].field, missingList[0].step)}
                className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-[14px] border border-[#f0c2aa] bg-[#fff7f2] px-3 text-[#a8481c]"
              >
                <span className="text-[10.5px] font-semibold leading-tight">あと{missingCount}つで公開できます</span>
                <span className="max-w-full truncate text-[14px] font-bold leading-tight">{missingList[0].label}から入れる ›</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { if (!agreedToTerms) { showToast("error","利用規約への同意が必要です"); return; } setShowPublishConfirm(true); }}
                disabled={!!submitting}
                className={[
                  "flex h-12 min-w-0 flex-1 items-center justify-center gap-[6px] rounded-[14px] text-[15px] font-bold disabled:opacity-50",
                  agreedToTerms
                    ? "border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.22)]"
                    : "border border-[#e3ece5] bg-[#eef1ec] text-[#7b877f]",
                ].join(" ")}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                {submitting === "publish" ? "公開中…" : agreedToTerms ? "公開する" : "同意して公開する"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Publish confirm modal ── */}
      {showPublishConfirm && !publishDone && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setShowPublishConfirm(false)} aria-hidden />
          <div className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[16px] border border-[#e8e6e0] bg-white p-6 shadow-xl">
            <p className="font-[600] text-[#1a1a1a]">この内容で公開しますか？</p>
            <p className="mt-2 text-[14px] leading-relaxed text-[#888]">公開後も編集できます。</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowPublishConfirm(false)} className="rounded-[10px] border border-[#e8e6e0] px-4 py-2 text-[13px] text-[#555]">戻る</button>
              <button
                type="button"
                onClick={() => { setShowPublishConfirm(false); publishEvent(); }}
                disabled={submitting !== null}
                className="flex-1 rounded-[10px] py-2 text-[13px] font-[600] text-white transition disabled:opacity-50"
                style={{ background: "#2f7d4e" }}
              >
                {submitting === "publish" ? "公開中..." : "公開する"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function NewEventPage() {
  return (
    <Suspense fallback={<NewEventPageSkeleton />}>
      <NewEventPageEntry />
    </Suspense>
  );
}

function NewEventPageEntry() {
  const searchParams = useSearchParams();
  const previewSuccess = isDevPreviewSuccessQuery(searchParams.get("previewSuccess"));
  const content = <NewEventPageContent />;
  if (previewSuccess) return content;
  return <OrganizerRegistrationGate>{content}</OrganizerRegistrationGate>;
}
