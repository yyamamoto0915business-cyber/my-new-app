import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PostCreatePageClient } from "@/components/posts/PostCreatePageClient";
import { getApiUser } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrganizerAccess, roleAtLeast } from "@/lib/organizer/team";

export const metadata: Metadata = {
  title: "みんなの投稿を作る（団体として） | MachiGlyph",
  description: "主催者として、まちの様子やお知らせをみんなの投稿に共有します。",
};

/**
 * 主催者モードから、団体として「みんなの投稿」を作る。
 * 個人の投稿画面（/posts/new）と同じ部品を使い、投稿者だけが団体になる。
 */
export default async function OrganizerPostCreatePage() {
  const user = await getApiUser();
  const supabase = await createClient();
  if (!user || !supabase) redirect("/auth?next=%2Forganizer%2Fposts%2Fnew");

  const access = await getOrganizerAccess(supabase, user.id);
  if (!access) redirect("/organizer/register");

  if (!roleAtLeast(access.role, "editor")) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-10 text-center text-[14px] text-[#52504c]">
        団体としての投稿は、編集者以上のメンバーだけができます。
      </div>
    );
  }

  const reader = createAdminClient() ?? supabase;
  const [{ data: org }, { data: profile }] = await Promise.all([
    reader.from("organizers").select("organization_name").eq("id", access.organizerId).maybeSingle(),
    reader.from("organizer_profiles").select("avatar_url").eq("organizer_id", access.organizerId).maybeSingle(),
  ]);
  const organizer = {
    id: access.organizerId,
    name: ((org?.organization_name as string | undefined) ?? "").trim() || "主催者",
    avatarUrl: ((profile?.avatar_url as string | undefined) ?? "").trim() || null,
  };

  return (
    <div className="posts-board-page">
      <div className="posts-create-page-shell">
        <Suspense fallback={null}>
          <PostCreatePageClient organizer={organizer} />
        </Suspense>
      </div>
    </div>
  );
}
