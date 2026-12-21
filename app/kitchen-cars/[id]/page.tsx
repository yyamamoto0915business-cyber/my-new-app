import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { smartAppBanner } from "@/lib/smart-app-banner";
import { StoreHomepage } from "@/components/stores/detail/StoreHomepage";
import { listPublicStoreCoupons } from "@/lib/stores/coupons";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreHomepageOrganizer } from "@/lib/stores/store-homepage-organizer";
import { getStoreForPublicPage } from "@/lib/stores/get-store-for-public-page";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await getStoreForPublicPage(id);
  return {
    ...smartAppBanner(`/kitchen-cars/${id}`),
    title: data ? `${data.store.name} | まちのは` : "キッチンカー | まちのは",
    description: data?.store.tagline ?? data?.store.description ?? undefined,
  };
}

import { ListingViewBeacon } from "@/components/analytics/ListingViewBeacon";

export default async function PublicKitchenCarPage({ params }: Props) {
  const { id } = await params;
  const data = await getStoreForPublicPage(id);
  if (!data || data.store.kind !== "kitchen_car") notFound();
  const admin = createAdminClient();
  const [organizer, coupons] = await Promise.all([
    getStoreHomepageOrganizer(data.store.organizerId),
    admin ? listPublicStoreCoupons(admin, data.store.id) : Promise.resolve([]),
  ]);

  return (
    <main className="min-h-[70vh] bg-[#f7f9f6]">
      <ListingViewBeacon kind="store" id={id} />
      <StoreHomepage
        store={data.store}
        news={data.news}
        menu={data.menu}
        events={data.events}
        schedules={data.schedules}
        organizer={organizer}
        coupons={coupons}
      />
    </main>
  );
}
