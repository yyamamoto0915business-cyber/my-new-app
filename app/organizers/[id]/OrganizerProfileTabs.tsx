"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

/** 主催者のページの下：投稿（写真の一覧）と掲載（イベント）をアイコンのタブで切りかえる */
export function OrganizerProfileTabs({
  posts,
  listings,
  initial = "posts",
}: {
  posts: ReactNode;
  listings: ReactNode;
  initial?: "posts" | "listings";
}) {
  const [tab, setTab] = useState<"posts" | "listings">(initial);
  const item = (id: "posts" | "listings", label: string, Icon: typeof LayoutGrid) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 text-[12.5px] font-semibold tracking-wider transition-colors",
        tab === id ? "border-[#163828] text-[#163828]" : "border-transparent text-[#9a9890] hover:text-[#5c5a56]",
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
  return (
    <section className="-mx-4 min-[900px]:mx-0">
      <div role="tablist" aria-label="主催者の投稿と掲載" className="flex border-t border-[#eceae3]">
        {item("posts", "投稿", LayoutGrid)}
        {item("listings", "掲載", CalendarDays)}
      </div>
      <div role="tabpanel">{tab === "posts" ? posts : listings}</div>
    </section>
  );
}
