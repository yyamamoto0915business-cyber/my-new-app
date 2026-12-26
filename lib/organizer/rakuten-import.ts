import type { SupabaseClient } from "@supabase/supabase-js";
import { createProxyOrganizer } from "@/lib/organizer/proxy-claims";
import { isAffiliateUrl } from "@/lib/stores/editorial-pr";
import type { RakutenHotel } from "@/lib/rakuten/travel";

/**
 * 楽天トラベルの宿から「代わりに掲載」のお店ページを下書きで作る。
 * 宿ごとに主催者（受け取りリンクで渡せる）を1つ作り、その中にお店を1つ作る。
 * どの宿から作ったかは organizer_claims.contact_note に「楽天トラベル #<宿番号>」で残し、二重に作らない。
 */

const NOTE_PREFIX = "楽天トラベル #";
export const RAKUTEN_BOOKING_LABEL = "楽天トラベルで予約";

/** すでに作った宿の番号 */
export async function listImportedRakutenHotelNos(admin: SupabaseClient): Promise<Set<string>> {
  const { data } = await admin.from("organizer_claims").select("contact_note").like("contact_note", `${NOTE_PREFIX}%`);
  const set = new Set<string>();
  for (const r of (data ?? []) as { contact_note: string | null }[]) {
    const m = r.contact_note?.match(/^楽天トラベル #(\d+)/);
    if (m) set.add(m[1]);
  }
  return set;
}

function cut(v: string | null, max: number): string | null {
  if (!v) return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export type RakutenImportResult = { hotelNo: string; name: string; ok: boolean; organizerId?: string; storeId?: string; error?: string };

export async function importRakutenHotel(
  admin: SupabaseClient,
  hotel: RakutenHotel,
  adminProfileId: string,
): Promise<RakutenImportResult> {
  const base = { hotelNo: hotel.hotelNo, name: hotel.name };
  if (!/^\d+$/.test(hotel.hotelNo)) return { ...base, ok: false, error: "宿の番号が正しくありません" };
  if (!isAffiliateUrl(hotel.bookingUrl)) return { ...base, ok: false, error: "予約リンクがアフィリエイトのリンクではありません" };

  const created = await createProxyOrganizer(admin, {
    name: hotel.name,
    contactNote: `${NOTE_PREFIX}${hotel.hotelNo}`,
    adminProfileId,
    // まとめて取りこむので、運営の人の「いま使うチーム」は切りかえない
    switchTeam: false,
  });
  if (!created.ok) return { ...base, ok: false, error: created.error };

  const images = [hotel.imageUrl, hotel.roomImageUrl].filter((u): u is string => !!u && u.startsWith("https://"));
  const { data, error } = await admin
    .from("stores")
    .insert({
      organizer_id: created.organizerId,
      kind: "store",
      name: hotel.name.slice(0, 80),
      category: "宿・観光",
      tagline: null,
      // 楽天の宿の紹介をたたき台に入れる。公開する前に自分の言葉に直す
      description: cut(hotel.special, 600),
      cover_image_url: images[0] ?? null,
      gallery_images: images,
      status: "draft",
      address: hotel.address,
      phone: hotel.phone,
      access_note: cut(hotel.access, 300),
      booking_url: hotel.bookingUrl,
      booking_label: RAKUTEN_BOOKING_LABEL,
    })
    .select("id")
    .single();
  if (error || !data) return { ...base, ok: true, organizerId: created.organizerId, error: "主催者は作れましたが、お店を作れませんでした" };
  return { ...base, ok: true, organizerId: created.organizerId, storeId: (data as { id: string }).id };
}
