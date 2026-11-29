-- ============================================================
-- 家事の重さに「無」（0）を足す
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-11-29_chore_weight.sql のあとに）
-- ============================================================
--
-- 重さ 0 の家事は、ホームの「今月の分担」に数えない（精算のような、家事というより
-- 2人の手続きのための用事に使う）。

alter table public.routine_definitions drop constraint if exists routine_definitions_weight_check;
alter table public.routine_definitions
  add constraint routine_definitions_weight_check check (weight between 0 and 3);
