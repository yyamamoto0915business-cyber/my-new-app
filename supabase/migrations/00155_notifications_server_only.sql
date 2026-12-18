-- お知らせを作る関数を、サーバー（service_role）だけにする。
-- これまではログインした人ならだれでも、他人に好きな文面・リンク（javascript: も）のお知らせを送れた
-- （2026-12-18 に本番で、運営あてに javascript: のリンクのお知らせが送られていた）。
-- アプリは lib/db/notifications.ts の createNotification から service_role で呼ぶ。
REVOKE ALL ON FUNCTION public.create_notification_for_user(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification_for_user(uuid, text, text, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.create_notification_with_audience(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification_with_audience(uuid, text, text, text, text, text) TO service_role;

-- 送られていた試しのお知らせを消す
DELETE FROM public.notifications WHERE link ILIKE 'javascript:%';
