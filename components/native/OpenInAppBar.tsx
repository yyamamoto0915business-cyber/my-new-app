"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { appSchemeLink, inAppLinkPath, isIosBrowser } from "@/lib/native/app-shell";

/** App Store のアプリのページ（Safari の帯と同じアプリ） */
const APP_STORE_URL = "https://apps.apple.com/jp/app/id6826855379";
const DISMISS_KEY = "mg-open-in-app-dismissed";
const DISMISS_DAYS = 7;

/** Safari そのもの（Apple の帯が出る）かどうか。LINE・インスタ・Chrome などの中では false。 */
function isPlainSafari(ua: string): boolean {
  if (/CriOS|FxiOS|EdgiOS|OPiOS|Line\/|Instagram|FBAN|FBAV|Twitter|GSA\/|YJApp|DuckDuckGo/i.test(ua)) return false;
  return /Version\/[\d.]+.*Safari\//.test(ua);
}

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

/**
 * LINE・インスタ・Chrome などの中でサイトを見ている iPhone・iPad の人に「アプリで開く」を出す。
 * Safari では Apple の帯（lib/smart-app-banner.ts）が出るので出さない。
 * アプリが入っていなければ、少し待って App Store を開く。
 */
export function OpenInAppBar() {
  const pathname = usePathname() ?? "/";
  const [show, setShow] = useState(false);
  const target = inAppLinkPath(`https://www.machiglyph.jp${pathname}`);

  useEffect(() => {
    if (!isIosBrowser() || isPlainSafari(navigator.userAgent) || dismissedRecently()) return;
    setShow(true);
  }, []);

  if (!show || !target) return null;
  // イベント・お店・キッチンカーは、下に「参加のボタンへ」などの帯が出るので、その上に置く
  const raised = /^\/(events|stores|kitchen-cars)\//.test(target);

  const open = () => {
    let left = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") left = true;
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.location.href = appSchemeLink(target);
    window.setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      // アプリへ移れなかった（入っていない）：App Store へ
      if (!left && document.visibilityState === "visible") window.location.href = APP_STORE_URL;
    }, 1600);
  };

  const close = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* 保存できなくても閉じる */
    }
    setShow(false);
  };

  return (
    <div
      role="region"
      aria-label="アプリで開く"
      className={`fixed inset-x-3 z-[60] mx-auto flex max-w-[420px] items-center gap-3 rounded-2xl border border-black/5 bg-white/95 py-2.5 pl-2.5 pr-2 shadow-[0_8px_28px_rgba(20,40,20,0.16)] backdrop-blur ${raised ? "max-[899px]:bottom-[calc(126px+env(safe-area-inset-bottom,0px))]" : "max-[899px]:bottom-[calc(96px+env(safe-area-inset-bottom,0px))]"} min-[900px]:bottom-5`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/apple-icon.png" alt="" className="h-10 w-10 shrink-0 rounded-[10px] border border-black/5" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-bold text-[#1f2a1f]">まちのは アプリ</p>
        <p className="truncate text-[12px] text-[#5f6b5f]">この画面をアプリで見る（無料）</p>
      </div>
      <button
        type="button"
        onClick={open}
        className="shrink-0 rounded-full bg-[#1f5e3a] px-4 py-2 text-[13px] font-bold text-white active:opacity-80"
      >
        開く
      </button>
      <button type="button" onClick={close} aria-label="閉じる" className="shrink-0 p-1.5 text-[#8a948a]">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
