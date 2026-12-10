"use client";

import { BookImage, Grid3x3, Repeat2, SquarePlay } from "lucide-react";
import type { AlbumHubTab } from "@/lib/posts/my-album-view";
import { cn } from "@/lib/utils";

/**
 * 投稿の切りかえ（2026-12-10〜）。インスタを参考に、アイコンだけ・下線で今の所を示す。
 * 投稿・リール（動画だけ）・リポスト。一緒に作るアルバムは SHARED_ALBUMS_ENABLED のときだけ。マップは外した。
 */
const ALL_TABS: { id: AlbumHubTab; label: string; icon: typeof Grid3x3 }[] = [
  { id: "posts", label: "投稿", icon: Grid3x3 },
  { id: "reels", label: "リール", icon: SquarePlay },
  { id: "reposts", label: "リポスト", icon: Repeat2 },
  { id: "album", label: "アルバム", icon: BookImage },
];

export function MyAlbumViewTabs({
  value,
  onChange,
  showAlbum = false,
}: {
  value: AlbumHubTab;
  onChange: (next: AlbumHubTab) => void;
  showAlbum?: boolean;
}) {
  const tabs = ALL_TABS.filter((t) => t.id !== "album" || showAlbum);
  return (
    <nav
      className="grid border-b border-[#e9ece8] bg-transparent"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      aria-label="投稿の切りかえ"
    >
      {tabs.map((tab) => {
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
              "relative flex h-11 items-center justify-center border-0 bg-transparent outline-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2f7d4e]/30",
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
