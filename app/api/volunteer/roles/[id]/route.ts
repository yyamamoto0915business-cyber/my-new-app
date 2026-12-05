import { NextResponse } from "next/server";
import { getVolunteerRoleById } from "@/lib/volunteer-roles-mock";
import { getCreatedVolunteerRoleById } from "@/lib/created-volunteer-roles-store";
import { getEventById } from "@/lib/events";
import { getOrganizerIdByEventId } from "@/lib/event-organizers";
import { createClient } from "@/lib/supabase/server";
import {
  fetchPublicVolunteerRecruitmentById,
  fetchRecruitmentById,
  getOrganizerIdByProfileId,
} from "@/lib/db/recruitments-mvp";
import { getApiUser } from "@/lib/api-auth";
import {
  isRecruitmentRowId,
  isVolunteerDiscoveryType,
  recruitmentRowToVolunteerRole,
  type VolunteerRoleFromRecruitment,
} from "@/lib/map-recruitment-to-volunteer-role";
import {
  findRecruitmentIdForVolunteerRole,
  findRecruitmentIdForVolunteerRoleAsync,
} from "@/lib/volunteer-role-recruitment-bridge";
import type { VolunteerRole } from "@/lib/volunteer-roles-mock";
import type { CreatedVolunteerRole } from "@/lib/created-volunteer-roles-store";
import { isOrganizerFeeReady } from "@/lib/recruitment-fee-server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "ID required" }, { status: 400 });
  }

  const isProduction = process.env.NODE_ENV === "production";
  const mockRole = isProduction ? null : getVolunteerRoleById(id);
  const createdRole = getCreatedVolunteerRoleById(id);
  let role: VolunteerRole | CreatedVolunteerRole | VolunteerRoleFromRecruitment | null =
    mockRole ?? createdRole;

  const supabase = await createClient();

  if (!role && isRecruitmentRowId(id) && supabase) {
    try {
      const row = await fetchPublicVolunteerRecruitmentById(supabase, id);
      if (row && isVolunteerDiscoveryType(row.type)) {
        role = recruitmentRowToVolunteerRole(row);
      }
    } catch (e) {
      console.error("volunteer/roles/[id]: fetchPublicVolunteerRecruitmentById", e);
    }
  }

  // 公開前（下書き・終了）の募集は、その募集の主催者だけが見られる（公開前に見た目を確かめる）
  let previewStatus: string | null = null;
  if (!role && isRecruitmentRowId(id) && supabase) {
    try {
      const user = await getApiUser();
      if (user) {
        const [row, myOrganizerId] = await Promise.all([
          fetchRecruitmentById(supabase, id),
          getOrganizerIdByProfileId(supabase, user.id),
        ]);
        if (row && myOrganizerId && row.organizer_id === myOrganizerId && isVolunteerDiscoveryType(row.type)) {
          role = recruitmentRowToVolunteerRole(row);
          previewStatus = row.status;
        }
      }
    } catch (e) {
      console.error("volunteer/roles/[id]: owner preview", e);
    }
  }

  if (!role) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let recruitmentId: string | null = isRecruitmentRowId(id)
    ? id
    : findRecruitmentIdForVolunteerRole(id);
  if (!recruitmentId && !isRecruitmentRowId(id) && supabase) {
    const oid = getOrganizerIdByEventId(role.eventId);
    if (oid) {
      recruitmentId = await findRecruitmentIdForVolunteerRoleAsync(
        supabase,
        id,
        oid
      );
    }
  }

  const roleOrganizerId = (role as { organizerId?: string | null }).organizerId;
  const organizerId =
    (typeof roleOrganizerId === "string" && roleOrganizerId.length > 0
      ? roleOrganizerId
      : null) ?? getOrganizerIdByEventId(role.eventId);

  const existingEvent = (role as { event?: unknown }).event;
  const event =
    existingEvent !== undefined
      ? existingEvent
      : (() => {
          const e = getEventById(role.eventId);
          return e
            ? {
                id: e.id,
                title: e.title,
                date: e.date,
                prefecture: e.prefecture,
              }
            : null;
        })();

  // 出店料のカード払いは、主催者の受取設定ができているときだけ案内する
  const vendorInfo = (role as { vendor?: { feeOnline?: boolean } }).vendor;
  const vendorFixed =
    vendorInfo?.feeOnline && !(await isOrganizerFeeReady(createAdminClient(), organizerId))
      ? { vendor: { ...vendorInfo, feeOnline: false, refundText: null } }
      : {};

  // 主催者プロフィールはクライアント側で追加取得（ここだとタイムアウトしやすい）
  return NextResponse.json({
    ...role,
    ...vendorFixed,
    event,
    recruitmentId,
    organizerId: organizerId ?? null,
    organizerName: null,
    organizerAvatarUrl: null,
    organizerBio: null,
    organizerRegion: null,
    ...(previewStatus ? { ownerPreview: previewStatus } : {}),
  });
}
