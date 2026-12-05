import type { Benefit } from "./volunteer-roles-mock";
import {
  BENEFIT_LABELS,
  BENEFIT_ORDER,
  VOLUNTEER_ROLE_LABELS,
} from "./volunteer-roles-mock";

export type VolunteerRoleWithEvent = {
  id: string;
  eventId: string;
  roleType: string;
  title: string;
  description: string;
  dateTime: string;
  location: string;
  capacity: number;
  perksText?: string;
  hasTransportSupport?: boolean;
  hasHonorarium?: boolean;
  /** 初心者でも参加しやすいか（一覧UI用） */
  beginnerFriendly?: boolean;
  /** 1日完結で参加できるか（一覧UI用） */
  oneDayOk?: boolean;
  /** 主催者確認が取れているか（一覧UI用） */
  organizerVerified?: boolean;
  /** 問い合わせが可能か（一覧UI用） */
  contactAvailable?: boolean;
  benefits?: Benefit[];
  thumbnailUrl?: string;
  /** 詳細ギャラリー用の追加画像（代表 thumbnailUrl とは別） */
  galleryImages?: string[];
  emergency?: { isEmergency?: boolean; urgencyLevel?: number; activeTo?: string };
  event?: { id: string; title: string; date: string; prefecture?: string } | null;
  recruitmentId?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  organizerAvatarUrl?: string | null;
  organizerBio?: string | null;
  organizerRegion?: string | null;
  meetingLat?: number | null;
  meetingLng?: number | null;
  /** 募集を作った日（ホームの「新着の掲載」の並びに使う） */
  createdAt?: string;
  /** 公開前の募集を主催者本人が見ているとき（"draft" | "closed"） */
  ownerPreview?: string;
  /** 出店者募集のときだけ入る */
  vendor?: {
    /** 募集する出店の種類と区画数 */
    slots: { name: string; count: number }[];
    /** 出店料の表示（例：3,000円（1区画あたり・当日現金払い））。書いていなければ null */
    feeText: string | null;
    /** 出店料をアプリ（カード）で払えるとき：出店が決まってから払う */
    feeOnline?: boolean;
    /** 中止のときの返金の決まり（アプリで払うとき） */
    refundText?: string | null;
    /** しめきりの表示（例：12/20(土) 23:59 まで） */
    deadlineText: string | null;
    deadlinePassed: boolean;
    /** 出店者が用意するもの */
    bring: string | null;
    /** 会場で用意するもの */
    provided: string | null;
    notes: string | null;
  };
};

/** 既存データから benefits を解決（後方互換） */
export function resolveBenefits(r: VolunteerRoleWithEvent): Benefit[] {
  const fromBenefits = r.benefits ?? [];
  const fromLegacy: Benefit[] = [];
  if (r.hasTransportSupport) fromLegacy.push("TRANSPORT");
  if (r.hasHonorarium) fromLegacy.push("REWARD");
  const merged = [...new Set([...fromLegacy, ...fromBenefits])];
  return BENEFIT_ORDER.filter((b) => merged.includes(b));
}

/** 表示用 benefits（最大4つ、超過分は +n） */
export function getDisplayBenefits(r: VolunteerRoleWithEvent): {
  chips: { benefit: Benefit; label: string }[];
  overflowCount: number;
} {
  const all = resolveBenefits(r);
  const chips = all.slice(0, 4).map((b) => ({
    benefit: b,
    label: BENEFIT_LABELS[b],
  }));
  const overflowCount = Math.max(0, all.length - 4);
  return { chips, overflowCount };
}

export function getCategoryLabel(roleType: string): string {
  return VOLUNTEER_ROLE_LABELS[roleType as keyof typeof VOLUNTEER_ROLE_LABELS] ?? roleType;
}

export type BenefitFilter = Benefit | "EMERGENCY";

/** 緊急募集のソート（urgencyLevel降順 → activeTo近い → 新着） */
export function sortEmergencyRoles(
  roles: VolunteerRoleWithEvent[]
): VolunteerRoleWithEvent[] {
  return [...roles].sort((a, b) => {
    const uA = a.emergency?.urgencyLevel ?? 0;
    const uB = b.emergency?.urgencyLevel ?? 0;
    if (uB !== uA) return uB - uA;

    const activeA = a.emergency?.activeTo ?? "9999-12-31";
    const activeB = b.emergency?.activeTo ?? "9999-12-31";
    if (activeA !== activeB) return activeA.localeCompare(activeB);

    const createdA = "createdAt" in a ? String((a as { createdAt?: string }).createdAt) : "";
    const createdB = "createdAt" in b ? String((b as { createdAt?: string }).createdAt) : "";
    return createdB.localeCompare(createdA);
  });
}

export type VolunteerSort = "recommended" | "newest" | "soonest";

/** 通常募集のソート */
export function sortVolunteerRoles(
  roles: VolunteerRoleWithEvent[],
  sort: VolunteerSort
): VolunteerRoleWithEvent[] {
  return [...roles].sort((a, b) => {
    if (sort === "newest") {
      const createdA = (a as { createdAt?: string }).createdAt ?? "";
      const createdB = (b as { createdAt?: string }).createdAt ?? "";
      return createdB.localeCompare(createdA);
    }
    if (sort === "soonest") {
      const dateA = a.dateTime?.replace(/\D/g, "").slice(0, 8) ?? "99991231";
      const dateB = b.dateTime?.replace(/\D/g, "").slice(0, 8) ?? "99991231";
      return dateA.localeCompare(dateB);
    }
    return 0;
  });
}

/** クイックフィルター（待遇・緊急）で絞り込み */
export function filterByBenefit(
  roles: VolunteerRoleWithEvent[],
  benefit: BenefitFilter
): VolunteerRoleWithEvent[] {
  if (benefit === "EMERGENCY") {
    return roles.filter((r) => r.emergency?.isEmergency === true);
  }
  return roles.filter((r) => resolveBenefits(r).includes(benefit));
}
