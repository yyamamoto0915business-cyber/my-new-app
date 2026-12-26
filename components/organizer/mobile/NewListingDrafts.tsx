"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { LISTING_KIND_META } from "@/components/organizer/mobile/listing-kinds";
import { OrgEyebrow } from "@/components/organizer/mobile/organizer-theme";
import { loadDraftListings, type DraftListing } from "@/components/organizer/mobile/OrganizerListingsMobile";

/** 新しく掲載するのいちばん上：作りかけの下書きがあれば、そこから続けられる（なければ何も出さない） */
export function NewListingDrafts() {
  const [drafts, setDrafts] = useState<DraftListing[] | null>(null);
  useEffect(() => {
    const c = new AbortController();
    void loadDraftListings(c.signal)
      .then((d) => {
        if (!c.signal.aborted) setDrafts(d);
      })
      .catch(() => {});
    return () => c.abort();
  }, []);
  if (!drafts || drafts.length === 0) return null;
  return (
    <section className="mt-5 motion-safe:animate-[ms-up_.4s_ease_both]" aria-label="作りかけの続き">
      <div className="mb-2 flex items-end justify-between gap-2">
        <div>
          <OrgEyebrow>CONTINUE</OrgEyebrow>
          <p className="mt-0.5 text-[13.5px] font-bold text-[#173f2c]">作りかけの続きから</p>
        </div>
        {drafts.length > 4 ? (
          <Link href="/organizer/listings" className="inline-flex shrink-0 items-center text-[12px] font-semibold text-[#2f6b4a]">
            ほか{drafts.length - 4}件
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide tablet:mx-0 tablet:grid tablet:grid-cols-4 tablet:overflow-visible tablet:px-0">
        {drafts.slice(0, 4).map((d) => {
          const { Icon, color, bg, label } = LISTING_KIND_META[d.kind];
          return (
            <li key={d.id} className="w-[210px] shrink-0 tablet:w-auto">
              <Link
                href={d.href}
                className="group flex items-center gap-2.5 rounded-[16px] border border-dashed border-[#d9cfae] bg-white/70 p-2.5 transition hover:border-solid hover:border-[#d9bc6e] hover:bg-white active:scale-[0.98]"
              >
                {d.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-[11px] object-cover" />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px]" style={{ background: bg, color }} aria-hidden>
                    <Icon className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold text-[#173f2c]">{d.title || "名前のない下書き"}</span>
                  <span className="mt-0.5 block text-[10.5px] font-semibold" style={{ color }}>
                    {label}・下書き
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#c4c9c5] transition group-hover:translate-x-0.5 group-hover:text-[#b0913f]" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
