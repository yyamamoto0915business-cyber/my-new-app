import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { isRepostedByMe, setCommunityPostRepost } from "@/lib/db/community-post-reposts";

type Params = { params: Promise<{ id: string }> };

/** 自分がこの投稿をリポストしているか */
export async function GET(_request: NextRequest, { params }: Params) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ reposted: false });
  const { id } = await params;
  return NextResponse.json(
    { reposted: await isRepostedByMe(user.id, id.trim()) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(_request: NextRequest, { params }: Params) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const { id } = await params;
  const result = await setCommunityPostRepost(id.trim(), user.id, user.name ?? "ユーザー", true);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const { id } = await params;
  const result = await setCommunityPostRepost(id.trim(), user.id, user.name ?? "ユーザー", false);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
}
