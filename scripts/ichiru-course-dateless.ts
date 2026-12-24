/**
 * いち瑠の教室ページ（代わりに掲載・A8）の初級コースを「日付なし」の書き方に切りかえる。
 * 1月生の始まる日が過ぎたら（2027年2月初め）一度だけ流す。曜日・時間・料金・人数はそのまま残す。
 *
 * 実行例:
 *   npx tsx --tsconfig tsconfig.json scripts/ichiru-course-dateless.ts            # 変わるところを見るだけ（デフォルト）
 *   npx tsx --tsconfig tsconfig.json scripts/ichiru-course-dateless.ts --apply    # 本番に書きこむ
 *
 * ※ .env.local に NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が必要です
 */

import { readFileSync } from "fs";
import { join } from "path";
import { createClient } from "@supabase/supabase-js";

try {
  const env = readFileSync(join(process.cwd(), ".env.local"), "utf-8");
  for (const line of env.split("\n")) {
    const i = line.indexOf("=");
    if (i > 0 && !line.startsWith("#")) process.env[line.slice(0, i).trim()] ??= line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
} catch {
  // 環境変数がすでにあれば読めなくてよい
}

const apply = process.argv.includes("--apply");
const NOTE = "季節ごとに新しいクラスが始まります。次のクラスの日程は、申し込みのページで確かめられます。";

/** 「〇年〇月から始まる…募集しています。」の行と「・始まる日：」の行を、日付なしの一文に置きかえる */
export function toDateless(description: string, asOf: string): string {
  return description
    .replace(/^\d{4}年\d{1,2}月から始まる[^\n]*募集しています。$/m, NOTE)
    .replace(/^・始まる日：[^\n]*\n/m, "")
    .replace(/※\d{4}年\d{1,2}月時点の情報です。/, `※${asOf}時点の情報です。`);
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error(".env.local に Supabase の URL とサービスキーがありません");
  const admin = createClient(url, key);

  const now = new Date();
  const asOf = `${now.getFullYear()}年${now.getMonth() + 1}月`;
  const { data, error } = await admin.from("stores").select("id,name,description").like("name", "いち瑠 %");
  if (error) throw error;

  let changed = 0;
  for (const s of (data ?? []) as { id: string; name: string; description: string | null }[]) {
    if (!s.description) continue;
    const next = toDateless(s.description, asOf);
    if (next === s.description) continue;
    changed += 1;
    const course = next.slice(next.indexOf("【初級コース】"), next.indexOf("【", next.indexOf("【初級コース】") + 1)).trim();
    console.log(`\n■ ${s.name}\n${course}`);
    if (apply) {
      const { error: e } = await admin.from("stores").update({ description: next }).eq("id", s.id);
      if (e) console.log(`  ！書きこみの失敗：${e.message}`);
    }
  }
  console.log(`\n${data?.length ?? 0}件のうち ${changed}件が変わります${apply ? "（書きこみました）" : "（見るだけ。書きこむときは --apply）"}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
