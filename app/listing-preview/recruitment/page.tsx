"use client";

import { useEffect, useState } from "react";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import { VendorRecruitHomepage } from "@/components/volunteer/detail/VendorRecruitHomepage";
import { VolunteerDetailMobileView } from "@/components/volunteer/detail/VolunteerDetailMobileView";
import { RECRUITMENT_PREVIEW_MESSAGE as PREVIEW_MESSAGE } from "@/lib/recruitment-preview";

/**
 * 募集の作成画面（主催者・PC）の右に、枠（iframe）で読みこむ見た目のページ。
 * 親の画面から postMessage で入力中の内容を受けとって、公開ページと同じ部品で描く。
 * 保存はしない。押しても動かない（リンク・ボタンは止める）。
 */

export default function RecruitmentPreviewFrame() {
  const [role, setRole] = useState<VolunteerRoleWithEvent | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; role?: VolunteerRoleWithEvent } | null;
      if (data?.type === PREVIEW_MESSAGE && data.role) setRole(data.role);
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: `${PREVIEW_MESSAGE}:ready` }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (!role) {
    return <div className="flex min-h-screen-dvh items-center justify-center text-[13px] text-[#8a968c]">読みこみ中…</div>;
  }

  return (
    <div
      onClickCapture={(e) => {
        // 見た目だけ。リンクやボタンは動かさない（写真を大きくするなども止める）
        const t = e.target as HTMLElement;
        if (t.closest("a,button")) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {role.vendor ? (
        <VendorRecruitHomepage
          role={{ ...role, vendor: role.vendor }}
          locationValue={role.location}
          applying={false}
          applyError={null}
          applySuccessMessage={null}
          applicationStatus={null}
          onApply={() => {}}
        />
      ) : (
        <div className="min-h-screen-dvh bg-[#F5F8F5]">
          <VolunteerDetailMobileView
            role={role}
            roleId={role.id}
            locationValue={role.location}
            applying={false}
            applyError={null}
            applySuccessMessage={null}
            applicationStatus={null}
            onApply={() => {}}
          />
        </div>
      )}
    </div>
  );
}
