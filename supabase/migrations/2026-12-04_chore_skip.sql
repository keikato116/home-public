-- ============================================================
-- 毎週・毎月の家事を「今回だけスキップ」できるようにする
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-11-29_chore_events.sql のあとに）
-- ============================================================
--
-- ホームの × で、その回だけ飛ばす（設定の登録は残る。次の回はいつもどおり出る）。
-- 記録はチェックと同じ表（routine_completions）に「skipped = true」で入れる。
-- その回は済んだ扱いになるので、持ち越し（赤字）にもならない。今月の分担には数えない（アプリ側）。
-- 戻すときはチェックを外すのと同じで、その行を消す。

-- スキップの印。今までの記録はすべて false（スキップではない）
alter table public.routine_completions
  add column if not exists skipped boolean not null default false;

-- 家事の操作ログに「スキップした」「スキップを戻した」を足す
alter table public.chore_events drop constraint if exists chore_events_action_check;
alter table public.chore_events add constraint chore_events_action_check
  check (action in ('checked', 'unchecked', 'deleted', 'skipped', 'unskipped'));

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
      hid := new.household_id; def_id := new.definition_id;
      act := case when new.skipped then 'skipped' else 'checked' end;
      day := new.completed_on;
    else
      hid := old.household_id; def_id := old.definition_id;
      act := case when old.skipped then 'unskipped' else 'unchecked' end;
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

-- 確認: スキップの数（最初は 0）
select count(*) from public.routine_completions where skipped;
