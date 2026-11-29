-- ============================================================
-- 行事（カレンダータブの year）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- ============================================================
--
-- Google の予定とは別に、2人で共有する行事（記念日・ライブ・ブラックフライデー・大掃除など）を
-- 時間順の一覧で持つ。日にちが決まっていないものが多いので、日付の「決まり具合」を持たせる:
--
--   precision = 'date'  … その日（start_date）
--               'range' … 期間（start_date 〜 end_date）
--               'part'  … その月の上旬・中旬・下旬（start_date はその月の1日、part = 1/2/3）
--               'month' … その月のどこか（start_date はその月の1日）
--               'tbd'   … 未定（日付なし）
--
-- yearly = true なら毎年くり返す（過ぎたら来年の同じ時期として一覧に出る。計算はアプリ側）。
-- status は maybe（候補）/ confirmed（決定）。
-- 世帯で共有し、ほかの表と同じく書き込みは有料（household_entitled()）。

create table if not exists public.household_events (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 60),
  category     text not null check (category in ('anniversary', 'event', 'shopping', 'house', 'work')),
  status       text not null default 'confirmed' check (status in ('maybe', 'confirmed')),
  precision    text not null check (precision in ('date', 'range', 'part', 'month', 'tbd')),
  start_date   date,
  end_date     date,
  part         smallint check (part between 1 and 3),
  yearly       boolean not null default false,
  url          text check (url is null or url ~* '^https?://'),
  memo         text check (memo is null or char_length(memo) <= 500),
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- 決まり具合ごとに、要る日付がそろっていること
  constraint household_events_dates check (
    case precision
      when 'date'  then start_date is not null and end_date is null and part is null
      when 'range' then start_date is not null and end_date is not null and end_date >= start_date and part is null
      when 'part'  then start_date is not null and extract(day from start_date) = 1 and end_date is null and part is not null
      when 'month' then start_date is not null and extract(day from start_date) = 1 and end_date is null and part is null
      when 'tbd'   then start_date is null and end_date is null and part is null
    end
  )
);

create index if not exists household_events_household_idx on public.household_events (household_id);

alter table public.household_events enable row level security;

drop policy if exists "members can manage household events" on public.household_events;
create policy "members can manage household events" on public.household_events
  for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- 有料の機能（ほかの表と同じ。読む・消すは絞らない）
drop policy if exists "premium required to insert household_events" on public.household_events;
create policy "premium required to insert household_events" on public.household_events
  as restrictive for insert with check (public.household_entitled());
drop policy if exists "premium required to update household_events" on public.household_events;
create policy "premium required to update household_events" on public.household_events
  as restrictive for update using (public.household_entitled());

revoke all on public.household_events from anon;
grant select, insert, update, delete on public.household_events to authenticated;

-- 確認: 0 が返れば成功（表ができていて、まだ行が無い）
select count(*) from public.household_events;
