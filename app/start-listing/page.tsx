import type { Metadata } from "next";
import { ListingStartPage } from "@/components/listing-start/ListingStartPage";

export const metadata: Metadata = {
  title: "掲載のはじめかた",
  description: "まちのイベント・お店・募集を載せるには。登録は無料、3つの手順ではじめられます。",
};

export default function Page() {
  return <ListingStartPage />;
}
