"use client";

import { useState } from "react";
import { Camera, Check, ChevronDown, Loader2, Search, Store } from "lucide-react";

type StoreRow = { id: string; name: string; address: string | null; status: string };
type Detail = { store: { id: string; name: string; address: string | null }; urls: string[] };

const API = "/api/admin/store-instagram-posts";
const MAX = 6;

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "読みこめませんでした");
  return json;
}

/**
 * 管理者画面：お店のページに埋めこむ、お店自身のインスタの投稿を選ぶ。
 * 写真はコピーしない。インスタ公式の埋めこみで投稿そのものを出すので、何回見られても無料。
 * 人の顔が大きく写っている投稿は選ばない。
 */
export function AdminStoreInstagramPosts() {
  const [open, setOpen] = useState(false);
  const [storeQ, setStoreQ] = useState("");
  const [stores, setStores] = useState<StoreRow[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [text, setText] = useState("");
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
      const j = await getJson<{ stores: StoreRow[] }>(`/api/admin/store-google-photos?stores=${encodeURIComponent(storeQ)}`);
      setStores(j.stores);
    });

  const openStore = (s: StoreRow) =>
    run(`store:${s.id}`, async () => {
      const j = await getJson<Detail>(`${API}?storeId=${s.id}`);
      setDetail(j);
      setText(j.urls.join("\n"));
    });

  const lines = text.split(/\s+/).map((l) => l.trim()).filter(Boolean);

  const save = () =>
    run("save", async () => {
      if (!detail) return;
      const j = await getJson<{ urls: string[] }>(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: detail.store.id, urls: lines }),
      });
      setText(j.urls.join("\n"));
      setDetail({ ...detail, urls: j.urls });
      setSaved(true);
    });

  return (
    <section className="rounded-[18px] border border-[#e6ebe5] bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 px-4 py-4 text-left" aria-expanded={open}>
        <Camera className="mt-0.5 size-5 shrink-0 text-[#c9a54e]" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-[#173f2c]">インスタの投稿を埋めこむ</span>
          <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#6b766e]">
            お店自身のインスタの投稿を、お店のページに出します。インスタ公式の埋めこみなので写真はコピーせず、何回見られても無料です。
          </span>
        </span>
        <ChevronDown className={`mt-1 size-4 shrink-0 text-[#8a968c] transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <div className="space-y-4 border-t border-[#eef1ec] px-4 py-4">
          <div className="flex gap-2">
            <input
              value={storeQ}
              onChange={(e) => setStoreQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && findStores()}
              placeholder="お店の名前"
              className="h-10 min-w-0 flex-1 rounded-[10px] border border-[#dfe4dc] px-3 text-[14px]"
            />
            <button type="button" onClick={findStores} disabled={!!busy} className="flex h-10 items-center gap-1.5 rounded-[10px] bg-[#173f2c] px-3 text-[13px] font-bold text-white disabled:opacity-50">
              {busy === "stores" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
              お店を探す
            </button>
          </div>

          {stores && !detail ? (
            stores.length === 0 ? (
              <p className="text-[13px] text-[#8a968c]">見つかりませんでした。</p>
            ) : (
              <ul className="divide-y divide-[#eef1ec] rounded-[12px] border border-[#eef1ec]">
                {stores.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => openStore(s)} disabled={!!busy} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[#f7f9f6]">
                      <Store className="size-4 shrink-0 text-[#8a968c]" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold text-[#173f2c]">{s.name}</span>
                        <span className="block truncate text-[12px] text-[#8a968c]">
                          {s.address ?? "住所なし"}・{s.status === "public" ? "公開中" : s.status === "draft" ? "下書き" : "非公開"}
                        </span>
                      </span>
                      {busy === `store:${s.id}` ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}

          {detail ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-[14px] font-bold text-[#173f2c]">{detail.store.name}</p>
                <button type="button" onClick={() => { setDetail(null); setText(""); }} className="text-[12.5px] font-bold text-[#6b766e] underline">
                  別のお店
                </button>
              </div>
              <label className="block">
                <span className="mb-1 block text-[12.5px] text-[#6b766e]">
                  投稿のリンクを1行に1つ（{MAX}件まで・上から順に出ます）。インスタで投稿の「…」→「リンクをコピー」。
                </span>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={5}
                  placeholder={"https://www.instagram.com/p/xxxxxxxx/\nhttps://www.instagram.com/reel/xxxxxxxx/"}
                  className="w-full rounded-[10px] border border-[#dfe4dc] px-3 py-2 font-mono text-[12.5px] leading-relaxed"
                />
              </label>
              {lines.length > MAX ? <p className="text-[12.5px] text-[#b4472f]">{MAX}件までにしてください（今{lines.length}件）。</p> : null}
              <button
                type="button"
                onClick={save}
                disabled={!!busy || lines.length > MAX}
                className="flex h-11 items-center gap-1.5 rounded-[12px] bg-[#173f2c] px-4 text-[14px] font-bold text-white disabled:opacity-50"
              >
                {busy === "save" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                {lines.length ? `この${lines.length}件を出す` : "インスタの投稿を出さない"}
              </button>
              {saved ? <p className="text-[12.5px] font-bold text-[#2f7a4d]">保存しました。お店のページに反映されます。</p> : null}
            </div>
          ) : null}

          {error ? <p className="text-[12.5px] font-bold text-[#b4472f]">{error}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
