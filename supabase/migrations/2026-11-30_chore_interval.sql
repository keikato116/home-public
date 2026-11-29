-- ============================================================
-- 毎週の家事を「N週に1回」にできるようにする
-- Supabaseダッシュボード > SQL Editor で実行してください
-- ============================================================
--
-- interval_weeks … 何週に1回か（1 = 毎週。既定）
-- anchor_date    … その家事が出る日の1つ。ここから N 週ごとの同じ曜日に出る
-- どの週に出るかの計算はアプリ側（src/lib/routine.ts）。

alter table public.routine_definitions
  add column if not exists interval_weeks smallint not null default 1,
  add column if not exists anchor_date date;

alter table public.routine_definitions drop constraint if exists routine_definitions_interval_check;
alter table public.routine_definitions
  add constraint routine_definitions_interval_check check (interval_weeks between 1 and 8);

-- 確認: 2行返れば成功
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'routine_definitions'
  and column_name in ('interval_weeks', 'anchor_date');
