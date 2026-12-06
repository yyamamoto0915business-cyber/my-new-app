import { Suspense } from "react";
import { PosPayClient } from "@/components/pos-pay/PosPayClient";

export const metadata = { title: "お支払い | MachiGlyph", robots: { index: false, follow: false } };

/** レジのスマホ払い：お客様が QR を読んで開く支払い画面（ログインなし） */
export default async function PosPayPage({ params }: { params: Promise<{ saleId: string }> }) {
  const { saleId } = await params;
  return (
    <Suspense fallback={null}>
      <PosPayClient saleId={saleId} />
    </Suspense>
  );
}
