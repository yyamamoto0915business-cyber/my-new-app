import { notFound, redirect } from "next/navigation";
import { smartAppBanner } from "@/lib/smart-app-banner";
import type { Metadata } from "next";
import { StoreHomepage } from "@/components/stores/detail/StoreHomepage";
import { listPublicStoreCoupons } from "@/lib/stores/coupons";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreHomepageOrganizer } from "@/lib/stores/store-homepage-organizer";
import { getStoreForPublicPage } from "@/lib/stores/get-store-for-public-page";
import { shouldShowEditorialPr } from "@/lib/stores/editorial-pr";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await getStoreForPublicPage(id);
  return {
    ...smartAppBanner(`/stores/${id}`),
    title: data ? `${data.store.name} | まちのは` : "店舗 | まちのは",
    description: data?.store.tagline ?? data?.store.description ?? undefined,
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
  const [organizer, coupons, editorialPr] = await Promise.all([
    getStoreHomepageOrganizer(data.store.organizerId),
    admin ? listPublicStoreCoupons(admin, data.store.id) : Promise.resolve([]),
    shouldShowEditorialPr(admin, data.store).catch(() => false),
  ]);

  return (
    <main className="min-h-[70vh] bg-[#f7f9f6]">
      <ListingViewBeacon kind="store" id={id} />
      <StoreHomepage
        store={data.store}
        news={data.news}
        menu={data.menu}
        events={data.events}
        organizer={organizer}
        coupons={coupons}
        editorialPr={editorialPr}
      />
    </main>
  );
}
