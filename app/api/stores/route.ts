import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listPublicStores, listPublicStoresByIds } from "@/lib/db/stores";
import { listMemoryPublicStores } from "@/lib/stores/memory-store";

/** GET: 公開中の店舗一覧（まち情報ハブ） */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 100);

  const idsParam = searchParams.get("ids");
  const ids = idsParam ? idsParam.split(",").filter(Boolean) : null;

  const supabase = await createClient();
  if (supabase) {
    try {
      if (ids) return NextResponse.json(await listPublicStoresByIds(supabase, ids));
      const list = await listPublicStores(supabase, { limit });
      return NextResponse.json(list);
    } catch (e) {
      console.error("stores GET:", e);
      return NextResponse.json([], { status: 500 });
    }
  }

  const memory = listMemoryPublicStores(ids ? 100 : limit);
  return NextResponse.json(ids ? memory.filter((s) => ids.includes(s.id)) : memory);
}
