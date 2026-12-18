import { NextRequest, NextResponse } from "next/server";
import { getDeveloperAdminContext } from "@/lib/admin-auth";
import {
  getStoryById,
  updateStory,
  publishStory,
} from "@/lib/stories-store";
import type { StoryBlock } from "@/lib/story-types";

type Params = Promise<{ id: string }>;

export async function GET(
  _request: NextRequest,
  { params }: { params: Params }
) {
  const { id } = await params;
  const story = getStoryById(id);
  if (!story) {
    return NextResponse.json({ error: "ストーリーが見つかりません" }, { status: 404 });
  }
  return NextResponse.json(story);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Params }
) {
  // 見本のデータ（サーバーのメモリ）を書きかえるので、運営だけ（だれでも公開ページを書きかえられないように）
  if (!(await getDeveloperAdminContext())) {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }
  const { id } = await params;
  const story = getStoryById(id);
  if (!story) {
    return NextResponse.json({ error: "ストーリーが見つかりません" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const { action, title, lead, coverImageUrl, tags, blocks, status } = body;

    if (action === "publish") {
      const updated = publishStory(id);
      return NextResponse.json(updated);
    }

    const updates: Parameters<typeof updateStory>[1] = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (lead !== undefined) updates.lead = String(lead).trim().slice(0, 140);
    if (coverImageUrl !== undefined) updates.coverImageUrl = String(coverImageUrl).trim();
    if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags.map(String).slice(0, 10) : [];
    if (blocks !== undefined) updates.blocks = blocks as StoryBlock[];
    if (status !== undefined)
      updates.status = status === "published" ? "published" : "draft";

    const updated = updateStory(id, updates);
    return NextResponse.json(updated);
  } catch (e) {
    console.error("stories PATCH", e);
    return NextResponse.json(
      { error: "更新に失敗しました" },
      { status: 500 }
    );
  }
}
