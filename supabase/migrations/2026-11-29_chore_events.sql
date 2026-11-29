-- ============================================================
-- 家事のチェックを、だれが付けた・外した・消したかを記録する（画面には出さない）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- ============================================================
--
-- routine_completions は「今日やった」の行で、チェックを外すと行ごと消える。
-- だから「だれが外したか」はどこにも残らない。家事そのもの（routine_definitions）を
-- × で消したときも同じ。
--
-- そこで DB の側で、チェックを付けた・外した・家事を消したときに、その操作をした人
-- （auth.uid()）を chore_events に書く。アプリのコードは変えないので、古いアプリからの
-- 操作も含めて全部残る。
--
--   ・アプリからは読めない・書けない（ポリシー無し）。見るときは SQL Editor で（下の例）
--   ・世帯を消すと一緒に消える。180日より古い記録は、書くたびにその世帯の分を消す
--   ・サーバー（service_role）が消したとき（退会の片付けなど）は actor_id が空になる

create table if not exists public.chore_events (
  id            bigint generated always as identity primary key,
  household_id  uuid not null references public.households(id) on delete cascade,
  -- 家事を消したあとも記録は残したいので、外部キーにはしない
  definition_id uuid not null,
  label         text,
  action        text not null check (action in ('checked', 'unchecked', 'deleted')),
  -- 操作した人
  actor_id      uuid references auth.users(id) on delete set null,
  -- チェックの対象の日（付けた・外した日ではなく、どの日の分か）
  for_date      date,
  -- 外したとき: もともとチェックを付けていた人
  completed_by  uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists chore_events_household_idx on public.chore_events (household_id, created_at desc);

alter table public.chore_events enable row level security;
revoke all on public.chore_events from anon, authenticated;

create or replace function public.log_chore_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  def_id uuid;
  def_label text;
  act text;
  day date;
  prev_by uuid;
begin
  if tg_table_name = 'routine_completions' then
    if tg_op = 'INSERT' then
      hid := new.household_id; def_id := new.definition_id; act := 'checked';
      day := new.completed_on;
    else
      hid := old.household_id; def_id := old.definition_id; act := 'unchecked';
      day := old.completed_on; prev_by := old.completed_by;
    end if;
    select label into def_label from public.routine_definitions where id = def_id;
    -- 家事ごと消したときの、道連れで消えた完了の行は記録しない（'deleted' が1行残る）
    if tg_op = 'DELETE' and def_label is null then
      return null;
    end if;
  else
    hid := old.household_id; def_id := old.id; act := 'deleted'; def_label := old.label;
  end if;

  -- 世帯ごと消しているところなら記録しない（消えた世帯を指す行は書けない）
  if not exists (select 1 from public.households where id = hid) then
    return null;
  end if;

  insert into public.chore_events (household_id, definition_id, label, action, actor_id, for_date, completed_by)
  values (
    hid, def_id, def_label, act,
    -- 退会などで消えたばかりの人を指さないように
    (select id from auth.users where id = auth.uid()),
    day,
    (select id from auth.users where id = prev_by)
  );

  delete from public.chore_events
   where household_id = hid and created_at < now() - interval '180 days';
  return null;
end;
$$;

revoke all on function public.log_chore_event() from public, anon, authenticated;

drop trigger if exists log_chore_completion on public.routine_completions;
create trigger log_chore_completion
  after insert or delete on public.routine_completions
  for each row execute function public.log_chore_event();

drop trigger if exists log_chore_deletion on public.routine_definitions;
create trigger log_chore_deletion
  after delete on public.routine_definitions
  for each row execute function public.log_chore_event();

-- 見るとき（新しい順に50件。名前つき）:
--
--   select e.created_at at time zone 'Asia/Tokyo' as 時刻,
--          coalesce(p.display_name, '（不明）') as だれが,
--          case e.action when 'checked' then 'チェックした'
--                        when 'unchecked' then 'チェックを外した'
--                        else '家事を消した' end as 操作,
--          e.label as 家事,
--          e.for_date as 対象の日,
--          q.display_name as 付けていた人
--     from public.chore_events e
--     left join public.member_profiles p on p.user_id = e.actor_id and p.household_id = e.household_id
--     left join public.member_profiles q on q.user_id = e.completed_by and q.household_id = e.household_id
--    order by e.created_at desc
--    limit 50;
