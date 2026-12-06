-- MachiGlyph: 自分の通知は自分で消せるようにする（通知がたまり続けないように）
-- 既読になって30日たった通知は、毎日の処理（/api/cron/event-reminders）が管理者の権限で消す。

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own" ON public.notifications
  FOR DELETE USING (user_id = auth.uid());
