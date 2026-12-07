/** 参加者が遊ぶ画面 `/play` と `/play/spot`。 */
export function isPlayRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/play" || pathname.startsWith("/play/");
}

/** お客様が1つのことだけをする画面（レジのスマホ払い・領収書・支払いのあとアプリへ戻す）。上の帯・下のメニューを出さない */
export function isStandaloneRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith("/pay/") || pathname.startsWith("/receipt/") || pathname === "/checkout/return";
}
