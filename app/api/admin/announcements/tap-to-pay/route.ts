import { NextRequest, NextResponse } from "next/server";
import { requireDeveloperAdmin } from "@/lib/auth/admin";
import { previewTapToPayLaunch, sendTapToPayLaunch } from "@/lib/announcements/tap-to-pay-launch";

export const maxDuration = 300;

async function guard() {
  const auth = await requireDeveloperAdmin();
  if (auth.ok) return null;
  return NextResponse.json({ error: auth.status === 401 ? "ログインが必要です" : "開発者権限が必要です" }, { status: auth.status });
}

/** 送る前の確認：宛先の人数・もう届いた人数・メールの宛先（BCC 用） */
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    return NextResponse.json(await previewTapToPayLaunch());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "読めませんでした" }, { status: 500 });
  }
}

/** 送る：主催者向けのベル＋プッシュ。まだ受け取っていない人だけ */
export async function POST(req: NextRequest) {
  const denied = await guard();
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm !== "SEND") return NextResponse.json({ error: "confirm: \"SEND\" が必要です" }, { status: 400 });
  try {
    return NextResponse.json(await sendTapToPayLaunch());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "送れませんでした" }, { status: 500 });
  }
}
