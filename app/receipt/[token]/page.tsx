import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ReceiptView, type ReceiptItem } from "@/components/pos-pay/ReceiptView";

export const metadata = { title: "領収書 | MachiGlyph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type SaleRow = {
  id: string;
  organizer_id: string;
  event_id: string | null;
  payment_method: string;
  status: string;
  total_yen: number;
  points_discount_yen: number | null;
  points_used: number | null;
  cash_received_yen: number | null;
  cash_change_yen: number | null;
  paid_at: string | null;
  created_at: string;
};
type ItemRow = ReceiptItem;


const METHOD: Record<string, string> = {
  cash: "現金",
  online: "スマホ払い",
  tap: "iPhone のタッチ決済",
};

const STATUS: Record<string, { label: string; tone: "ok" | "ng" | "wait" }> = {
  paid: { label: "お支払い済み", tone: "ok" },
  pending: { label: "お支払いは完了していません", tone: "wait" },
  cancelled: { label: "お支払いできませんでした（取り消し）", tone: "ng" },
  refunded: { label: "返金済み", tone: "ng" },
};

/** レジの会計のデジタル領収書。お客様がレジの QR から開く（ログインなし・推測できないリンク） */
export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();
  const admin = createAdminClient();
  if (!admin) notFound();

  const { data } = await admin.from("pos_sales").select("*").eq("receipt_token", token).maybeSingle();
  const sale = data as SaleRow | null;
  if (!sale) notFound();

  const [{ data: itemsData }, { data: org }, { data: prof }, eventRes] = await Promise.all([
    admin.from("pos_sale_items").select("product_name, unit_price_yen, quantity, line_total_yen").eq("sale_id", sale.id),
    admin.from("organizers").select("organization_name").eq("id", sale.organizer_id).maybeSingle(),
    admin.from("organizer_profiles").select("display_name").eq("organizer_id", sale.organizer_id).maybeSingle(),
    sale.event_id
      ? admin.from("events").select("title").eq("id", sale.event_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const items = (itemsData ?? []) as ItemRow[];
  const shopName =
    (prof as { display_name: string | null } | null)?.display_name?.trim() ||
    (org as { organization_name: string | null } | null)?.organization_name?.trim() ||
    "お店";
  const eventTitle = (eventRes.data as { title: string | null } | null)?.title?.trim() || null;
  const method = METHOD[sale.payment_method] ?? sale.payment_method;
  const status = STATUS[sale.status] ?? STATUS.pending;
  const discount = sale.points_discount_yen ?? 0;
  const subtotal = items.reduce((sum, i) => sum + i.line_total_yen, 0);
  const when = sale.paid_at ?? sale.created_at;

  return (
    <ReceiptView
      shopName={shopName}
      eventTitle={eventTitle}
      when={when}
      status={status}
      items={items}
      subtotal={subtotal}
      discount={discount}
      pointsUsed={sale.points_used}
      totalYen={sale.total_yen}
      method={method}
      paymentMethod={sale.payment_method}
      cashReceivedYen={sale.cash_received_yen}
      cashChangeYen={sale.cash_change_yen}
    />
  );
}
