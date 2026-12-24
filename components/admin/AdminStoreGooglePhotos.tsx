"use client";

/* eslint-disable @next/next/no-img-element -- Google の写真は毎回 Google から出す（next/image の最適化で保存しない） */
import { useState } from "react";
import { Check, ChevronDown, ExternalLink, Loader2, MapPin, Search, Store } from "lucide-react";

type StoreRow = { id: string; name: string; address: string | null; status: string };
type Place = { id: string; name: string; address: string };
type Candidate = { key: string; src: string; author: string; authorUrl: string | null; width: number; height: number };
type Detail = {
  enabled: boolean;
  store: { id: string; name: string; address: string | null; cover_image_url: string | null; gallery_images: string[] | null };
  placeId: string | null;
  picks: string[];
  mapsUrl: string | null;
  candidates: Candidate[];
};

const MAX = 10;
const API = "/api/admin/store-google-photos";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "読みこめませんでした");
  return json;
}

/**
 * 管理者画面：お店のページに出す Google マップの写真を選ぶ。
 * 写真は保存しない（Google の決まり）。選んだ写真の印だけを保存し、ページを開くたびに Google から出す。
 * 人が写っている写真・メニュー表・暗い写真は選ばない。
 */
export function AdminStoreGooglePhotos() {
  const [open, setOpen] = useState(false);
  const [storeQ, setStoreQ] = useState("");
  const [stores, setStores] = useState<StoreRow[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [placeQ, setPlaceQ] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [clearCover, setClearCover] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    setSaved(false);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "うまくいきませんでした");
    } finally {
      setBusy(null);
    }
  };

  const findStores = () =>
    run("stores", async () => {
      const j = await getJson<{ stores: StoreRow[] }>(`${API}?stores=${encodeURIComponent(storeQ)}`);
      setStores(j.stores);
    });

  const openStore = (s: StoreRow, placeId?: string) =>
    run(`store:${s.id}`, async () => {
      const j = await getJson<Detail>(`${API}?storeId=${s.id}${placeId ? `&placeId=${encodeURIComponent(placeId)}` : ""}`);
      setDetail(j);
      setPicks(j.picks);
      setPlaces(null);
      if (!placeId) setPlaceQ([s.name, (s.address ?? "").replace(/^(.{0,20}).*$/, "$1")].filter(Boolean).join(" "));
    });

  const findPlaces = () =>
    run("places", async () => {
      const j = await getJson<{ places: Place[] }>(`${API}?q=${encodeURIComponent(placeQ)}`);
      setPlaces(j.places);
    });

  const choosePlace = (p: Place) => {
    if (!detail) return;
    void openStore({ id: detail.store.id, name: detail.store.name, address: detail.store.address, status: "" }, p.id);
  };

  const toggle = (key: string) =>
    setPicks((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev.length < MAX ? [...prev, key] : prev));

  const save = () =>
    run("save", async () => {
      if (!detail) return;
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: detail.store.id, placeId: detail.placeId, picks, clearCover: clearCover && picks.length > 0 && Boolean(detail.store.cover_image_url) }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "保存できませんでした");
      setSaved(true);
      if (clearCover && picks.length > 0) setDetail({ ...detail, store: { ...detail.store, cover_image_url: null } });
    });

  const input = "h-10 min-w-0 flex-1 rounded-xl border border-[#dbe5dd] px-3 text-[14px] outline-none focus:border-[#b0913f]";
  const btn = "flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#173f2c] px-4 text-[13px] font-bold text-white disabled:opacity-50";

  return (
    <section className="rounded-2xl border border-[#e6ebe5] bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span>
          <span className="block text-[14px] font-bold text-[#163828]">Google マップの写真を選ぶ</span>
          <span className="block text-[12px] text-[#6b776f]">
            写真のないお店に、Google マップの写真を出します。写真は保存せず、出典（撮った人・Google Maps）を付けて毎回 Google から出します。人が写っている写真は選ばないでください。
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-[#6b776f] transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <div className="space-y-3 border-t border-[#eef1ee] px-4 pb-4 pt-3">
          {/* 1. お店を選ぶ */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void findStores();
            }}
            className="flex gap-2"
          >
            <input value={storeQ} onChange={(e) => setStoreQ(e.target.value)} placeholder="お店の名前（例：土工房）" className={input} />
            <button type="submit" disabled={busy !== null || !storeQ.trim()} className={btn}>
              {busy === "stores" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Store className="size-4" aria-hidden />}
              お店を探す
            </button>
          </form>
          {stores && !detail ? (
            <ul className="divide-y divide-[#eef1ee] rounded-xl border border-[#e6ebe5]">
              {stores.length === 0 ? <li className="px-3 py-2.5 text-[12.5px] text-[#6b776f]">見つかりませんでした</li> : null}
              {stores.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => void openStore(s)} disabled={busy !== null} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[#f7f9f6]">
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-bold text-[#163828]">{s.name}</span>
                      <span className="block truncate text-[11.5px] text-[#6b776f]">{s.address ?? "住所なし"}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-bold text-[#8a968c]">{s.status === "public" ? "公開中" : "下書き"}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {error ? <p className="rounded-xl bg-[#fdf0ef] px-3 py-2 text-[12.5px] text-[#a33a2f]">{error}</p> : null}

          {detail ? (
            <div className="space-y-3 rounded-xl border border-[#e6ebe5] bg-[#f9faf8] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#163828]">{detail.store.name}</p>
                  <p className="truncate text-[11.5px] text-[#6b776f]">{detail.store.address ?? ""}</p>
                </div>
                <button type="button" onClick={() => { setDetail(null); setPlaces(null); }} className="shrink-0 text-[12px] font-bold text-[#6b776f] underline">
                  別のお店
                </button>
              </div>

              {!detail.enabled ? (
                <p className="rounded-lg bg-[#fbf5e3] px-3 py-2 text-[12.5px] text-[#7a5f1c]">Google のキー（GOOGLE_PLACES_API_KEY）がまだ入っていないので、写真を探せません。</p>
              ) : (
                <>
                  {/* 2. Google マップの場所を選ぶ */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void findPlaces();
                    }}
                    className="flex gap-2"
                  >
                    <input value={placeQ} onChange={(e) => setPlaceQ(e.target.value)} placeholder="Google マップで探す名前と住所" className={input} />
                    <button type="submit" disabled={busy !== null || !placeQ.trim()} className={btn}>
                      {busy === "places" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
                      場所を探す
                    </button>
                  </form>
                  {places ? (
                    <ul className="divide-y divide-[#eef1ee] rounded-xl border border-[#e6ebe5] bg-white">
                      {places.length === 0 ? <li className="px-3 py-2.5 text-[12.5px] text-[#6b776f]">見つかりませんでした</li> : null}
                      {places.map((p) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => choosePlace(p)} disabled={busy !== null} className={`flex w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-[#f7f9f6] ${p.id === detail.placeId ? "bg-[#fffaf0]" : ""}`}>
                            <MapPin className="mt-0.5 size-4 shrink-0 text-[#b0913f]" aria-hidden />
                            <span className="min-w-0">
                              <span className="block truncate text-[13.5px] font-bold text-[#163828]">{p.name}</span>
                              <span className="block truncate text-[11.5px] text-[#6b776f]">{p.address}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {busy?.startsWith("store:") ? (
                    <p className="flex items-center gap-1.5 text-[12.5px] text-[#6b776f]">
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      写真を読みこんでいます…
                    </p>
                  ) : null}

                  {/* 3. 写真を選ぶ */}
                  {detail.placeId && detail.candidates.length > 0 ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-bold text-[#163828]">
                          出す写真を押して選ぶ（{picks.length}/{MAX}・押した順に並びます）
                        </p>
                        {detail.mapsUrl ? (
                          <a href={detail.mapsUrl} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 text-[12px] font-bold text-[#1f6a42] underline">
                            Google マップで見る
                            <ExternalLink className="size-3.5" aria-hidden />
                          </a>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-2 gap-2 tablet:grid-cols-4">
                        {detail.candidates.map((c) => {
                          const n = picks.indexOf(c.key);
                          return (
                            <button
                              key={c.key}
                              type="button"
                              onClick={() => toggle(c.key)}
                              aria-pressed={n >= 0}
                              className={`group relative aspect-[4/3] overflow-hidden rounded-xl border-2 bg-[#e6ebe5] ${n >= 0 ? "border-[#c9a54e]" : "border-transparent"}`}
                            >
                              <img src={c.src} alt="" className={`absolute inset-0 size-full object-cover ${n >= 0 ? "" : "opacity-85"}`} referrerPolicy="no-referrer" />
                              {n >= 0 ? (
                                <span className="absolute left-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-[#c9a54e] text-[12px] font-bold text-white">{n + 1}</span>
                              ) : null}
                              <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-2 py-1 text-left text-[10.5px] text-white">
                                写真：{c.author}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {detail.store.cover_image_url ? (
                        <label className="flex items-start gap-2 text-[12.5px] text-[#163828]">
                          <input type="checkbox" checked={clearCover} onChange={(e) => setClearCover(e.target.checked)} className="mt-0.5" />
                          <span>
                            今の表紙（文字だけの表紙など）を外して、選んだ1枚目を表紙にする
                            <span className="block text-[11.5px] text-[#6b776f]">外さないときは、今の表紙のあとに Google の写真が並びます。</span>
                          </span>
                        </label>
                      ) : null}
                    </>
                  ) : detail.placeId && !busy ? (
                    <p className="text-[12.5px] text-[#6b776f]">この場所には写真がありませんでした。</p>
                  ) : !detail.placeId ? (
                    <p className="text-[12.5px] text-[#6b776f]">まず Google マップの場所を探して選んでください。</p>
                  ) : null}

                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => void save()} disabled={busy !== null || !detail.placeId} className={btn}>
                      {busy === "save" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                      {picks.length === 0 ? "Google の写真を出さない" : `この${picks.length}枚を出す`}
                    </button>
                    {saved ? <span className="text-[12.5px] font-bold text-[#1f6a42]">保存しました。お店のページに出ています。</span> : null}
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
