"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { checkoutReturnSchemeLink, isIosAppShell, safeInAppPath } from "@/lib/native/app-shell";

/**
 * iPhone アプリの中の小さいブラウザで支払いを終えたあとに開くページ。アプリへ戻す。
 * （アプリの画面そのものの中で開いたときは、そのまま行き先へ）
 */
function CheckoutReturnInner() {
  const params = useSearchParams();
  const to = safeInAppPath(params.get("to"));
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    if (isIosAppShell()) {
      window.location.replace(to);
      return;
    }
    const href = checkoutReturnSchemeLink(to);
    setLink(href);
    window.location.href = href;
  }, [to]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[#f7f6f1] px-6 text-center">
      <CheckCircle2 className="h-12 w-12 text-[#2d7a4f]" aria-hidden />
      <p className="text-[17px] font-bold text-[#163828]">お支払いの画面を閉じています…</p>
      <p className="text-[13px] leading-relaxed text-[#5f6d64]">戻らないときは、下のボタンか、左上の「完了」を押してください</p>
      {link ? (
        <a href={link} className="mt-2 inline-flex h-12 items-center rounded-[14px] bg-[#173f2c] px-6 text-[15px] font-bold text-white">
          MachiGlyph に戻る
        </a>
      ) : null}
    </main>
  );
}

export default function CheckoutReturnPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutReturnInner />
    </Suspense>
  );
}
