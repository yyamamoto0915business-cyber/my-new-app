"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2, Search, Star } from "lucide-react";

type Hotel = {
  hotelNo: string;
  name: string;
  bookingUrl: string;
  special: string | null;
  address: string | null;
  postalCode: string | null;
  phone: string | null;
  access: string | null;
  imageUrl: string | null;
  roomImageUrl: string | null;
  minCharge: number | null;
  reviewAverage: number | null;
  reviewCount: number | null;
};

type Result = { hotelNo: string; name: string; ok: boolean; organizerId?: string; storeId?: string; error?: string };

const MAX = 10;

/** 管理者画面：楽天トラベルの宿から「代わりに掲載」のお店ページを下書きで作る */
export function AdminRakutenHotelImport() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [hotels, setHotels] = useState<Hotel[] | null>(null);
  const [imported, setImported] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Map<string, Hotel>>(new Map());
  const [busy, setBusy] = useState<"search" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const search = async (p = 1) => {
    if (busy) return;
    setBusy("search");
    setError(null);
    try {
      const res = await fetch(`/api/admin/rakuten-hotels?q=${encodeURIComponent(q)}&page=${p}`, { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as {
        hotels?: Hotel[];
        imported?: string[];
        page?: number;
        pageCount?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "探せませんでした");
      setHotels(json.hotels ?? []);
      setImported((prev) => new Set([...prev, ...(json.imported ?? [])]));
      setPage(json.page ?? p);
      setPageCount(json.pageCount ?? 0);
      setTotal(json.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "探せませんでした");
    } finally {
      setBusy(null);
    }
  };

  const toggle = (h: Hotel) => {
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(h.hotelNo)) next.delete(h.hotelNo);
      else if (next.size < MAX) next.set(h.hotelNo, h);
      return next;
    });
  };

  const create = async () => {
    if (busy || picked.size === 0) return;
    setBusy("import");
    setError(null);
    try {
      const res = await fetch("/api/admin/rakuten-hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hotels: [...picked.values()] }),
      });
      const json = (await res.json().catch(() => ({}))) as { results?: Result[]; error?: string };
      if (!res.ok) throw new Error(json.error ?? "作れませんでした");
      const list = json.results ?? [];
      setResults(list);
      setImported((prev) => new Set([...prev, ...list.filter((r) => r.organizerId).map((r) => r.hotelNo)]));
      setPicked(new Map());
      window.dispatchEvent(new Event("proxy-organizers:reload"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "作れませんでした");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-2xl border border-[#e6ebe5] bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span>
          <span className="block text-[14px] font-bold text-[#163828]">楽天トラベルから作る</span>
          <span className="block text-[12px] text-[#6b776f]">地域名で宿を探し、選んだ宿をお店ページ（下書き）にします。予約リンクは楽天アフィリエイトのリンクになり、公開すると PR が付きます。</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-[#6b776f] transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <div className="border-t border-[#eef1ee] px-4 pb-4 pt-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void search(1);
            }}
            className="flex gap-2"
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="例：島原 温泉、雲仙、熱海"
              className="h-10 min-w-0 flex-1 rounded-xl border border-[#dbe5dd] px-3 text-[14px] outline-none focus:border-[#b0913f]"
            />
            <button type="submit" disabled={busy !== null || q.trim().length < 2} className="flex h-10 items-center gap-1.5 rounded-xl bg-[#173f2c] px-4 text-[13px] font-bold text-white disabled:opacity-50">
              {busy === "search" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
              探す
            </button>
          </form>

          {error ? <p className="mt-3 rounded-xl bg-[#fdf0ef] px-3 py-2 text-[12.5px] text-[#a33a2f]">{error}</p> : null}

          {results ? (
            <div className="mt-3 rounded-xl border border-[#e6ebe5] bg-[#f7f9f6] px-3 py-2.5 text-[12.5px]">
              <p className="font-bold text-[#163828]">作った結果（下の一覧に出ています。紹介文を直してから公開してください）</p>
              <ul className="mt-1 space-y-0.5">
                {results.map((r) => (
                  <li key={r.hotelNo} className={r.storeId ? "text-[#1f6a42]" : "text-[#a33a2f]"}>
                    {r.storeId ? "✓" : "×"} {r.name}
                    {r.error ? `（${r.error}）` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {hotels ? (
            <>
              <p className="mt-3 text-[12px] text-[#6b776f]">
                {total} 件中 {hotels.length} 件（{page}/{Math.max(1, pageCount)} ページ）・一度に {MAX} 件まで選べます
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {hotels.map((h) => {
                  const done = imported.has(h.hotelNo);
                  const on = picked.has(h.hotelNo);
                  return (
                    <li key={h.hotelNo}>
                      <button
                        type="button"
                        disabled={done}
                        onClick={() => toggle(h)}
                        className={`flex w-full gap-3 rounded-xl border p-2 text-left transition ${on ? "border-[#b0913f] bg-[#fbf5e3]" : "border-[#e6ebe5] bg-white"} ${done ? "opacity-50" : ""}`}
                      >
                        <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-[#eef1ee]">
                          {/* 楽天の画像は楽天の URL のまま出す（規約） */}
                          {h.imageUrl ? <img src={h.imageUrl} alt="" className="size-full object-cover" /> : null}
                          {on ? (
                            <span className="absolute inset-0 flex items-center justify-center bg-[#173f2c]/55">
                              <Check className="size-6 text-white" aria-hidden />
                            </span>
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-bold text-[#163828]">{h.name}</span>
                          <span className="block truncate text-[11.5px] text-[#6b776f]">{h.address ?? ""}</span>
                          <span className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#4f6157]">
                            {h.reviewAverage ? (
                              <span className="inline-flex items-center gap-0.5">
                                <Star className="size-3 fill-[#e6c872] text-[#e6c872]" aria-hidden />
                                {h.reviewAverage.toFixed(1)}
                                {h.reviewCount ? `（${h.reviewCount}）` : ""}
                              </span>
                            ) : null}
                            {h.minCharge ? <span>¥{h.minCharge.toLocaleString()}〜</span> : null}
                            {done ? <span className="font-bold text-[#1f6a42]">作成済み</span> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {pageCount > 1 ? (
                  <>
                    <button type="button" disabled={busy !== null || page <= 1} onClick={() => void search(page - 1)} className="h-9 rounded-xl border border-[#dbe5dd] px-3 text-[12.5px] font-bold text-[#173f2c] disabled:opacity-40">
                      前へ
                    </button>
                    <button type="button" disabled={busy !== null || page >= pageCount} onClick={() => void search(page + 1)} className="h-9 rounded-xl border border-[#dbe5dd] px-3 text-[12.5px] font-bold text-[#173f2c] disabled:opacity-40">
                      次へ
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  disabled={busy !== null || picked.size === 0}
                  onClick={() => void create()}
                  className="ml-auto flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#f6e3a3] to-[#e6c872] px-4 text-[13px] font-bold text-[#3b2f0b] disabled:opacity-50"
                >
                  {busy === "import" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  選んだ {picked.size} 件を下書きで作る
                </button>
              </div>
            </>
          ) : null}
          <p className="mt-3 text-[11px] text-[#9aa49d]">
            <a href="https://developers.rakuten.com/" target="_blank" rel="noopener noreferrer" className="underline">Supported by Rakuten Developers</a>
          </p>
        </div>
      ) : null}
    </section>
  );
}
