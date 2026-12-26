"use client";

import { Search } from "lucide-react";

type Props = {
  searchQuery: string;
  onSearchQueryChange: (v: string) => void;
};

/** まちの情報（スマホ）：1行の検索。上を小さくして、掲載が1画面目から見えるようにする */
export function MobileCompactSearch({ searchQuery, onSearchQueryChange }: Props) {
  return (
    <form
      role="search"
      aria-label="まちの情報を探す"
      onSubmit={(e) => e.preventDefault()}
      className="flex h-11 items-center gap-2 rounded-full border border-[#e3dccb] bg-white pl-4 pr-1.5 shadow-[0_2px_10px_rgba(22,56,40,0.06)]"
    >
      <Search className="h-4 w-4 shrink-0 text-[#8a7a55]" aria-hidden />
      <input
        type="search"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        placeholder="いちご狩り・陶芸・温泉 などで探す"
        className="min-w-0 flex-1 bg-transparent text-[14px] text-[#2a2218] outline-none placeholder:text-[#a89c8c]"
      />
    </form>
  );
}
