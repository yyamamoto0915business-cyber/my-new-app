import { isEventKindKey } from "@/lib/events/kinds";
import { getOrganizerAccess, roleAtLeast, type OrganizerRole } from "@/lib/organizer/team";
import { endedEventsOrFilter, isEventEndedBy, upcomingEventsOrFilter } from "@/lib/event-dates";
import { sanitizeEventQuestions, type EventAnswers, type EventQuestion } from "@/lib/event-questions";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DbEvent, Event, EventFormData } from "./types";
import { normalizeGalleryImages } from "@/lib/gallery-images";
import { filterOutSampleEvents, isPublicEventLike } from "../sample-events";
import { getJstTodayYmd } from "../jst-date";
import { normalizeEventStatus, PUBLIC_EVENT_STATUSES } from "../public-events";
import { normalizeEventRecurrence, normalizeRecurrenceCount } from "../event-recurrence";
import {
  normalizeCheckInMethod,
  normalizePaymentMethod,
} from "../event-pass-settings";
import {
  DEFAULT_ONLINE_LINK_DISPLAY_TIMING,
  DEFAULT_ONLINE_LINK_VISIBILITY,
  ONLINE_LOCATION_PLACEHOLDER,
  isOnlineCapableFormat,
  normalizeEventFormat,
  normalizeOnlineLinkDisplayTiming,
  normalizeOnlineService,
} from "../event-online";

function participationModeFromDb(
  db: DbEvent & { participation_mode?: string | null }
): "required" | "optional" | "none" {
  const mode = db.participation_mode;
  if (mode === "required" || mode === "optional" || mode === "none")
    return mode;
  return db.requires_registration ? "required" : "none";
}

function onlineFieldsFromDb(
  db: DbEvent,
  includeSecrets: boolean
): Partial<Event> {
  const eventFormat = normalizeEventFormat(db.event_format);
  const base: Partial<Event> = { eventFormat };
  if (!includeSecrets) return base;
  return {
    ...base,
    onlineService: normalizeOnlineService(db.online_service),
    onlineJoinUrl: db.online_join_url?.trim() || null,
    onlineMeetingId: db.online_meeting_id?.trim() || null,
    onlinePasscode: db.online_passcode?.trim() || null,
    onlineGuideMessage: db.online_guide_message?.trim() || null,
    onlineLinkVisibility:
      db.online_link_visibility === "pass_holders_only"
        ? "pass_holders_only"
        : DEFAULT_ONLINE_LINK_VISIBILITY,
    onlineLinkDisplayTiming: normalizeOnlineLinkDisplayTiming(
      db.online_link_display_timing
    ),
    publicPageLinkVisible: db.public_page_link_visible === true,
  };
}

/** organizers 結合済みの行 → Event（fetchEventById / createEvent 共通） */
function mapJoinedEventRowToEvent(
  row: Record<string, unknown>,
  options?: { includeOnlineSecrets?: boolean }
): Event {
  const org = row.organizers as {
    organization_name: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    profile: { display_name: string | null; email: string | null };
  } | null;
  const name =
    org?.organization_name ??
    org?.profile?.display_name ??
    org?.profile?.email ??
    "主催者";
  const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
  return dbEventToEvent(row as unknown as DbEvent, name, contact, {
    includeOnlineSecrets: options?.includeOnlineSecrets ?? true,
  });
}

function dbEventToEvent(
  db: DbEvent & {
    image_url?: string | null;
    gallery_images?: string[] | null;
    participation_mode?: string | null;
  },
  organizerName: string,
  organizerContact?: string,
  options?: { includeOnlineSecrets?: boolean }
): Event {
  const participationMode = participationModeFromDb(db);
  const recurrence = normalizeEventRecurrence(db.recurrence);
  const includeSecrets = options?.includeOnlineSecrets ?? false;
  const displayName = db.organizer_display_name?.trim();
  const contactFromEvent = db.organizer_contact?.trim();
  return {
    id: db.id,
    status: normalizeEventStatus(db.status),
    publishedAt: db.published_at ?? undefined,
    title: db.title,
    imageUrl: db.image_url?.trim() || null,
    galleryImages: normalizeGalleryImages(db.gallery_images),
    description: db.description,
    date: db.date,
    endDate: db.end_date ?? null,
    applicationQuestions: sanitizeEventQuestions(db.application_questions),
    // DB は「10:00:00」で返すので、画面ではどこでも「10:00」になるようそろえる
    startTime: db.start_time ? db.start_time.slice(0, 5) : db.start_time,
    endTime: db.end_time ? db.end_time.slice(0, 5) : undefined,
    location: db.location,
    address: db.address,
    storeId: db.store_id ?? null,
    price: db.price,
    priceNote: db.price_note ?? undefined,
    organizerName: displayName || organizerName,
    organizerContact: contactFromEvent || organizerContact,
    rainPolicy: db.rain_policy ?? undefined,
    itemsToBring: db.items_to_bring ?? undefined,
    access: db.access ?? undefined,
    childFriendly: db.child_friendly ?? false,
    kind: isEventKindKey(db.kind) ? db.kind : null,
    latitude: db.latitude ?? undefined,
    longitude: db.longitude ?? undefined,
    prefecture: db.prefecture ?? undefined,
    city: db.city ?? undefined,
    area: db.area ?? undefined,
    tags: db.tags ?? undefined,
    sponsorTicketPrices: db.sponsor_ticket_prices ?? undefined,
    sponsorPerks: db.sponsor_perks ?? undefined,
    prioritySlots: db.priority_slots ?? undefined,
    englishGuideAvailable: db.english_guide_available ?? undefined,
    capacity: db.capacity ?? undefined,
    requiresRegistration: participationMode === "required",
    participationMode,
    paymentMethod: normalizePaymentMethod(
      (db as DbEvent & { payment_method?: string | null }).payment_method
    ),
    checkInMethod: normalizeCheckInMethod(
      (db as DbEvent & { check_in_method?: string | null }).check_in_method
    ),
    passConfigured: Boolean(
      (db as DbEvent & { pass_configured?: boolean | null }).pass_configured
    ),
    registrationDeadline: db.registration_deadline ?? undefined,
    registrationNote: db.registration_note ?? undefined,
    recurrence,
    recurrenceCount:
      recurrence === "none" ? null : normalizeRecurrenceCount(db.recurrence_count, recurrence),
    ...onlineFieldsFromDb(db, includeSecrets),
    createdAt: db.created_at,
    isPublic: db.is_public ?? null,
    isSample: db.is_sample ?? null,
  };
}

export async function fetchEvents(supabase: SupabaseClient, limit?: number): Promise<Event[]> {
  let query = supabase
    .from("events")
    .select(
      `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    // Legacy compatibility: older rows may use status="public"
    .in("status", [...PUBLIC_EVENT_STATUSES])
    .order("date", { ascending: true });

  if (limit) query = query.limit(limit);

  const { data, error } = await query;

  if (error) throw error;

  const events = (data ?? []).map((row: Record<string, unknown>) => {
    const dbRow = row as unknown as DbEvent & { organizer_id?: string };
    const org = row.organizers as {
      organization_name: string | null;
      contact_email: string | null;
      contact_phone: string | null;
      profile: { display_name: string | null; email: string | null };
    } | null;
    const name =
      org?.organization_name ??
      org?.profile?.display_name ??
      org?.profile?.email ??
      "主催者";
    const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
    const event = dbEventToEvent(row as unknown as DbEvent, name, contact);
    return { ...event, organizerId: dbRow.organizer_id ?? null };
  });

  const withoutSample = filterOutSampleEvents(events);
  const publicEvents = withoutSample.filter((e) => isPublicEventLike(e));

  // 公開API用: status / isPublic / isSample 判定でフィルタ
  return publicEvents;
}

export async function getOrganizerIdByEventId(
  supabase: SupabaseClient,
  eventId: string
): Promise<string | null> {
  const { data: ev, error } = await supabase
    .from("events")
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (error) {
    console.warn("[getOrganizerIdByEventId]", eventId, error.message);
    return null;
  }
  const oid = ev?.organizer_id;
  return typeof oid === "string" && oid.length > 0 ? oid : null;
}

/** 会話作成 API 用: イベント実在と organizer_id を検証（RLS でユーザー側が空でも admin で再試行） */
export type EventRowForConversationResult =
  | { ok: true; id: string; organizerId: string }
  | {
      ok: false;
      reason: "event_not_found" | "organizer_id_missing" | "load_failed";
      loadError?: { message: string; code?: string; details?: string; hint?: string };
    };

export async function fetchEventRowForConversation(
  eventId: string,
  primary: SupabaseClient,
  fallback: SupabaseClient | null
): Promise<EventRowForConversationResult> {
  const run = (client: SupabaseClient) =>
    client.from("events").select("id, organizer_id").eq("id", eventId).maybeSingle();

  let { data, error } = await run(primary);

  if (!error && !data?.id && fallback) {
    const second = await run(fallback);
    data = second.data;
    error = second.error;
  }

  if (error) {
    return {
      ok: false,
      reason: "load_failed",
      loadError: {
        message: error.message,
        code: typeof error.code === "string" ? error.code : undefined,
        details: typeof error.details === "string" ? error.details : undefined,
        hint: typeof error.hint === "string" ? error.hint : undefined,
      },
    };
  }

  if (!data?.id) {
    return { ok: false, reason: "event_not_found" };
  }

  const oid = data.organizer_id;
  if (typeof oid !== "string" || oid.length === 0) {
    return { ok: false, reason: "organizer_id_missing" };
  }

  return { ok: true, id: data.id, organizerId: oid };
}

export async function getOrganizerProfileId(
  supabase: SupabaseClient,
  eventId: string
): Promise<string | null> {
  const organizerId = await getOrganizerIdByEventId(supabase, eventId);
  if (!organizerId) return null;
  const { data: org } = await supabase
    .from("organizers")
    .select("profile_id")
    .eq("id", organizerId)
    .single();
  return org?.profile_id ?? null;
}

/**
 * このイベントの主催者本人か（チャットなど、本人だけのもの用）。
 * TEAM のメンバーも含めるときは isTeamOrganizerOfEvent。
 */
export async function isOrganizerOfEvent(
  supabase: SupabaseClient,
  eventId: string,
  profileId: string
): Promise<boolean> {
  const { data: org } = await supabase
    .from("organizers")
    .select("id")
    .eq("profile_id", profileId)
    .single();
  if (!org) return false;
  const { data: ev } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .eq("organizer_id", org.id)
    .maybeSingle();
  return !!ev;
}

/** このイベントを、本人か TEAM のメンバー（minRole 以上）として扱えるか */
export async function isTeamOrganizerOfEvent(
  supabase: SupabaseClient,
  eventId: string,
  profileId: string,
  minRole: OrganizerRole = "editor"
): Promise<boolean> {
  const access = await getOrganizerAccess(supabase, profileId);
  if (!access || !roleAtLeast(access.role, minRole)) return false;
  const { data: ev } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .eq("organizer_id", access.organizerId)
    .maybeSingle();
  return !!ev;
}

export async function fetchEventById(
  supabase: SupabaseClient,
  id: string
): Promise<Event | null> {
  const { data, error } = await supabase
    .from("events")
    .select(
      `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .eq("id", id)
    .single();

  if (error || !data) return null;

  return mapJoinedEventRowToEvent(data as Record<string, unknown>);
}

/** 公開イベント1件取得（status=published のみ。公開詳細ページ用） */
export async function fetchPublishedEventById(
  supabase: SupabaseClient,
  id: string
): Promise<Event | null> {
  const { data, error } = await supabase
    .from("events")
    .select(
      `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .eq("id", id)
    .in("status", [...PUBLIC_EVENT_STATUSES])
    .single();

  if (error || !data) return null;

  const row = data as Record<string, unknown>;
  const org = row.organizers as {
    organization_name: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    profile: { display_name: string | null; email: string | null };
  } | null;
  const name =
    org?.organization_name ??
    org?.profile?.display_name ??
    org?.profile?.email ??
    "主催者";
  const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
  const event = dbEventToEvent(row as unknown as DbEvent, name, contact);

  // 公開詳細: サンプル/非公開イベントは 404 扱い
  if (!isPublicEventLike(event)) return null;

  return event;
}

export type EventWithOrganizerInfo = Event & {
  organizerId?: string | null;
  /** auth.users.id / profiles.id（主催者ユーザー。会話 API の検証用） */
  organizerProfileId?: string | null;
  organizerAvatarUrl?: string | null;
  organizerRegion?: string | null;
  organizerBio?: string | null;
};

/**
 * 公開ページ向け主催者情報。
 * `organizers` は RLS で本人/admin 以外読めないため、
 * 公開ビュー `organizer_public_profiles` から名前・アイコン・紹介を取る。
 */
async function enrichEventWithPublicOrganizerInfo(
  supabase: SupabaseClient,
  data: Record<string, unknown>
): Promise<EventWithOrganizerInfo | null> {
  const organizerId =
    typeof data.organizer_id === "string" && data.organizer_id.length > 0
      ? (data.organizer_id as string)
      : null;

  type PublicOrg = {
    organization_name: string | null;
    avatar_url: string | null;
    short_bio: string | null;
    bio: string | null;
    activity_area: string | null;
  };

  let publicOrg: PublicOrg | null = null;
  let organizerProfileId: string | null = null;
  let contact: string | undefined;

  if (organizerId) {
    const [{ data: pub }, { data: orgRow }] = await Promise.all([
      supabase
        .from("organizer_public_profiles")
        .select("organization_name, avatar_url, short_bio, bio, activity_area")
        .eq("organizer_id", organizerId)
        .maybeSingle(),
      // 本人/admin のみ成功。失敗しても公開表示には影響しない
      supabase
        .from("organizers")
        .select("profile_id, contact_email, contact_phone")
        .eq("id", organizerId)
        .maybeSingle(),
    ]);

    publicOrg = (pub as PublicOrg | null) ?? null;
    if (orgRow) {
      const pid = (orgRow as { profile_id?: string | null }).profile_id;
      organizerProfileId =
        typeof pid === "string" && pid.length > 0 ? pid : null;
      const phone = (orgRow as { contact_phone?: string | null }).contact_phone;
      const email = (orgRow as { contact_email?: string | null }).contact_email;
      contact = phone ?? email ?? undefined;
    }
  }

  const name = publicOrg?.organization_name?.trim() || "主催者";
  const event = dbEventToEvent(data as unknown as DbEvent, name, contact);

  return {
    ...event,
    organizerId,
    organizerProfileId,
    organizerAvatarUrl: publicOrg?.avatar_url ?? null,
    organizerRegion: publicOrg?.activity_area ?? null,
    organizerBio: publicOrg?.short_bio ?? publicOrg?.bio ?? null,
  };
}

/** 公開イベント1件 + 主催者情報（イベント詳細ページ用） */
export async function fetchPublishedEventWithOrganizerInfo(
  supabase: SupabaseClient,
  id: string
): Promise<EventWithOrganizerInfo | null> {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .in("status", [...PUBLIC_EVENT_STATUSES])
    .single();

  if (error || !data) return null;

  const eventWithOrg = await enrichEventWithPublicOrganizerInfo(
    supabase,
    data as Record<string, unknown>
  );
  if (!eventWithOrg || !isPublicEventLike(eventWithOrg)) return null;

  return eventWithOrg;
}

/** 主催者プレビュー用: 公開状態に関わらずイベント1件 + 主催者情報 */
export async function fetchEventWithOrganizerInfo(
  supabase: SupabaseClient,
  id: string
): Promise<EventWithOrganizerInfo | null> {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) return null;

  return enrichEventWithPublicOrganizerInfo(supabase, data as Record<string, unknown>);
}

/** 同じ主催者の他の公開イベント（指定件数・現在のイベント除外） */
export async function fetchOtherPublishedEventsByOrganizer(
  supabase: SupabaseClient,
  organizerId: string,
  excludeEventId: string,
  limit: number = 3
): Promise<Event[]> {
  const today = getJstTodayYmd();
  const { data, error } = await supabase
    .from("events")
    .select(
      `
      *,
      organizers!inner (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .eq("organizer_id", organizerId)
    .in("status", [...PUBLIC_EVENT_STATUSES])
    .neq("id", excludeEventId)
    .or(upcomingEventsOrFilter(today))
    .order("date", { ascending: true })
    .limit(limit);

  if (error) return [];

  const events = (data ?? []).map((r: Record<string, unknown>) => {
    const org = r.organizers as {
      organization_name: string | null;
      contact_email: string | null;
      contact_phone: string | null;
      profile: { display_name: string | null; email: string | null };
    };
    const name =
      org?.organization_name ??
      org?.profile?.display_name ??
      org?.profile?.email ??
      "主催者";
    const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
    return dbEventToEvent(r as unknown as DbEvent, name, contact);
  });

  // 関連イベントもサンプル/非公開は除外
  return filterOutSampleEvents(events).filter((e) => isPublicEventLike(e));
}

/** 関連する公開イベント（同タグ優先→同都道府県フォールバック） */
export async function fetchRelatedPublishedEvents(
  supabase: SupabaseClient,
  base: Pick<Event, "id" | "tags" | "prefecture">,
  limit: number = 4
): Promise<Event[]> {
  const today = getJstTodayYmd();
  const seen = new Set<string>([base.id]);
  const result: Event[] = [];

  const pushUnique = (events: Event[]) => {
    for (const e of events) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      result.push(e);
      if (result.length >= limit) break;
    }
  };

  const selectJoin = `
      *,
      organizers!inner (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `;

  // 1) タグ一致（先頭タグで軽く関連付け）
  const firstTag = base.tags?.[0];
  if (firstTag) {
    const { data, error } = await supabase
      .from("events")
      .select(selectJoin)
      .in("status", [...PUBLIC_EVENT_STATUSES])
      .neq("id", base.id)
      .or(upcomingEventsOrFilter(today))
      .contains("tags", [firstTag])
      .order("date", { ascending: true })
      .limit(limit);
    if (!error && data) {
      const byTag = (data ?? []).map((r: Record<string, unknown>) => {
        const org = r.organizers as {
          organization_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          profile: { display_name: string | null; email: string | null };
        };
        const name =
          org?.organization_name ??
          org?.profile?.display_name ??
          org?.profile?.email ??
          "主催者";
        const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
        return dbEventToEvent(r as unknown as DbEvent, name, contact);
      });
      pushUnique(filterOutSampleEvents(byTag).filter((e) => isPublicEventLike(e)));
    }
  }

  // 2) 都道府県一致（足りない場合のフォールバック）
  if (result.length < limit && base.prefecture) {
    const { data, error } = await supabase
      .from("events")
      .select(selectJoin)
      .in("status", [...PUBLIC_EVENT_STATUSES])
      .neq("id", base.id)
      .or(upcomingEventsOrFilter(today))
      .eq("prefecture", base.prefecture)
      .order("date", { ascending: true })
      .limit(limit);
    if (!error && data) {
      const byPref = (data ?? []).map((r: Record<string, unknown>) => {
        const org = r.organizers as {
          organization_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          profile: { display_name: string | null; email: string | null };
        };
        const name =
          org?.organization_name ??
          org?.profile?.display_name ??
          org?.profile?.email ??
          "主催者";
        const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
        return dbEventToEvent(r as unknown as DbEvent, name, contact);
      });
      pushUnique(filterOutSampleEvents(byPref).filter((e) => isPublicEventLike(e)));
    }
  }

  return result.slice(0, limit);
}

/** 公開イベントをIDリストで取得（マイページの参加予定・気になる一覧用） */
export async function fetchPublishedEventsByIds(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Event[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("events")
    .select(
      `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .in("id", ids)
    .in("status", [...PUBLIC_EVENT_STATUSES]);

  if (error) return [];
  const today = getJstTodayYmd();
  const events = (data ?? [])
    .map((row: Record<string, unknown>) => {
      const org = row.organizers as {
        organization_name: string | null;
        contact_email: string | null;
        contact_phone: string | null;
        profile: { display_name: string | null; email: string | null };
      } | null;
      const name =
        org?.organization_name ??
        org?.profile?.display_name ??
        org?.profile?.email ??
        "主催者";
      const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
      return dbEventToEvent(row as unknown as DbEvent, name, contact);
    });

  const publicEvents = filterOutSampleEvents(events).filter((e) => isPublicEventLike(e));

  return publicEvents
    .filter((e) => !isEventEndedBy(e, today))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.startTime || "").localeCompare(b.startTime || "")
    );
}

/** 主催者の公開イベント一覧（公開プロフィールページ用・開催予定＋過去をそれぞれ取得） */
export async function fetchPublishedEventsByOrganizer(
  supabase: SupabaseClient,
  organizerId: string,
  limit: number = 20
): Promise<Event[]> {
  const today = getJstTodayYmd();
  const perSide = Math.max(5, Math.ceil(limit / 2));
  // organizers 表は主催者本人しか読めない（RLS）。!inner でつなぐと、ほかの人が見たときに全部の行が消えていた。
  // 名前は公開用の organizer_public_profiles から1回だけ読む。
  const select = "*";
  const { data: pub } = await supabase
    .from("organizer_public_profiles")
    .select("organization_name, public_email, public_phone")
    .eq("organizer_id", organizerId)
    .maybeSingle();
  const pubRow = pub as { organization_name: string | null; public_email: string | null; public_phone: string | null } | null;

  const mapRows = (rows: Record<string, unknown>[] | null | undefined): Event[] =>
    (rows ?? []).map((row) => {
      const name = pubRow?.organization_name?.trim() || "主催者";
      const contact = pubRow?.public_phone ?? pubRow?.public_email ?? undefined;
      return dbEventToEvent(row as unknown as DbEvent, name, contact);
    });

  const filterForProfile = (events: Event[]): Event[] =>
    filterOutSampleEvents(events).filter((event) => isPublicEventLike(event));

  const [upcomingRes, pastRes] = await Promise.all([
    supabase
      .from("events")
      .select(select)
      .eq("organizer_id", organizerId)
      .in("status", [...PUBLIC_EVENT_STATUSES])
      .or(upcomingEventsOrFilter(today))
      .order("date", { ascending: true })
      .limit(perSide),
    supabase
      .from("events")
      .select(select)
      .eq("organizer_id", organizerId)
      .in("status", [...PUBLIC_EVENT_STATUSES])
      .or(endedEventsOrFilter(today))
      .order("date", { ascending: false })
      .limit(perSide),
  ]);

  if (upcomingRes.error && pastRes.error) return [];

  const upcoming = filterForProfile(mapRows(upcomingRes.data as Record<string, unknown>[]));
  const past = filterForProfile(mapRows(pastRes.data as Record<string, unknown>[]));

  return [...upcoming, ...past];
}

export async function fetchEventsByOrganizer(
  supabase: SupabaseClient,
  organizerId: string
): Promise<Event[]> {
  const { data, error } = await supabase
    .from("events")
    .select(
      `
      *,
      organizers!inner (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .eq("organizer_id", organizerId)
    .order("date", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row: Record<string, unknown>) => {
    const org = row.organizers as {
      organization_name: string | null;
      contact_email: string | null;
      contact_phone: string | null;
      profile: { display_name: string | null; email: string | null };
    };
    const name =
      org?.organization_name ??
      org?.profile?.display_name ??
      org?.profile?.email ??
      "主催者";
    const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
    return dbEventToEvent(row as unknown as DbEvent, name, contact);
  });
}

/** 店舗に紐づくイベント一覧（主催管理・公開ページ共用） */
export async function fetchEventsByStoreId(
  supabase: SupabaseClient,
  storeId: string,
  options?: { publishedOnly?: boolean }
): Promise<Event[]> {
  let query = supabase
    .from("events")
    .select(
      `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `
    )
    .eq("store_id", storeId)
    .order("date", { ascending: true });

  if (options?.publishedOnly) {
    query = query.in("status", [...PUBLIC_EVENT_STATUSES]);
  }

  const { data, error } = await query;
  if (error) throw error;

  const events = (data ?? []).map((row: Record<string, unknown>) => {
    const org = row.organizers as {
      organization_name: string | null;
      contact_email: string | null;
      contact_phone: string | null;
      profile: { display_name: string | null; email: string | null };
    } | null;
    const name =
      org?.organization_name ??
      org?.profile?.display_name ??
      org?.profile?.email ??
      "主催者";
    const contact = org?.contact_phone ?? org?.contact_email ?? undefined;
    return dbEventToEvent(row as unknown as DbEvent, name, contact);
  });

  if (options?.publishedOnly) {
    return filterOutSampleEvents(events).filter((e) => isPublicEventLike(e));
  }
  return events;
}

function isMissingEventsColumnError(err: unknown): boolean {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : String(err);
  return (
    m.includes("schema cache") ||
    (m.includes("Could not find") && m.includes("column") && m.includes("events"))
  );
}

export async function createEvent(
  supabase: SupabaseClient,
  organizerId: string,
  form: EventFormData
): Promise<Event> {
  const selectJoin = `
      *,
      organizers (
        organization_name,
        contact_email,
        contact_phone,
        profile:profile_id (
          display_name,
          email
        )
      )
    `;

  const onlinePayload = buildOnlineDbPayload(form);
  const fullPayload = {
    organizer_id: organizerId,
    status: "draft" as const,
    title: form.title,
    description: form.description,
    date: form.date,
    end_date: endDateForDb(form),
    application_questions: questionsForDb(form),
    start_time: form.startTime,
    end_time: form.endTime || null,
    location: onlinePayload.location,
    address: onlinePayload.address,
    store_id: normalizeStoreIdForDb(form.storeId),
    price: form.price,
    price_note: form.priceNote || null,
    rain_policy: onlinePayload.rain_policy,
    items_to_bring: form.itemsToBring?.length ? form.itemsToBring : null,
    access: onlinePayload.access,
    child_friendly: form.childFriendly ?? false,
    // 種類は選んだときだけ書く（00166 を当てる前のデータベースでも作れるように）
    ...(form.kind !== undefined ? { kind: isEventKindKey(form.kind) ? form.kind : null } : {}),
    latitude: form.latitude ?? null,
    longitude: form.longitude ?? null,
    prefecture: onlinePayload.prefecture,
    city: form.city || null,
    area: form.area || null,
    tags: form.tags?.length ? form.tags : null,
    sponsor_ticket_prices: form.sponsorTicketPrices?.length ? form.sponsorTicketPrices : null,
    sponsor_perks: form.sponsorPerks && Object.keys(form.sponsorPerks).length ? form.sponsorPerks : null,
    priority_slots: form.prioritySlots ?? null,
    english_guide_available: form.englishGuideAvailable ?? false,
    capacity: form.capacity ?? null,
    requires_registration:
      (form.participationMode ?? (form.requiresRegistration ? "required" : "none")) === "required",
    participation_mode: form.participationMode ?? (form.requiresRegistration ? "required" : "none"),
    payment_method: form.paymentMethod ?? null,
    check_in_method: form.checkInMethod ?? null,
    pass_configured: form.passConfigured ?? false,
    registration_deadline: form.registrationDeadline || null,
    registration_note: form.registrationNote?.trim() || null,
    image_url: form.imageUrl?.trim() || null,
    gallery_images: normalizeGalleryImages(form.galleryImages),
    organizer_display_name: form.organizerName?.trim() || null,
    organizer_contact: form.organizerContact?.trim() || null,
    ...onlinePayload.onlineColumns,
  };

  let { data, error } = await supabase.from("events").insert(fullPayload).select(selectJoin).single();

  if (error && isMissingEventsColumnError(error)) {
    const rest = { ...fullPayload } as Record<string, unknown>;
    delete rest.requires_registration;
    delete rest.participation_mode;
    delete rest.payment_method;
    delete rest.check_in_method;
    delete rest.pass_configured;
    delete rest.registration_deadline;
    delete rest.registration_note;
    delete rest.event_format;
    delete rest.online_service;
    delete rest.online_join_url;
    delete rest.online_meeting_id;
    delete rest.online_passcode;
    delete rest.online_guide_message;
    delete rest.online_link_visibility;
    delete rest.online_link_display_timing;
    delete rest.public_page_link_visible;
    delete rest.organizer_display_name;
    delete rest.organizer_contact;
    delete rest.gallery_images;
    delete rest.store_id;
    console.warn(
      "[createEvent] Retrying without registration/participation/online columns (DB migration may be pending)"
    );
    ({ data, error } = await supabase.from("events").insert(rest).select(selectJoin).single());
  }

  if (error) throw error;
  if (!data) throw new Error("イベントの保存結果を取得できませんでした");

  const row = data as Record<string, unknown>;
  const event = mapJoinedEventRowToEvent(row);

  try {
    const { createSponsorTiersForEvent } = await import("./sponsors");
    await createSponsorTiersForEvent(supabase, event.id);
  } catch (tierErr) {
    console.error("createSponsorTiersForEvent failed (event was saved):", tierErr);
  }

  return event;
}

function buildOnlineDbPayload(form: EventFormData): {
  location: string;
  address: string;
  rain_policy: string | null;
  access: string | null;
  prefecture: string | null;
  onlineColumns: Record<string, unknown>;
} {
  const eventFormat = normalizeEventFormat(form.eventFormat);
  const onlineCapable = isOnlineCapableFormat(eventFormat);

  let location = form.location?.trim() || "";
  let address = form.address?.trim() || "";
  let rain_policy = form.rainPolicy || null;
  let access = form.access || null;
  let prefecture = form.prefecture || null;

  if (eventFormat === "online") {
    location = location || ONLINE_LOCATION_PLACEHOLDER;
    address = address || "";
    rain_policy = null;
    access = null;
    if (!prefecture) prefecture = null;
  }

  return {
    location,
    address,
    rain_policy,
    access,
    prefecture,
    onlineColumns: {
      event_format: eventFormat,
      online_service: onlineCapable
        ? normalizeOnlineService(form.onlineService)
        : null,
      online_join_url: onlineCapable
        ? form.onlineJoinUrl?.trim() || null
        : null,
      online_meeting_id: onlineCapable
        ? form.onlineMeetingId?.trim() || null
        : null,
      online_passcode: onlineCapable
        ? form.onlinePasscode?.trim() || null
        : null,
      online_guide_message: onlineCapable
        ? form.onlineGuideMessage?.trim() || null
        : null,
      online_link_visibility: DEFAULT_ONLINE_LINK_VISIBILITY,
      online_link_display_timing: onlineCapable
        ? normalizeOnlineLinkDisplayTiming(form.onlineLinkDisplayTiming)
        : DEFAULT_ONLINE_LINK_DISPLAY_TIMING,
      public_page_link_visible: false,
    },
  };
}

/** stores.id は UUID。メモリデモ ID は DB に書かない */
function normalizeStoreIdForDb(storeId: string | null | undefined): string | null {
  const id = typeof storeId === "string" ? storeId.trim() : "";
  if (!id) return null;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  ) {
    return null;
  }
  return id;
}

/** 申し込みの質問。参加方法はあとから参加パスの設定で決めるので、申込必須でなくても残しておく（聞くのは申込必須のときだけ） */
function questionsForDb(form: Pick<EventFormData, "applicationQuestions">): EventQuestion[] | null {
  const questions = sanitizeEventQuestions(form.applicationQuestions);
  return questions.length > 0 ? questions : null;
}

/** 期間イベントの終了日。くり返しと一緒には使わず、開始日以前なら1日だけにする */
function endDateForDb(form: Pick<EventFormData, "date" | "endDate" | "recurrence">): string | null {
  if (normalizeEventRecurrence(form.recurrence) !== "none") return null;
  const end = form.endDate?.trim();
  if (!end || !form.date || end <= form.date) return null;
  return end;
}

function formToDb(form: EventFormData): Record<string, unknown> {
  const recurrence = normalizeEventRecurrence(form.recurrence);
  const onlinePayload = buildOnlineDbPayload(form);
  return {
    title: form.title,
    description: form.description,
    image_url: form.imageUrl?.trim() || null,
    gallery_images: normalizeGalleryImages(form.galleryImages),
    date: form.date,
    end_date: endDateForDb(form),
    application_questions: questionsForDb(form),
    start_time: form.startTime,
    end_time: form.endTime || null,
    location: onlinePayload.location,
    address: onlinePayload.address,
    store_id: normalizeStoreIdForDb(form.storeId),
    price: form.price,
    price_note: form.priceNote || null,
    rain_policy: onlinePayload.rain_policy,
    items_to_bring: form.itemsToBring?.length ? form.itemsToBring : null,
    access: onlinePayload.access,
    child_friendly: form.childFriendly ?? false,
    // 種類は選んだときだけ書く（00166 を当てる前のデータベースでも作れるように）
    ...(form.kind !== undefined ? { kind: isEventKindKey(form.kind) ? form.kind : null } : {}),
    latitude: form.latitude ?? null,
    longitude: form.longitude ?? null,
    prefecture: onlinePayload.prefecture,
    city: form.city || null,
    area: form.area || null,
    tags: form.tags?.length ? form.tags : null,
    sponsor_ticket_prices: form.sponsorTicketPrices?.length ? form.sponsorTicketPrices : null,
    sponsor_perks: form.sponsorPerks && Object.keys(form.sponsorPerks).length ? form.sponsorPerks : null,
    priority_slots: form.prioritySlots ?? null,
    english_guide_available: form.englishGuideAvailable ?? false,
    capacity: form.capacity ?? null,
    requires_registration: (form.participationMode ?? (form.requiresRegistration ? "required" : "none")) === "required",
    participation_mode: form.participationMode ?? (form.requiresRegistration ? "required" : "none"),
    payment_method: form.paymentMethod ?? null,
    check_in_method: form.checkInMethod ?? null,
    pass_configured: form.passConfigured ?? false,
    registration_deadline: form.registrationDeadline || null,
    registration_note: form.registrationNote?.trim() || null,
    organizer_display_name: form.organizerName?.trim() || null,
    organizer_contact: form.organizerContact?.trim() || null,
    recurrence,
    recurrence_count:
      recurrence === "none" ? null : normalizeRecurrenceCount(form.recurrenceCount, recurrence),
    ...onlinePayload.onlineColumns,
  };
}

export async function updateEvent(
  supabase: SupabaseClient,
  id: string,
  form: EventFormData
): Promise<void> {
  const payload = { ...formToDb(form), updated_at: new Date().toISOString() };
  let { error } = await supabase.from("events").update(payload).eq("id", id);

  if (error && isMissingEventsColumnError(error)) {
    const wantsPassColumns =
      Boolean(form.passConfigured) ||
      form.paymentMethod != null ||
      form.checkInMethod != null;
    if (wantsPassColumns) {
      throw new Error(
        "参加パス設定を保存できません。DBマイグレーション（00054_events_pass_settings）の適用が必要です"
      );
    }
    const rest = { ...payload };
    delete (rest as { requires_registration?: unknown }).requires_registration;
    delete (rest as { participation_mode?: unknown }).participation_mode;
    delete (rest as { payment_method?: unknown }).payment_method;
    delete (rest as { check_in_method?: unknown }).check_in_method;
    delete (rest as { pass_configured?: unknown }).pass_configured;
    delete (rest as { registration_deadline?: unknown }).registration_deadline;
    delete (rest as { registration_note?: unknown }).registration_note;
    delete (rest as { event_format?: unknown }).event_format;
    delete (rest as { online_service?: unknown }).online_service;
    delete (rest as { online_join_url?: unknown }).online_join_url;
    delete (rest as { online_meeting_id?: unknown }).online_meeting_id;
    delete (rest as { online_passcode?: unknown }).online_passcode;
    delete (rest as { online_guide_message?: unknown }).online_guide_message;
    delete (rest as { online_link_visibility?: unknown }).online_link_visibility;
    delete (rest as { online_link_display_timing?: unknown }).online_link_display_timing;
    delete (rest as { public_page_link_visible?: unknown }).public_page_link_visible;
    delete (rest as { organizer_display_name?: unknown }).organizer_display_name;
    delete (rest as { organizer_contact?: unknown }).organizer_contact;
    delete (rest as { gallery_images?: unknown }).gallery_images;
    delete (rest as { store_id?: unknown }).store_id;
    console.warn(
      "[updateEvent] Retrying without registration/participation/online columns (DB migration may be pending)"
    );
    ({ error } = await supabase.from("events").update(rest).eq("id", id));
  }

  if (error) throw error;
}

/** イベントを公開（status=published, published_at=now） */
export async function publishEvent(
  supabase: SupabaseClient,
  eventId: string
): Promise<void> {
  const now = new Date().toISOString();
  const { data: existing, error: existingError } = await supabase
    .from("events")
    .select("published_at")
    .eq("id", eventId)
    .single();
  if (existingError) throw existingError;

  const publishedAt =
    existing?.published_at && typeof existing.published_at === "string"
      ? existing.published_at
      : now;

  const { error } = await supabase
    .from("events")
    .update({ status: "published", published_at: publishedAt, updated_at: now })
    .eq("id", eventId);

  if (error) throw error;
}

/** イベント公開状態を更新（draft / published / archived） */
export async function updateEventStatus(
  supabase: SupabaseClient,
  eventId: string,
  status: "draft" | "published" | "archived"
): Promise<void> {
  const now = new Date().toISOString();
  const payload: Record<string, string | null> = {
    status,
    updated_at: now,
  };
  // published_at は「初回公開日時」として保持する（非公開化で消さない）
  if (status === "published") {
    const { data: existing, error: existingError } = await supabase
      .from("events")
      .select("published_at")
      .eq("id", eventId)
      .single();
    if (existingError) throw existingError;
    payload.published_at =
      existing?.published_at && typeof existing.published_at === "string"
        ? existing.published_at
        : now;
  }

  const { error } = await supabase.from("events").update(payload).eq("id", eventId);
  if (error) throw error;
}

export async function deleteEvent(
  supabase: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw error;
}

// 参加申込
export async function joinEvent(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
  /** 申し込みの質問への答え */
  answers: EventAnswers | null = null
): Promise<void> {
  const { error } = await supabase.from("event_participants").insert({
    event_id: eventId,
    user_id: userId,
    status: "applied",
    ...(answers ? { answers } : {}),
  });
  if (error) throw error;
}

export async function leaveEvent(
  supabase: SupabaseClient,
  eventId: string,
  userId: string
): Promise<void> {
  const { error } = await supabase
    .from("event_participants")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function fetchEventParticipants(
  supabase: SupabaseClient,
  eventId: string
): Promise<{ user_id: string; display_name: string | null; email: string | null }[]> {
  const { data, error } = await supabase
    .from("event_participants")
    .select("user_id, profiles(display_name, email)")
    .eq("event_id", eventId);

  if (error) return [];
  return (data ?? []).map((row: Record<string, unknown>) => {
    const p = row.profiles as { display_name: string | null; email: string | null } | null;
    return {
      user_id: row.user_id as string,
      display_name: p?.display_name ?? null,
      email: p?.email ?? null,
    };
  });
}

export type ParticipantStatus = "applied" | "confirmed" | "declined" | "change_requested" | "checked_in" | "completed";

export async function getParticipantStatus(
  supabase: SupabaseClient,
  eventId: string,
  userId: string
): Promise<ParticipantStatus | null> {
  const { data } = await supabase
    .from("event_participants")
    .select("status")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .single();
  return data?.status ?? null;
}

/** 参加者ステータスを更新（upsert: 存在しなければ作成） */
export async function updateParticipantStatus(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
  status: ParticipantStatus
): Promise<boolean> {
  const { data: existing } = await supabase
    .from("event_participants")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("event_participants")
      .update({ status })
      .eq("event_id", eventId)
      .eq("user_id", userId);
    return !error;
  }
  const { error } = await supabase.from("event_participants").insert({
    event_id: eventId,
    user_id: userId,
    status,
  });
  return !error;
}
