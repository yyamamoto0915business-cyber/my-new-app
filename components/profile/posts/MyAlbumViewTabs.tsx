"use client";

import { BookImage, Grid3x3 } from "lucide-react";
import type { AlbumHubTab } from "@/lib/posts/my-album-view";
import { cn } from "@/lib/utils";

/**
 * 投稿／アルバムの切りかえ（2026-12-10〜）。インスタを参考に、アイコンだけ・下線で今の所を示す。
 * マップはあまり使われないので外した（アルバムの中の「地図」は残っている）。
 */
const TABS: { id: AlbumHubTab; label: string; icon: typeof Grid3x3 }[] = [
  { id: "posts", label: "投稿", icon: Grid3x3 },
  { id: "album", label: "アルバム", icon: BookImage },
];

export function MyAlbumViewTabs({
  value,
  onChange,
}: {
  value: AlbumHubTab;
  onChange: (next: AlbumHubTab) => void;
}) {
  return (
    <nav
      className="grid grid-cols-2 border-b border-[#e9ece8] bg-transparent"
      aria-label="投稿とアルバムの切りかえ"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const on = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-label={tab.label}
            title={tab.label}
            aria-current={on ? "page" : undefined}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative flex h-11 items-center justify-center border-0 bg-transparent outline-none transition-colors focus:outline-none focus-visible:bg-[#f3f7f4]",
              on ? "text-[#163828]" : "text-[#a3aaa5] hover:text-[#5f6d64]",
            )}
          >
            <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
            <span
              className={cn(
                "absolute inset-x-6 -bottom-px h-[2px] rounded-full transition-colors",
                on ? "bg-[#163828]" : "bg-transparent",
              )}
              aria-hidden
            />
          </button>
        );
      })}
    </nav>
  );
}
