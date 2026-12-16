"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { useRegionPreference } from "@/hooks/use-region-preference";
import { setRegionPreference } from "@/lib/area-preference-storage";
import { PREFECTURES } from "@/lib/prefectures";
import { cn } from "@/lib/utils";

/** お知らせの設定：地域のお知らせ（前日の夕方に、同じ都道府県の出店・イベントをベルで） */
export function AreaNotifySettingsClient() {
  const { user, loading: authLoading } = useSupabaseUser();
  const { preference } = useRegionPreference();
  const [enabled, setEnabled] = useState(true);
  const [prefecture, setPrefecture] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetch("/api/me/home-area")
      .then((res) => (res.ok ? res.json() : {}))
      .then((data: { prefecture?: string | null; enabled?: boolean }) => {
        setEnabled(data.enabled !== false);
        setPrefecture(data.prefecture ?? "");
      })
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  // サーバーにまだ無ければ、ホームで選んだ地域を出しておく
  const shown = prefecture || (preference.setAsHome ? preference.prefecture : "");

  async function save(patch: { enabled?: boolean; prefecture?: string | null }) {
    setBusy(true);
    setSaved(false);
    try {
      const res = await fetch("/api/me/home-area", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setSaved(true);
        return true;
      }
    } catch {
      // 下で戻す
    } finally {
      setBusy(false);
    }
    return false;
  }

  async function toggle() {
    const next = !enabled;
    setEnabled(next);
    const patch: { enabled: boolean; prefecture?: string } = { enabled: next };
    if (next && !prefecture && shown) patch.prefecture = shown;
    if (!(await save(patch))) setEnabled(!next);
    else if (patch.prefecture) setPrefecture(patch.prefecture);
  }

  async function changePrefecture(next: string) {
    const prev = prefecture;
    setPrefecture(next);
    if (!(await save({ prefecture: next || null }))) {
      setPrefecture(prev);
      return;
    }
    // ホームの地域もそろえる（都道府県が変わったら市区町村は空に）
    if (next && next !== preference.prefecture) {
      setRegionPreference({ prefecture: next, city: "", setAsHome: true });
    }
    try {
      if (user && next) localStorage.setItem("mg_home_area_synced", `${user.id}:${next}`);
    } catch {
      // 保存できなくても動く
    }
  }

  return (
    <div className="mg-profile-mobile-page mg-mypage-mobile-white relative z-[1] min-h-svh w-full bg-white">
      <div className="mx-auto w-full max-w-lg">
        <header className="flex items-center px-1 py-2">
          <Link href="/profile/menu" className="flex h-10 w-10 items-center justify-center text-[#1a1a1a]" aria-label="戻る">
            <ChevronLeft className="h-7 w-7" strokeWidth={1.6} aria-hidden />
          </Link>
          <h1 className="flex-1 pr-10 text-center text-[16px] font-semibold text-[#1a1a1a]">お知らせの設定</h1>
        </header>

        {authLoading || loading ? (
          <p className="mt-10 text-center text-sm text-[#8e8e8e]">読み込み中…</p>
        ) : !user ? (
          <p className="mt-10 px-6 text-center text-sm text-[#8e8e8e]">ログインすると設定できます。</p>
        ) : (
          <div className="px-5 pt-4">
            <div className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-[16px] text-[#1a1a1a]">地域のお知らせ</p>
                <p className="mt-0.5 text-[12.5px] text-[#8e8e8e]">明日の出店・イベントを前日の夕方に</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label="地域のお知らせ"
                disabled={busy}
                onClick={() => void toggle()}
                className={cn(
                  "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors",
                  enabled ? "bg-[#34c759]" : "bg-[#e5e5ea]",
                )}
              >
                <span
                  className={cn(
                    "absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-sm transition-transform",
                    enabled ? "left-[22px]" : "left-[2px]",
                  )}
                />
              </button>
            </div>

            <label className="mt-4 block">
              <span className="text-[14px] text-[#1a1a1a]">お知らせを受け取る地域</span>
              <select
                value={prefecture || shown}
                onChange={(e) => void changePrefecture(e.target.value)}
                disabled={busy || !enabled}
                className="mt-2 block h-12 w-full rounded-[12px] border border-[#dcdcdc] bg-white px-3 text-[16px] text-[#1a1a1a] disabled:opacity-50"
              >
                <option value="">選んでいません</option>
                {PREFECTURES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            {saved ? <p className="mt-2 text-[12.5px] text-[#2f6b47]">保存しました</p> : null}

            <div className="mt-5 space-y-3 text-[13px] leading-relaxed text-[#8e8e8e]">
              <p>選んだ都道府県で、明日キッチンカーやお店の出店・イベントがあるとき、前日の夕方にベルのお知らせで1回だけまとめてお届けします。</p>
              <p>スマホの通知には出ません。アプリを開いたときにベルでご覧いただけます。</p>
              {enabled && !(prefecture || shown) ? (
                <p className="text-[#b45309]">地域を選ぶと、お知らせが届くようになります。</p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
