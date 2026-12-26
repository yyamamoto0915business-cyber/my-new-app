import { notFound, redirect } from "next/navigation";
import { smartAppBanner } from "@/lib/smart-app-banner";
import type { Metadata } from "next";
import { StoreHomepage } from "@/components/stores/detail/StoreHomepage";
import { listPublicStoreCoupons } from "@/lib/stores/coupons";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreHomepageOrganizer } from "@/lib/stores/store-homepage-organizer";
import { getStoreForPublicPage } from "@/lib/stores/get-store-for-public-page";
import { shouldShowEditorialPr } from "@/lib/stores/editorial-pr";
import { loadStoreGooglePhotos, withGooglePhotos } from "@/lib/stores/google-photos";
import { loadStoreInstagramPosts } from "@/lib/stores/instagram-posts";
import { loadStorePartnerPhotos } from "@/lib/stores/partner-photos";
import { loadStoreBookingPlans } from "@/lib/stores/booking-plans";

type Props = {
  params: Promise<{ id: string }>;
};

/** 住所から「北海道札幌市」「東京都千代田区」のような市区町村まで */
function storeAreaLabel(address: string | null | undefined): string | null {
  const m = address?.trim().match(/^(東京都|北海道|(?:京都|大阪)府|[^\s都道府県]{2,3}県)?\s*(.+?(?:市|区|町|村))/);
  if (!m) return null;
  const city = m[2].replace(/^.*?郡/, "");
  return `${m[1] ?? ""}${city}`.slice(0, 16);
}

/** ひとこと＋紹介文の最初の文。【見出し】や記号は外して120文字まで */
function storeMetaDescription(tagline: string | null | undefined, description: string | null | undefined): string | undefined {
  const lead = (description ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^【.*】$/.test(l) && !l.startsWith("・") && !l.startsWith("※"));
  const text = [tagline?.trim(), lead].filter(Boolean).join("。").replace(/。。/g, "。");
  if (!text) return undefined;
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await getStoreForPublicPage(id);
  if (!data) return { ...smartAppBanner(`/stores/${id}`), title: "店舗 | まちのは" };
  const { store } = data;
  // 検索結果で何のお店か・どこかが分かるように「名前｜カテゴリ・市区町村」
  const area = storeAreaLabel(store.address);
  const sub = [store.category?.trim(), area].filter(Boolean).join("・");
  const title = sub ? `${store.name}｜${sub} | まちのは` : `${store.name} | まちのは`;
  const description = storeMetaDescription(store.tagline, store.description);
  const images = store.coverImageUrl ? [{ url: store.coverImageUrl, alt: store.name }] : undefined;
  return {
    ...smartAppBanner(`/stores/${id}`),
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "まちのは", locale: "ja_JP", ...(images ? { images } : {}) },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, ...(images ? { images: images.map((i) => i.url) } : {}) },
  };
}

import { ListingViewBeacon } from "@/components/analytics/ListingViewBeacon";

export default async function PublicStorePage({ params }: Props) {
  const { id } = await params;
  const data = await getStoreForPublicPage(id);
  if (!data) notFound();
  if (data.store.kind === "kitchen_car") {
    redirect(`/kitchen-cars/${id}`);
  }
  const admin = createAdminClient();
  const [organizer, coupons, editorialPr, googlePhotos, instagramPosts, partnerPhotos, bookingPlans] = await Promise.all([
    getStoreHomepageOrganizer(data.store.organizerId),
    admin ? listPublicStoreCoupons(admin, data.store.id) : Promise.resolve([]),
    shouldShowEditorialPr(admin, data.store).catch(() => false),
    loadStoreGooglePhotos(admin, data.store.id).catch(() => []),
    loadStoreInstagramPosts(admin, data.store.id).catch(() => []),
    loadStorePartnerPhotos(admin, data.store).catch(() => []),
    loadStoreBookingPlans(admin, data.store.id).catch(() => []),
  ]);
  const { store, photoCredits } = withGooglePhotos(data.store, [...partnerPhotos, ...googlePhotos]);

  return (
    <main className="min-h-[70vh] bg-[#f7f9f6]">
      <ListingViewBeacon kind="store" id={id} />
      <StoreHomepage
        store={store}
        news={data.news}
        menu={data.menu}
        events={data.events}
        organizer={organizer}
        coupons={coupons}
        editorialPr={editorialPr}
        photoCredits={photoCredits} instagramPosts={instagramPosts} bookingPlans={bookingPlans}
      />
    </main>
  );
}
