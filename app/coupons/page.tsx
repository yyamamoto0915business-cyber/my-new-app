import type { Metadata } from "next";
import { MyCouponsClient } from "@/components/coupons/MyCouponsClient";

export const metadata: Metadata = {
  title: "クーポン | MachiGlyph",
  description: "お店で受け取ったクーポンをまとめて見られます。",
};

export default function CouponsPage() {
  return <MyCouponsClient />;
}
