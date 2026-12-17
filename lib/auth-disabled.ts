/**
 * 開発用の「ログインなし」モードかどうか。
 * 本番（Vercel の production）では、AUTH_DISABLED が間違って設定されていても必ずオフにする。
 * （もし本番で有効になると、だれでも開発ユーザー／管理者としてログインできてしまうため）
 */
export function isAuthDisabled(): boolean {
  if (process.env.VERCEL_ENV === "production") return false;
  return (
    process.env.AUTH_DISABLED === "true" ||
    (process.env.NODE_ENV === "development" && process.env.AUTH_DISABLED !== "false")
  );
}
