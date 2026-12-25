import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminProxyOrganizers } from "@/components/admin/AdminProxyOrganizers";
import { AdminRakutenHotelImport } from "@/components/admin/AdminRakutenHotelImport";
import { AdminStoreLinkStats } from "@/components/admin/AdminStoreLinkStats";
import { AdminStoreGooglePhotos } from "@/components/admin/AdminStoreGooglePhotos";
import { AdminStoreInstagramPosts } from "@/components/admin/AdminStoreInstagramPosts";

export default function Page() {
  return (
    <div className="space-y-3">
      <AdminPageHeader
        title="代わりに掲載"
        description="お店・主催者の代わりに主催者ページを作り、受け取りリンクで渡します。パスワードのやりとりはいりません。"
      />
      <AdminStoreLinkStats />
      <AdminRakutenHotelImport />
      <AdminStoreInstagramPosts />
      <AdminStoreGooglePhotos />
      <AdminProxyOrganizers />
    </div>
  );
}
