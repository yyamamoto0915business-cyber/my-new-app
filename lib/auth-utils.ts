/**
 * 認証関連ユーティリティ
 */

/** 認証必須のパスかどうか */
function isAuthRequiredPath(path: string): boolean {
  if (path === "/profile" || path.startsWith("/profile/")) return true;
  // 主催者の画面（/organizer/…）だけ。公開の主催者ページ（/organizers/…）は誰でも見られる
  if (path === "/organizer" || path.startsWith("/organizer/")) return true;
  if (path.startsWith("/event-requests")) return true;
  if (path.startsWith("/dm")) return true;
  if (path === "/points" || path.startsWith("/points/")) return true;
  if (path === "/report/new") return true;
  if (path === "/notifications" || path.startsWith("/notifications/")) {
    // 見た目確認用プレビューはログイン不要
    if (path.startsWith("/notifications/preview")) return false;
    return true;
  }
  // /pass はページ側で判断する（ゲストには会場の受付だけ出し、パスを開くときはログインへ）
  if (path.startsWith("/pass/")) {
    // 見た目確認用デモ・プレビューはログイン不要
    if (path.startsWith("/pass/demo")) return false;
    return true;
  }
  // /events/[id]/chat などのチャットページ
  if (/^\/events\/[^/]+\/chat(\/|$)/.test(path)) return true;
  return false;
}

/**
 * 指定パスが認証必須かどうか
 */
export function requiresAuth(path: string): boolean {
  return isAuthRequiredPath(path);
}

/**
 * ログイン誘導URLを生成（next パラメータで戻り先を保持）
 */
export function getLoginUrl(returnTo?: string): string {
  if (!returnTo || returnTo === "/auth" || returnTo.startsWith("/auth")) {
    return "/auth";
  }
  return `/auth?next=${encodeURIComponent(returnTo)}`;
}
