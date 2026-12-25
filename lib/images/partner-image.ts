/**
 * 提携先（じゃらん 遊び・体験予約）の画像か。
 * 「画像の保存先：広告主側」なので、next/image の最適化（Vercel で縮めて保存する）を通さず、そのまま表示する。
 * next/image を使う所では unoptimized={isPartnerImageUrl(src)} を付ける。
 */
export function isPartnerImageUrl(url: string | null | undefined): boolean {
  return typeof url === "string" && url.startsWith("https://cdn.activityboard.jp/");
}
