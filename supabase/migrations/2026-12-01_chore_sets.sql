-- ============================================================
-- 家事のセット（ホームの「+ add」でまとめて足す）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-12-01_room_hidden_periods.sql のあとに）
-- ============================================================
--
-- 例: 「自炊」= 買い出し・調理・片付け（食洗機）。ホームの CHORES の「+ add」でセットを押すと、
-- 中の家事がその日の一度きりの家事としてまとめて入る。
-- 世帯で共有する。中の家事は [{"label": "...", "weight": 0..3}] の形で持つ。
-- 部屋の決まりに合わせて、相手が抜けたら2人の期間に作ったセットは見えなくなる。

create table if not exists public.chore_sets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 20),
  items        jsonb not null default '[]'::jsonb
               check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  position     integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists chore_sets_household_idx on public.chore_sets (household_id);

alter table public.chore_sets enable row level security;

drop policy if exists "members can manage chore sets" on public.chore_sets;
create policy "members can manage chore sets" on public.chore_sets
  for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- 有料の機能（ほかの表と同じ。読む・消すは絞らない）
drop policy if exists "premium required to insert chore_sets" on public.chore_sets;
create policy "premium required to insert chore_sets" on public.chore_sets
  as restrictive for insert with check (public.household_entitled());
drop policy if exists "premium required to update chore_sets" on public.chore_sets;
create policy "premium required to update chore_sets" on public.chore_sets
  as restrictive for update using (public.household_entitled());

-- 部屋の決まり（2026-12-01_room_hidden_periods.sql）
drop policy if exists "room scope" on public.chore_sets;
create policy "room scope" on public.chore_sets as restrictive for select
  using (not public.room_hidden(household_id, created_at));

revoke all on public.chore_sets from anon;
grant select, insert, update, delete on public.chore_sets to authenticated;

-- 確認: 0 が返れば成功
select count(*) from public.chore_sets;
