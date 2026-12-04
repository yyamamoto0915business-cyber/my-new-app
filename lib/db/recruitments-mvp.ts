/**
 * MachiGlyph MVP: 募集・応募・チャット用のDB操作
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getOrganizerAccess } from "@/lib/organizer/team";
import {
  type ApplicationFormAnswers,
  type ApplicationFormConfig,
  parseApplicationFormAnswers,
  parseApplicationFormConfig,
} from "@/lib/recruitment-application-form";
import { normalizeGalleryImages } from "@/lib/gallery-images";

export type RecruitmentStatus = "draft" | "public" | "closed";

export type RecruitmentRole = { name: string; count: number };

export type RecruitmentMvp = {
  id: string;
  organizer_id: string;
  event_id: string | null;
  type: string;
  title: string;
  description: string;
  status: RecruitmentStatus;
  start_at: string | null;
  end_at: string | null;
  meeting_place: string | null;
  meeting_lat: number | null;
  meeting_lng: number | null;
  roles: RecruitmentRole[];
  capacity: number | null;
  items_to_bring: string | null;
  provisions: string | null;
  notes: string | null;
  image_url: string | null;
  gallery_images: string[];
  role: string | null;
  time_slot: string | null;
  compensation_type: string | null;
  compensation_note: string | null;
  application_form_config: ApplicationFormConfig | null;
  /** 出店者募集：出店料（円）。null＝書いていない、0＝無料 */
  fee_amount?: number | null;
  fee_note?: string | null;
  /** 申し込みのしめきり */
  apply_deadline?: string | null;
  /** 出店料をアプリ（カード）で受け取るか */
  fee_online?: boolean;
  /** 中止のときの返金の決まり：full＝全額返金・none＝返金なし・custom＝refund_note に書く */
  refund_policy?: "full" | "none" | "custom" | null;
  refund_note?: string | null;
  created_at: string;
  updated_at: string;
};

export type ApplicationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "canceled"
  | "applied"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "on_hold";

export type RecruitmentApplicationMvp = {
  id: string;
  recruitment_id: string;
  user_id: string;
  status: ApplicationStatus;
  message: string | null;
  checked_in_at: string | null;
  role_assigned: string | null;
  organizer_memo: string | null;
  form_answers: ApplicationFormAnswers | null;
  form_completed_at: string | null;
  created_at: string;
};

function mapApplicationRow(r: Record<string, unknown>): RecruitmentApplicationMvp {
  return {
    id: String(r.id),
    recruitment_id: String(r.recruitment_id),
    user_id: String(r.user_id),
    status: r.status as ApplicationStatus,
    message: (r.message as string | null) ?? null,
    checked_in_at: (r.checked_in_at as string | null) ?? null,
    role_assigned: (r.role_assigned as string | null) ?? null,
    organizer_memo: (r.organizer_memo as string | null) ?? null,
    form_answers: r.form_answers ? parseApplicationFormAnswers(r.form_answers) : null,
    form_completed_at: (r.form_completed_at as string | null) ?? null,
    created_at: String(r.created_at),
  };
}

function parseRoles(v: unknown): RecruitmentRole[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r): r is { name?: string; count?: number } => r != null && typeof r === "object")
    .map((r) => ({ name: String(r.name ?? ""), count: Number(r.count ?? 0) }));
}

function mapRecruitmentRow(r: Record<string, unknown>): RecruitmentMvp & Record<string, unknown> {
  return {
    ...r,
    roles: parseRoles(r.roles),
    gallery_images: normalizeGalleryImages(r.gallery_images),
    application_form_config: r.application_form_config
      ? parseApplicationFormConfig(r.application_form_config)
      : null,
  } as RecruitmentMvp & Record<string, unknown>;
}

/** 公開中の募集を取得（おすすめ・一覧用） */
export async function fetchPublicRecruitments(
  supabase: SupabaseClient,
  options?: { limit?: number; hasMeetingPlace?: boolean }
): Promise<(RecruitmentMvp & { organizers?: { organization_name: string | null }; events?: { title: string; date: string } | null })[]> {
  const limit = options?.limit ?? 50;
  let query = supabase
    .from("recruitments")
    // organizers join は RLS で遅くなりやすいため一覧では外す
    .select("*, events(title, date, prefecture)")
    .eq("status", "public")
    .order("start_at", { ascending: true, nullsFirst: false })
    .limit(limit);

  if (options?.hasMeetingPlace) {
    query = query.not("meeting_place", "is", null);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((r) => mapRecruitmentRow(r as Record<string, unknown>)) as (RecruitmentMvp & {
    organizers?: { organization_name: string | null };
    events?: { title: string; date: string } | null;
  })[];
}

/** おすすめ3件（公開中・直近の開始日） */
export async function fetchRecommendedRecruitments(
  supabase: SupabaseClient,
  limit = 3
): Promise<(RecruitmentMvp & { organizers?: { organization_name: string | null } })[]> {
  const { data, error } = await supabase
    .from("recruitments")
    .select("*, events(title, date, prefecture)")
    .eq("status", "public")
    .not("meeting_place", "is", null)
    .order("start_at", { ascending: true, nullsFirst: false })
    .limit(limit);

  if (error) throw error;

  return (data ?? []).map((r) => mapRecruitmentRow(r as Record<string, unknown>)) as (RecruitmentMvp & {
    organizers?: { organization_name: string | null };
  })[];
}

/** 募集1件取得 */
export async function fetchRecruitmentById(
  supabase: SupabaseClient,
  id: string
): Promise<(RecruitmentMvp & { organizers?: { organization_name: string | null; contact_email: string | null } }) | null> {
  const { data, error } = await supabase
    .from("recruitments")
    .select("*, organizers(organization_name, contact_email), events(title, date, prefecture)")
    .eq("id", id)
    .single();

  if (error || !data) return null;

  return mapRecruitmentRow(data as Record<string, unknown>) as RecruitmentMvp & {
    organizers?: { organization_name: string | null; contact_email: string | null };
  };
}

/**
 * 公開ボランティア詳細用。
 * `organizers` join は RLS で遅くなりやすいため含めない。
 */
export async function fetchPublicVolunteerRecruitmentById(
  supabase: SupabaseClient,
  id: string
): Promise<(RecruitmentMvp & { events?: { title: string; date: string; prefecture?: string | null } | null }) | null> {
  const { data, error } = await supabase
    .from("recruitments")
    .select("*, events(title, date, prefecture)")
    .eq("id", id)
    .eq("status", "public")
    .maybeSingle();

  if (error || !data) return null;

  return mapRecruitmentRow(data as Record<string, unknown>) as RecruitmentMvp & {
    events?: { title: string; date: string; prefecture?: string | null } | null;
  };
}

/** 主催者の募集一覧 */
export async function fetchRecruitmentsByOrganizer(
  supabase: SupabaseClient,
  organizerId: string
): Promise<RecruitmentMvp[]> {
  const { data, error } = await supabase
    .from("recruitments")
    .select("*")
    .eq("organizer_id", organizerId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((r) => mapRecruitmentRow(r as Record<string, unknown>)) as RecruitmentMvp[];
}

/**
 * profile_id から、その人が動かす organizer_id を取得。
 * 本人の主催者があればそれ。なければ TEAM のメンバーとして所属する主催者（lib/organizer/team.ts）。
 * 役割（管理者・編集者・スタッフ）が要るときは getOrganizerAccess を使う。
 */
export async function getOrganizerIdByProfileId(
  supabase: SupabaseClient,
  profileId: string
): Promise<string | null> {
  const access = await getOrganizerAccess(supabase, profileId);
  return access?.organizerId ?? null;
}

export type RecruitmentCreateInput = {
  title: string;
  description: string;
  status?: RecruitmentStatus;
  start_at?: string | null;
  end_at?: string | null;
  meeting_place?: string | null;
  meeting_lat?: number | null;
  meeting_lng?: number | null;
  roles?: RecruitmentRole[];
  capacity?: number | null;
  items_to_bring?: string | null;
  provisions?: string | null;
  notes?: string | null;
  image_url?: string | null;
  gallery_images?: string[];
  event_id?: string | null;
  type?: string;
  application_form_config?: ApplicationFormConfig | null;
  fee_amount?: number | null;
  fee_note?: string | null;
  apply_deadline?: string | null;
  fee_online?: boolean;
  refund_policy?: "full" | "none" | "custom" | null;
  refund_note?: string | null;
};

/** 募集作成 */
export async function createRecruitmentMvp(
  supabase: SupabaseClient,
  organizerId: string,
  input: RecruitmentCreateInput
): Promise<string> {
  const { data, error } = await supabase
    .from("recruitments")
    .insert({
      organizer_id: organizerId,
      event_id: input.event_id ?? null,
      type: input.type ?? "volunteer",
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status ?? "draft",
      start_at: input.start_at ?? null,
      end_at: input.end_at ?? null,
      meeting_place: input.meeting_place?.trim() || null,
      meeting_lat: input.meeting_lat ?? null,
      meeting_lng: input.meeting_lng ?? null,
      roles: input.roles ?? [],
      capacity: input.capacity ?? null,
      items_to_bring: input.items_to_bring?.trim() || null,
      provisions: input.provisions?.trim() || null,
      notes: input.notes?.trim() || null,
      image_url: input.image_url?.trim() || null,
      gallery_images: normalizeGalleryImages(input.gallery_images),
      ...(input.application_form_config !== undefined && {
        application_form_config: input.application_form_config,
      }),
      fee_amount: input.fee_amount ?? null,
      fee_note: input.fee_note?.trim() || null,
      apply_deadline: input.apply_deadline ?? null,
      fee_online: input.fee_online ?? false,
      refund_policy: input.refund_policy ?? null,
      refund_note: input.refund_note?.trim() || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
}

/** 募集更新 */
export async function updateRecruitmentMvp(
  supabase: SupabaseClient,
  recruitmentId: string,
  organizerId: string,
  input: Partial<RecruitmentCreateInput>
): Promise<void> {
  const { error } = await supabase
    .from("recruitments")
    .update({
      ...(input.title != null && { title: input.title.trim() }),
      ...(input.description != null && { description: input.description.trim() }),
      ...(input.status != null && { status: input.status }),
      ...(input.start_at !== undefined && { start_at: input.start_at }),
      ...(input.end_at !== undefined && { end_at: input.end_at }),
      ...(input.meeting_place !== undefined && { meeting_place: input.meeting_place?.trim() || null }),
      ...(input.meeting_lat !== undefined && { meeting_lat: input.meeting_lat }),
      ...(input.meeting_lng !== undefined && { meeting_lng: input.meeting_lng }),
      ...(input.roles !== undefined && { roles: input.roles }),
      ...(input.capacity !== undefined && { capacity: input.capacity }),
      ...(input.items_to_bring !== undefined && { items_to_bring: input.items_to_bring?.trim() || null }),
      ...(input.provisions !== undefined && { provisions: input.provisions?.trim() || null }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
      ...(input.image_url !== undefined && { image_url: input.image_url?.trim() || null }),
      ...(input.gallery_images !== undefined && {
        gallery_images: normalizeGalleryImages(input.gallery_images),
      }),
      ...(input.application_form_config !== undefined && {
        application_form_config: input.application_form_config,
      }),
      ...(input.fee_amount !== undefined && { fee_amount: input.fee_amount }),
      ...(input.fee_note !== undefined && { fee_note: input.fee_note?.trim() || null }),
      ...(input.apply_deadline !== undefined && { apply_deadline: input.apply_deadline }),
      ...(input.fee_online !== undefined && { fee_online: input.fee_online }),
      ...(input.refund_policy !== undefined && { refund_policy: input.refund_policy }),
      ...(input.refund_note !== undefined && { refund_note: input.refund_note?.trim() || null }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", recruitmentId)
    .eq("organizer_id", organizerId);

  if (error) throw error;
}

/** 応募作成（status: pending） */
export async function createApplication(
  supabase: SupabaseClient,
  recruitmentId: string,
  userId: string,
  message?: string,
  options?: { formRequired?: boolean }
): Promise<string> {
  const formRequired = options?.formRequired ?? true;
  const { data, error } = await supabase
    .from("recruitment_applications")
    .insert({
      recruitment_id: recruitmentId,
      user_id: userId,
      status: "pending",
      message: message?.trim() || null,
      form_answers: null,
      form_completed_at: formRequired ? null : new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
}

export type MyVolunteerApplication = {
  id: string;
  recruitmentId: string;
  status: ApplicationStatus;
  createdAt: string;
  title: string;
  roleLabel: string | null;
  eventId: string | null;
  startAt: string | null;
  meetingPlace: string | null;
  imageUrl: string | null;
};

/** 自分のボランティア応募一覧（マイページ用） */
export async function fetchMyVolunteerApplications(
  supabase: SupabaseClient,
  userId: string,
  limit = 30
): Promise<MyVolunteerApplication[]> {
  const { data, error } = await supabase
    .from("recruitment_applications")
    .select(
      "id, recruitment_id, status, created_at, recruitments(id, title, roles, event_id, start_at, meeting_place, image_url)"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return data.map((row) => {
    const r = row as {
      id: string;
      recruitment_id: string;
      status: ApplicationStatus;
      created_at: string;
      recruitments?:
        | {
            id?: string;
            title?: string;
            roles?: unknown;
            event_id?: string | null;
            start_at?: string | null;
            meeting_place?: string | null;
            image_url?: string | null;
          }
        | {
            id?: string;
            title?: string;
            roles?: unknown;
            event_id?: string | null;
            start_at?: string | null;
            meeting_place?: string | null;
            image_url?: string | null;
          }[]
        | null;
    };
    const rec = Array.isArray(r.recruitments) ? r.recruitments[0] : r.recruitments;
    const roles = parseRoles(rec?.roles);
    return {
      id: r.id,
      recruitmentId: r.recruitment_id,
      status: r.status,
      createdAt: r.created_at,
      title: rec?.title?.trim() || "募集",
      roleLabel: roles[0]?.name?.trim() || null,
      eventId: rec?.event_id ?? null,
      startAt: rec?.start_at ?? null,
      meetingPlace: rec?.meeting_place ?? null,
      imageUrl: rec?.image_url ?? null,
    };
  });
}

/** 自分の応募1件（フォーム用） */
export async function fetchMyApplication(
  supabase: SupabaseClient,
  recruitmentId: string,
  userId: string
): Promise<RecruitmentApplicationMvp | null> {
  const { data, error } = await supabase
    .from("recruitment_applications")
    .select("*")
    .eq("recruitment_id", recruitmentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return null;
  return mapApplicationRow(data as Record<string, unknown>);
}

/** フォーム回答を下書き保存（未提出のまま） */
export async function saveApplicationFormDraft(
  supabase: SupabaseClient,
  applicationId: string,
  userId: string,
  answers: ApplicationFormAnswers,
  messageFromForm?: string | null
): Promise<void> {
  const { error } = await supabase
    .from("recruitment_applications")
    .update({
      form_answers: answers,
      ...(messageFromForm !== undefined && {
        message: messageFromForm?.trim() || null,
      }),
    })
    .eq("id", applicationId)
    .eq("user_id", userId)
    .is("form_completed_at", null);

  if (error) throw error;
}

/** フォーム回答を提出 */
export async function submitApplicationFormAnswers(
  supabase: SupabaseClient,
  applicationId: string,
  userId: string,
  answers: ApplicationFormAnswers,
  messageFromForm?: string | null
): Promise<void> {
  const { error } = await supabase
    .from("recruitment_applications")
    .update({
      form_answers: answers,
      form_completed_at: new Date().toISOString(),
      ...(messageFromForm !== undefined && {
        message: messageFromForm?.trim() || null,
      }),
    })
    .eq("id", applicationId)
    .eq("user_id", userId);

  if (error) throw error;
}

/** 未提出フォームの応募一覧（お知らせバナー用） */
export async function fetchPendingApplicationForms(
  supabase: SupabaseClient,
  userId: string
): Promise<
  {
    applicationId: string;
    recruitmentId: string;
    title: string;
    roleLabel: string | null;
    createdAt: string;
    applicationFormConfig: ApplicationFormConfig | null;
  }[]
> {
  const { data, error } = await supabase
    .from("recruitment_applications")
    .select("id, recruitment_id, created_at, recruitments(title, roles, application_form_config)")
    .eq("user_id", userId)
    .is("form_completed_at", null)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];

  return data.map((row) => {
    const r = row as {
      id: string;
      recruitment_id: string;
      created_at: string;
      recruitments?:
        | { title?: string; roles?: unknown; application_form_config?: unknown }
        | { title?: string; roles?: unknown; application_form_config?: unknown }[]
        | null;
    };
    const rec = Array.isArray(r.recruitments) ? r.recruitments[0] : r.recruitments;
    const roles = parseRoles(rec?.roles);
    return {
      applicationId: r.id,
      recruitmentId: r.recruitment_id,
      title: rec?.title?.trim() || "募集",
      roleLabel: roles[0]?.name?.trim() || null,
      createdAt: r.created_at,
      applicationFormConfig: rec?.application_form_config
        ? parseApplicationFormConfig(rec.application_form_config)
        : null,
    };
  });
}

/** 応募ステータス取得 */
export async function getApplicationStatus(
  supabase: SupabaseClient,
  recruitmentId: string,
  userId: string
): Promise<ApplicationStatus | null> {
  const { data, error } = await supabase
    .from("recruitment_applications")
    .select("status")
    .eq("recruitment_id", recruitmentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return null;
  return data.status as ApplicationStatus;
}

/** 募集の応募者一覧（主催者用） */
export async function fetchApplicationsByRecruitment(
  supabase: SupabaseClient,
  recruitmentId: string
): Promise<(RecruitmentApplicationMvp & { user?: { display_name: string | null; email: string | null } })[]> {
  const { data, error } = await supabase
    .from("recruitment_applications")
    .select("*, user:profiles(display_name, email)")
    .eq("recruitment_id", recruitmentId)
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown> & {
      user?: { display_name: string | null; email: string | null };
    };
    return {
      ...mapApplicationRow(r),
      user: r.user,
    };
  });
}

/** 応募ステータス更新（採用/不採用/チェックイン/役割/メモ） */
export async function updateApplicationStatus(
  supabase: SupabaseClient,
  applicationId: string,
  updates: {
    status?: ApplicationStatus;
    checked_in_at?: string | null;
    role_assigned?: string | null;
    organizer_memo?: string | null;
  }
): Promise<void> {
  const { error } = await supabase
    .from("recruitment_applications")
    .update({
      ...(updates.status != null && { status: updates.status }),
      ...(updates.checked_in_at !== undefined && { checked_in_at: updates.checked_in_at }),
      ...(updates.role_assigned !== undefined && { role_assigned: updates.role_assigned }),
      ...(updates.organizer_memo !== undefined && { organizer_memo: updates.organizer_memo }),
    })
    .eq("id", applicationId);

  if (error) throw error;
}
