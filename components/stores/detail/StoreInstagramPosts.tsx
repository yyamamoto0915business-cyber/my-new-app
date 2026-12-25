"use client";

import { useEffect, useRef, useState } from "react";

/**
 * お店自身のインスタの投稿を、インスタ公式の埋めこみ（embed.js）で出す。
 * 写真はコピーしない・保存しない。投稿の見た目・アカウント名・インスタへのリンクはインスタが出す。
 * embed.js は Meta のスクリプトなので、この部分が画面に近づいてから読みこむ（ページを開いただけでは読まない）。
 */

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

const SCRIPT_ID = "instagram-embed-js";

function loadEmbedScript(): Promise<void> {
  if (window.instgrm) return Promise.resolve();
  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  return new Promise((resolve, reject) => {
    const s = existing ?? document.createElement("script");
    s.addEventListener("load", () => resolve(), { once: true });
    s.addEventListener("error", () => reject(new Error("embed.js")), { once: true });
    if (!existing) {
      s.id = SCRIPT_ID;
      s.async = true;
      s.src = "https://www.instagram.com/embed.js";
      document.body.appendChild(s);
    }
  });
}

export function StoreInstagramPosts({ urls }: { urls: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    loadEmbedScript()
      .then(() => {
        if (!cancelled) window.instgrm?.Embeds.process();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [near, urls]);

  return (
    <div ref={ref} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 tablet:mx-0 tablet:grid tablet:grid-cols-2 tablet:items-start tablet:overflow-visible tablet:px-0">
      {urls.map((url) => (
        <div key={url} className="w-[min(340px,86vw)] shrink-0 snap-center tablet:w-auto">
          <blockquote
            className="instagram-media"
            data-instgrm-permalink={`${url}?utm_source=ig_embed`}
            data-instgrm-version="14"
            style={{ background: "#fff", border: 0, borderRadius: 16, margin: 0, minWidth: 0, maxWidth: "100%", width: "100%", padding: 0, boxShadow: "0 1px 6px rgba(22,56,40,0.10)" }}
          >
            {/* 読みこむ前・読めないときに出すリンク（embed.js が投稿に置きかえる） */}
            <a href={url} target="_blank" rel="noopener noreferrer" className="flex h-[360px] items-center justify-center rounded-[16px] bg-[#f4f1e8] text-[13px] font-bold text-[#173f2c] underline">
              インスタで投稿を見る
            </a>
          </blockquote>
        </div>
      ))}
    </div>
  );
}
