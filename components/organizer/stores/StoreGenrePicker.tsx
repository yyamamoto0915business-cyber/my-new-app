"use client";

import { genreByKey, type StoreGenre, type StoreGenreKey } from "@/lib/stores/genres";

/**
 * ホームのどのタブに出すか（ジャンル）と、その中の種類を選ぶ。お店を作る画面と、紹介の編集画面で使う。
 * ジャンルを変えたら種類は外す（ほかのジャンルの種類は合わないので）。
 */
export function StoreGenrePicker({
  genres,
  genre,
  genreSub,
  onChange,
}: {
  genres: StoreGenre[];
  genre: StoreGenreKey | null;
  genreSub: string | null;
  onChange: (genre: StoreGenreKey | null, genreSub: string | null) => void;
}) {
  const picked = genre ? genreByKey(genre) : null;
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 min-[1200px]:grid-cols-3">
        {genres.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => onChange(g.key, genre === g.key ? genreSub : null)}
            aria-pressed={genre === g.key}
            className={
              genre === g.key
                ? "flex items-center gap-2 rounded-[14px] border-[1.5px] border-[#173f2c] bg-[#f3f7f4] p-2.5 text-left"
                : "flex items-center gap-2 rounded-[14px] border border-[#e6e2d6] bg-white p-2.5 text-left transition hover:border-[#d9bc6e]"
            }
          >
            <span className="text-[22px] leading-none" aria-hidden>
              {g.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-bold text-[#173f2c]">{g.label}</span>
              <span className="block truncate text-[10.5px] text-[#7a857e]">{g.hint}</span>
            </span>
          </button>
        ))}
      </div>
      {picked && picked.subs.length > 0 ? (
        <div className="mt-3">
          <span className="text-[12px] font-semibold text-[#3f5146]">
            種類<span className="ml-1 text-[10px] font-medium text-[#9aa29c]">任意・あてはまるものがあれば</span>
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {picked.subs.map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => onChange(picked.key, genreSub === x.key ? null : x.key)}
                aria-pressed={genreSub === x.key}
                className={
                  genreSub === x.key
                    ? "min-h-[34px] rounded-full border border-[#173f2c] bg-[#173f2c] px-3 text-[12.5px] font-bold text-[#f6ebc8]"
                    : "min-h-[34px] rounded-full border border-[#e6e2d6] bg-white px-3 text-[12.5px] font-semibold text-[#3f5146]"
                }
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {picked ? (
        <p className="mt-3 rounded-[12px] bg-[#f3f7f4] px-3 py-2 text-[12px] font-semibold text-[#2f6b4a]">
          ホームの「{picked.icon} {picked.label}
          {genreSub ? ` › ${picked.subs.find((x) => x.key === genreSub)?.label ?? ""}` : ""}」に出ます
        </p>
      ) : null}
    </div>
  );
}

/** 一覧や下見に出す短い言い方（例：🎨 ものづくり › 陶芸）。選んでいなければ null */
export function genreLabel(genre: StoreGenreKey | null | undefined, genreSub: string | null | undefined): string | null {
  const g = genre ? genreByKey(genre) : null;
  if (!g) return null;
  const sub = genreSub ? g.subs.find((x) => x.key === genreSub)?.label : null;
  return `${g.icon} ${g.label}${sub ? ` › ${sub}` : ""}`;
}
