"use client";

import { useEffect, useState } from "react";
import { OrganizerPageShell } from "@/components/organizer/OrganizerPageShell";
import { getPlanLabel, getSlotsLabel, getReceivingStatus } from "@/lib/organizer-billing-display";
import type { OrganizerBillingData } from "@/lib/organizer-billing-types";
import { OrganizerSettingsMenuView } from "@/components/organizer/settings/OrganizerSettingsMobileView";

/** 主催者の設定・サポート（マイページの歯車から開く） */
export default function OrganizerSettingsMenuPage() {
  const [billing, setBilling] = useState<OrganizerBillingData | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/organizer/billing");
        const json = await res.json();
        if (res.ok && !cancelled) setBilling(json);
      } finally {
        if (!cancelled) setBillingLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <OrganizerPageShell variant="hero" contentClassName="space-y-1.5 pb-16 min-[900px]:space-y-2.5 min-[900px]:pb-0">
      <OrganizerSettingsMenuView
        planLabel={billing ? getPlanLabel(billing) : "—"}
        slots={billing ? getSlotsLabel(billing) : "—"}
        receiving={billing ? getReceivingStatus(billing) : null}
        billingLoading={billingLoading}
      />
    </OrganizerPageShell>
  );
}
