import { notFound, redirect } from "next/navigation";
import { RecruitmentDetailClient } from "./recruitment-detail-client";
import { createClient } from "@/lib/supabase/server";
import { ListingViewBeacon } from "@/components/analytics/ListingViewBeacon";

type Props = {
  params: Promise<{ id: string }>;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 出店者募集か（読めなければ false：今までどおりこのページを出す） */
async function isVendorRecruitment(id: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false;
  try {
    const supabase = await createClient();
    if (!supabase) return false;
    const { data } = await supabase.from("recruitments").select("type").eq("id", id).maybeSingle();
    return (data as { type?: string } | null)?.type === "vendor";
  } catch {
    return false;
  }
}

export default async function RecruitmentDetailPage({ params }: Props) {
  const { id } = await params;
  if (!id) notFound();

  // 出店者募集は、お店・キッチンカーと同じ作りの新しいページで見せる
  if (await isVendorRecruitment(id)) redirect(`/volunteer/${id}`);

  return (
    <>
      <ListingViewBeacon kind="recruitment" id={id} />
      <RecruitmentDetailClient recruitmentId={id} />
    </>
  );
}
