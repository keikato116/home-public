-- ============================================================
-- 行事の種類に work（仕事）を足す
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-11-30_household_events.sql のあとに）
-- ============================================================

alter table public.household_events drop constraint if exists household_events_category_check;
alter table public.household_events
  add constraint household_events_category_check
  check (category in ('anniversary', 'event', 'shopping', 'house', 'work'));
