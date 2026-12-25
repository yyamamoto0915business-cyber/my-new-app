/**
 * 運営が代わりに作った主催者ページか（付与の理由に「代わりに」と書いている）。
 * サーバーの画面（/admin/accounts）とブラウザの一覧（OrganizersTable）の両方で使うので、"use client" のファイルに置かない。
 */
export function isProxyOrganizer(o: { manualGrantReason: string | null }): boolean {
  return /代わりに/.test(o.manualGrantReason ?? "");
}
