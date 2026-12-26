import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Eye } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedAuthUser } from "@/lib/supabase/get-cached-auth-user";
import { getOrganizerAccessFor } from "@/lib/organizer/team";
import { loadStorePreviewById } from "@/lib/stores/store-preview";
import { StoreHomepage } from "@/components/stores/detail/StoreHomepage";
import { listPublicStoreCoupons } from "@/lib/stores/coupons";
import { shouldShowEditorialPr } from "@/lib/stores/editorial-pr";
import { loadStoreGooglePhotos, withGooglePhotos } from "@/lib/stores/google-photos";
import { loadStoreInstagramPosts } from "@/lib/stores/instagram-posts";
import { loadStorePartnerPhotos } from "@/lib/stores/partner-photos";
import { loadStoreBookingPlans } from "@/lib/stores/booking-plans";

/**
 * お店・キッチンカーの管理画面の「プレビューを見る」。
 * 公開前でも、公開したときと同じ見た目で見られる。見られるのは、そのお店の主催者（チームのメンバーも）だけ。
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "プレビュー | まちのは",
  robots: { index: false, follow: false },
};

export default async function StoreOwnerPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCachedAuthUser();
  if (!user) redirect(`/auth?next=${encodeURIComponent(`/stores/${id}/preview`)}`);

  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) notFound();

  const { data: row } = await admin.from("stores").select("organizer_id").eq("id", id).maybeSingle();
  const organizerId = (row as { organizer_id: string } | null)?.organizer_id;
  if (!organizerId) notFound();
  if (!(await getOrganizerAccessFor(supabase, user.id, organizerId))) notFound();

  const data = await loadStorePreviewById(admin, id);
  if (!data) notFound();
  const isPublic = data.store.status === "public";
  const [coupons, editorialPr, googlePhotos, instagramPosts, partnerPhotos, bookingPlans] = await Promise.all([
    listPublicStoreCoupons(admin, id),
    shouldShowEditorialPr(admin, data.store).catch(() => false),
    loadStoreGooglePhotos(admin, id).catch(() => []),
    loadStoreInstagramPosts(admin, id).catch(() => []),
    loadStorePartnerPhotos(admin, data.store).catch(() => []),
    loadStoreBookingPlans(admin, id).catch(() => []),
  ]);
  const { store, photoCredits } = withGooglePhotos(data.store, [...partnerPhotos, ...googlePhotos]);

  return (
    <main className="min-h-[70vh] bg-[#f7f9f6]">
      <div className="border-b border-[#ecdcae] bg-[#fbf5e3] px-4 py-2.5 text-center">
        <p className="inline-flex flex-wrap items-center justify-center gap-x-1.5 text-[12.5px] font-bold text-[#7a5f1c]">
          <Eye className="size-4" aria-hidden />
          {isPublic ? "プレビュー：公開中のページと同じ見た目です" : "プレビュー：このページはまだ公開されていません"}
          <span className="font-semibold text-[#9a8550]">（あなたにだけ見えています）</span>
        </p>
      </div>
      <StoreHomepage store={store} news={data.news} menu={data.menu} schedules={data.schedules} organizer={data.organizer} coupons={coupons} preview editorialPr={editorialPr} photoCredits={photoCredits} instagramPosts={instagramPosts} bookingPlans={bookingPlans} />
    </main>
  );
}
