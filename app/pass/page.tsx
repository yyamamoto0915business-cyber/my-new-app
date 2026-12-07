import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ParticipationPassView } from "@/components/pass/ParticipationPassView";
import { PassGuestView } from "@/components/pass/PassGuestView";
import { getApiUser } from "@/lib/api-auth";
import { getLoginUrl } from "@/lib/auth-utils";
import { fetchMyParticipationPasses } from "@/lib/db/participation-passes";
import {
  buildPassOnlinePreview,
  parsePassOnlinePreviewMode,
} from "@/lib/pass-online-preview";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "参加パス | MachiGlyph",
  description: "申し込み済み・取得済みのイベント参加パスを確認できます",
};

type Props = {
  searchParams: Promise<{ preview?: string; event?: string; game?: string }>;
};

export default async function PassPage({ searchParams }: Props) {
  const params = await searchParams;
  const previewMode = parsePassOnlinePreviewMode(params.preview ?? null);
  const user = await getApiUser();

  // ログインしていなくても、会場の受付（QR・受付コード）は使えるようにする
  if (!user && !previewMode && !params.game && !params.event) {
    return (
      <div className="bg-[var(--mg-paper,#faf9f6)]">
        <PassGuestView loginHref={getLoginUrl("/pass")} />
      </div>
    );
  }

  // 申し込み直後など、特定のパスを開くときはログインが必要
  if (!user && !previewMode) {
    redirect(
      getLoginUrl(
        params.game
          ? `/pass?game=${encodeURIComponent(params.game)}`
          : params.event
            ? `/pass?event=${encodeURIComponent(params.event)}`
            : "/pass"
      )
    );
  }

  const supabase = user ? await createClient() : null;
  const realPasses =
    user && supabase
      ? await fetchMyParticipationPasses(
          supabase,
          user.id,
          user.name?.trim() || "参加者"
        )
      : [];

  const preview = previewMode ? buildPassOnlinePreview(previewMode) : null;
  // プレビュー時は該当パスのみ表示（本番レイアウトでオンラインのみを確認しやすくする）
  const passes = preview ? [preview.pass] : realPasses;

  const demoAccessByPassId = preview
    ? { [preview.pass.id]: preview.access }
    : undefined;

  return (
    <div className="bg-[var(--mg-paper,#faf9f6)] min-[1100px]:h-[calc(100dvh-var(--mg-pc-top-nav-h,52px))] min-[1100px]:overflow-y-auto">
      <ParticipationPassView
        passes={passes}
        demoAccessByPassId={demoAccessByPassId}
        previewBanner={preview?.bannerLabel ?? null}
        focusEventId={preview ? null : (params.game ?? params.event ?? null)}
      />
    </div>
  );
}
