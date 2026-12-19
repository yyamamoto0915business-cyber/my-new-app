import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { TapToPayLaunchPanel } from "@/components/admin/announcements/TapToPayLaunchPanel";
import { TAP_TO_PAY_LAUNCH } from "@/lib/announcements/tap-to-pay-launch";

export default function AdminAnnouncementsPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="公開のお知らせ"
        description="新しい機能を公開したときに、主催者へまとめて知らせます。主催者向けのベルとプッシュ通知で、1人1回だけ届きます。"
      />
      <TapToPayLaunchPanel message={TAP_TO_PAY_LAUNCH} />
    </div>
  );
}
