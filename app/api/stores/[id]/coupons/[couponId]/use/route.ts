import { NextRequest, NextResponse } from "next/server";
import { requirePublicCoupon } from "@/lib/stores/coupon-public-api";
import { redeemStoreCouponBySelf } from "@/lib/stores/coupons";
import { notifyOrganizerTeam } from "@/lib/organizer/notify-team";

type Params = { params: Promise<{ id: string; couponId: string }> };

/** POST：お客さんが自分で使う（お店が「自分で使える」にしているときだけ） */
export async function POST(_req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requirePublicCoupon(id, couponId);
  if (!auth.ok) return auth.response;
  try {
    const result = await redeemStoreCouponBySelf(auth.admin, auth.coupon!, auth.user.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    // お店に人がいなくても気づけるように、お店（持ち主とチーム）のベルに知らせる。届かなくても使うのは止めない
    try {
      const { data: store } = await auth.admin.from("stores").select("organizer_id, name, kind").eq("id", id).maybeSingle();
      const s = store as { organizer_id?: string | null; name?: string | null; kind?: string | null } | null;
      if (s?.organizer_id) {
        const when = new Date(result.claim.usedAt ?? Date.now()).toLocaleString("ja-JP", {
          timeZone: "Asia/Tokyo",
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
        const base = s.kind === "kitchen_car" ? "/organizer/kitchen-cars" : "/organizer/stores";
        await notifyOrganizerTeam(s.organizer_id, {
          title: `${result.claim.nickname}さんがクーポン「${auth.coupon!.title}」を使いました`,
          body: `${s.name ?? "お店"}・${when}・コード ${result.claim.code}`,
          link: `${base}/${id}?tab=coupon&coupon=${couponId}`,
          excludeUserId: auth.user.id,
        });
      }
    } catch (e) {
      console.error("store coupon use notify:", e);
    }
    return NextResponse.json({ claim: result.claim });
  } catch (e) {
    console.error("store coupon use:", e);
    return NextResponse.json({ error: "使えませんでした" }, { status: 500 });
  }
}
