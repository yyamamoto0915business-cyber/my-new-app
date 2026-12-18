-- 全体のポイント（user_points）を、本人が直接書きかえられないようにする。
-- 00004 から「本人は自分の残高を作れる・書きかえられる」決まりのままだった（アプリからは使っていない）。
-- イベントのポイントは point_transactions と service_role だけの関数で扱っているので影響しない。
DROP POLICY IF EXISTS "user_points_update_own" ON public.user_points;
DROP POLICY IF EXISTS "user_points_insert" ON public.user_points;
