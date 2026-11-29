-- ============================================================
-- 家事の重さ（分担の見える化に使う）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- ============================================================
--
-- ホームの「今月の分担」は、チェックした回数に家事の重さを掛けた点数で比べる。
-- ゴミ出しと風呂掃除が同じ1回だと、回数が同じでも負担が違うため。
--   1 = 軽い / 2 = 普通（既定）/ 3 = 重い
-- 設定の WEEKLY CHORES で家事ごとに変えられる。世帯で共有する値。

alter table public.routine_definitions
  add column if not exists weight smallint not null default 2;

alter table public.routine_definitions drop constraint if exists routine_definitions_weight_check;
alter table public.routine_definitions
  add constraint routine_definitions_weight_check check (weight between 1 and 3);

-- 確認: weight が1行返れば成功
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'routine_definitions' and column_name = 'weight';
