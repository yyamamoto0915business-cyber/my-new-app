import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import {
  formatApplyDeadline,
  formatVendorFee,
  isApplyDeadlinePassed,
  type RecruitmentKind,
} from "@/lib/recruitment-kind";

/** 作成画面 → 見た目の枠（/listing-preview/recruitment）へ送る postMessage の種類 */
export const RECRUITMENT_PREVIEW_MESSAGE = "mg-recruitment-preview";

/** "2026-12-20T10:00"（datetime-local）を、公開ページと同じ「2026/12/20(日) 10:00〜16:00」に */
function formatLocalRange(start: string, end: string): string {
  const m = start.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return "日にち未定";
  const [, y, mo, d, h, mi] = m;
  const wd = ["日", "月", "火", "水", "木", "金", "土"][new Date(Number(y), Number(mo) - 1, Number(d)).getDay()];
  const e = end.match(/T(\d{2}):(\d{2})/);
  return `${y}/${Number(mo)}/${Number(d)}(${wd}) ${Number(h)}:${mi}〜${e ? `${Number(e[1])}:${e[2]}` : ""}`;
}

export type RecruitmentPreviewInput = {
  kind: RecruitmentKind;
  title: string;
  description: string;
  imageUrl: string;
  galleryImages: string[];
  roles: { name: string; count: number }[];
  start_at: string;
  end_at: string;
  meeting_place: string;
  capacity: number | null;
  items_to_bring: string;
  provisions: string;
  notes: string;
  feeAmount: number | null;
  feeNote: string | null;
  applyDeadline: string;
  organizerName?: string | null;
};

/** 作成画面の入力から、公開ページの部品に渡す形を作る（保存はしない） */
export function buildRecruitmentPreviewRole(f: RecruitmentPreviewInput): VolunteerRoleWithEvent {
  const slots = f.roles.filter((r) => r.name.trim());
  const sum = slots.reduce((a, r) => a + (Number(r.count) || 0), 0);
  const deadlineIso = f.applyDeadline ? new Date(f.applyDeadline).toISOString() : null;
  return {
    id: "preview",
    eventId: "",
    roleType: f.kind === "vendor" ? "vendor" : "operation",
    title: f.title.trim() || (f.kind === "vendor" ? "（タイトル）出店者募集" : "（タイトル）スタッフ募集"),
    description: f.description.trim() || "ここに説明が入ります。",
    dateTime: f.start_at ? formatLocalRange(f.start_at, f.end_at) : "日にち未定",
    location: f.meeting_place.trim() || "場所未定",
    capacity: f.capacity ?? (sum > 0 ? sum : 1),
    perksText: f.provisions.trim() || undefined,
    thumbnailUrl: f.imageUrl.trim() || undefined,
    galleryImages: f.galleryImages,
    organizerName: f.organizerName ?? null,
    oneDayOk: f.kind !== "vendor",
    ...(f.kind === "vendor"
      ? {
          vendor: {
            slots,
            feeText: formatVendorFee(f.feeAmount, f.feeNote),
            deadlineText: formatApplyDeadline(deadlineIso),
            deadlinePassed: isApplyDeadlinePassed(deadlineIso),
            bring: f.items_to_bring.trim() || null,
            provided: f.provisions.trim() || null,
            notes: f.notes.trim() || null,
          },
        }
      : {}),
  };
}
