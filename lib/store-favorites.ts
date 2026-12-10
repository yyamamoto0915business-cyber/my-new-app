"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * お店のお気に入り（この端末に保存）。
 * まちの情報の保存（bookmark-storage）と同じく、ログインなしでも使える。
 */
const KEY = "mg_store_favs";
const MAX_ITEMS = 100;
const EVENT_NAME = "mg-store-favs-change";

function read(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const arr = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX_ITEMS)));
  } catch {
    /* 容量いっぱいなどは黙って捨てる */
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

/** 新しく入れた順（先頭が最新） */
export function getFavoriteStoreIds(): string[] {
  return read();
}

export function setStoreFavorite(storeId: string, on: boolean) {
  const rest = read().filter((id) => id !== storeId);
  write(on ? [storeId, ...rest] : rest);
}

/** お店のページのハート用 */
export function useStoreFavorite(storeId: string) {
  const [fav, setFav] = useState(false);

  useEffect(() => {
    const sync = () => setFav(read().includes(storeId));
    sync();
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, [storeId]);

  const toggle = useCallback(() => {
    const next = !read().includes(storeId);
    setStoreFavorite(storeId, next);
    setFav(next);
  }, [storeId]);

  return { fav, toggle };
}
