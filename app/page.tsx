import { Suspense } from "react";
import { smartAppBanner } from "@/lib/smart-app-banner";
import { HomeOtonami } from "@/components/home-otonami";

export const dynamic = "force-dynamic";

export const metadata = smartAppBanner();

function HomeFallback() {
  return (
    <div className="min-h-screen-dvh min-[900px]:bg-[#f3f4f1]">
      <div className="mx-auto hidden max-w-[1280px] space-y-4 px-8 py-4 min-[900px]:block">
        <div className="aspect-[1415/256] min-h-[185px] animate-pulse rounded-[16px] bg-[#e8ede4]" />
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-[12px] bg-[#e8ede4]" />
          ))}
        </div>
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[16/10] animate-pulse rounded-[12px] bg-[#e8ede4]" />
          ))}
        </div>
      </div>
      {/* スマホ：いまのホームと同じ形（検索と地域の1行／タブの列／2列のカード） */}
      <div className="space-y-4 px-3 pt-2 min-[900px]:hidden">
        <div className="flex gap-2">
          <div className="h-12 flex-1 animate-pulse rounded-full bg-[#eceee8]" />
          <div className="h-12 w-24 animate-pulse rounded-full bg-[#eceee8]" />
        </div>
        <div className="flex gap-3 overflow-hidden pb-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex w-[58px] shrink-0 flex-col items-center gap-1.5">
              <div className="size-6 animate-pulse rounded-full bg-[#eceee8]" />
              <div className="h-2.5 w-10 animate-pulse rounded bg-[#eceee8]" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <div className="aspect-[4/3] animate-pulse rounded-[12px] bg-[#eceee8]" />
              <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-[#eceee8]" />
              <div className="mt-1.5 h-2.5 w-1/2 animate-pulse rounded bg-[#eceee8]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="relative flex min-h-screen-dvh flex-col">
      <main className="relative z-10 flex-1">
        <Suspense fallback={<HomeFallback />}>
          <HomeOtonami />
        </Suspense>
      </main>
    </div>
  );
}
