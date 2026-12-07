import OrganizerSidebar from "@/components/organizer/OrganizerSidebar";
import OrganizerMobileNav from "@/components/organizer/OrganizerMobileNav";
import { OrganizerBottomNav } from "@/components/organizer/mobile/OrganizerBottomNav";
import { OrganizerMainChrome } from "@/components/organizer/OrganizerMainChrome";
import { OrganizerRoleGate } from "@/components/organizer/OrganizerRoleGate";
import { OrganizerTeamReturnBar } from "@/components/organizer/team/OrganizerTeamReturnBar";
import { OrganizerProSyncer } from "@/components/organizer/OrganizerProSyncer";
import { TapToPayAwareness } from "@/components/organizer/tap-to-pay/TapToPayAwareness";
import { OrganizerRegisteredProvider } from "@/components/organizer/OrganizerRegistrationGate";
import { getOrganizerNavState } from "@/lib/organizer/get-organizer-nav-state";
import { getDeveloperAdminContext } from "@/lib/admin-auth";
import { getOrganizerPlanTierWithPlanState, type OrganizerPlanTier } from "@/lib/billing";
import type { OrganizerCatalogPlanId } from "@/lib/organizer-plans";

function organizerNavPlan(
  organizerRegistered: boolean,
  tier: OrganizerPlanTier
): OrganizerCatalogPlanId | null {
  if (!organizerRegistered) return null;
  return tier;
}

export default async function OrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user, organizerRegistered, organizerId } = await getOrganizerNavState();
  const navVariant = organizerRegistered ? "full" : "lite";
  const admin = await getDeveloperAdminContext();
  const showAdminLink = Boolean(admin);

  let planTier: OrganizerPlanTier = "free";

  if (organizerRegistered && supabase && user && organizerId) {
    const [{ data }, { data: planState }] = await Promise.all([
      supabase
        .from("organizers")
        .select(
          "plan, subscription_status, manual_grant_active, manual_grant_plan, manual_grant_expires_at"
        )
        .eq("id", organizerId)
        .maybeSingle(),
      supabase
        .from("organizer_plan_state")
        .select("stripe_status, manual_grant_active, manual_grant_plan, manual_grant_expires_at")
        .eq("organizer_id", organizerId)
        .maybeSingle(),
    ]);
    planTier = getOrganizerPlanTierWithPlanState(data ?? {}, planState);
  }

  return (
    <div className="org-workspace-shell flex min-h-0 flex-col bg-[#f9f9f7] [--mg-organizer-subheader-h:44px] min-[900px]:mt-[var(--mg-pc-top-nav-h)] min-[900px]:min-h-[calc(100dvh-var(--mg-pc-top-nav-h))]">
      <OrganizerProSyncer plan={organizerNavPlan(organizerRegistered, planTier)} />
      <TapToPayAwareness />
      {/*
        モバイルサブヘッダー（上部ヘッダーの下に sticky）。
        登録済みの主催者は下部ナビと運営ページで行き来するので、タブ帯は出さない。
        登録前の人向けのタブ帯だけ残す（開発者用の盾ボタンは上の1行に置いている）。
      */}
      {navVariant === "lite" ? (
        <header className="org-workspace-mobile-bar sticky top-[calc(var(--mg-mobile-top-header-h,46px)+env(safe-area-inset-top,0px))] z-30 min-[900px]:hidden border-b border-[#e8e6e0] bg-white">
          <div className="flex items-stretch">
            <div className="min-w-0 flex-1">
              {navVariant === "lite" ? <OrganizerMobileNav variant={navVariant} /> : null}
            </div>
          </div>
        </header>
      ) : null}
      <OrganizerBottomNav />

      <div className="flex min-h-0 flex-1 min-[900px]:overflow-hidden">
        {/*
          PC・iPad 横：登録済みの主催者は、左のメニュー（アプリ全体の左端）が主催者用に切りかわるので、
          別の欄は出さない（メニューが二重になり中身が狭くなっていた）。登録前の人だけ、登録・使い方の欄を出す。
        */}
        {navVariant === "lite" ? (
          <OrganizerSidebar variant={navVariant} showAdminLink={showAdminLink} />
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col min-[900px]:overflow-y-auto">
          <OrganizerMainChrome variant={navVariant}>
            <main className="relative z-[1] flex min-h-0 flex-1 flex-col px-4 py-2 pb-[calc(12px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-3 sm:pb-4 min-[900px]:px-6 min-[900px]:py-2.5 min-[900px]:pb-2.5">
              {/* TEAM：ほかのチームで作業中は「自分のチームに戻る」を上に出す */}
              {organizerRegistered ? <OrganizerTeamReturnBar /> : null}
              {/* TEAM：役割が足りない画面は、中身の代わりに案内を出す */}
              <OrganizerRegisteredProvider registered={organizerRegistered}>
                <OrganizerRoleGate>{children}</OrganizerRoleGate>
              </OrganizerRegisteredProvider>
            </main>
          </OrganizerMainChrome>
        </div>
      </div>
    </div>
  );
}
