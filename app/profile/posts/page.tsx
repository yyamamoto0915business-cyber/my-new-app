import { redirect } from "next/navigation";

/**
 * マイアルバムはマイページ（/profile）の中に入れた（2026-12-10）。
 * 前のリンク（アルバムの招待 ?join=・アルバム ?album=・下書き ?view=drafts など）は、
 * 続きの部分をそのまま付けてマイページへ移す。
 */
export default async function MyPostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string") qs.set(k, v);
    else if (Array.isArray(v)) v.forEach((x) => qs.append(k, x));
  }
  const q = qs.toString();
  redirect(q ? `/profile?${q}` : "/profile");
}
