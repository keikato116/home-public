-- ============================================================
-- 部屋の区切り方を変える: 「前の相手と2人でいた期間」を、相手が抜けた時点で見えなくする
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-11-30_household_events.sql と 2026-10-21_room_pauses.sql のあとに）
-- ============================================================
--
-- これまで: メンバーが入る・抜けるたびに部屋が変わり、割り勘と共有の買い物だけ
--           「今の部屋が始まってから」の行を見せていた（2026-09-11_pairing_scope.sql）。
--           相手を招待した瞬間に、1人で入れていた分も見えなくなっていた。
--
-- これから:
--   ・2人の世帯で相手が抜けたら、その2人でいた期間（部屋の開始〜抜けた時刻）を
--     household_hidden_periods に記録する。その期間に作られた共有の行は見えなくなる。
--   ・1人でいた期間に作ったもの（招待する前・相手が抜けたあと）は見えたまま。新しい相手にも引き継ぐ。
--   ・自分専用のもの（自分の PERSONAL の家事・自分だけの買い物メモ・自分で入れた予定・
--     自分のチェックの記録）は、2人の期間に作ったものでも見えたまま。
--   ・1つの値だけの設定（割り勘の比率・締め日、カレンダーの設定）は、相手が抜けたら
--     控えてから消す（初期値に戻る）。
--   ・課金切れで抜けた人（room_pauses に控えがある人）が戻ってきたら、その期間の記録を消して
--     全部元どおり見えるようにし、設定も2人のときの値に戻す（1人で変えていても2人の値を優先）。
--     ほかの人が間に入っていたら room_pauses の控えが消えているので、戻さない。
--
-- 対象: 家事（一覧・チェック）・やること・献立・アプリで入れた予定・year の行事・
--       割り勘（記録・サブスク・カード請求・固定費の項目と金額）・共有の買い物。
-- 対象外: レシピ（持ち主のもの）・レシピの分類（だれが作った分類でも引き継ぐ）・表示名など。

-- ------------------------------------------------------------
-- 1. 見えなくする期間
-- ------------------------------------------------------------
create table if not exists public.household_hidden_periods (
  id                 bigint generated always as identity primary key,
  household_id       uuid not null references public.households(id) on delete cascade,
  -- 抜けた相手。アカウント削除で抜けた場合もあるので外部キーにしない
  partner_id         uuid not null,
  started_at         timestamptz not null,
  ended_at           timestamptz not null,
  -- 抜けた時点の設定の控え（課金切れで戻ったときに戻す）。行が無かったら null
  split_settings     jsonb,
  calendar_settings  jsonb,
  created_at         timestamptz not null default now()
);
create index if not exists household_hidden_periods_household_idx
  on public.household_hidden_periods (household_id);

-- アプリからは触らない（ポリシー無し）
alter table public.household_hidden_periods enable row level security;
revoke all on public.household_hidden_periods from anon, authenticated;

-- その時刻が、その世帯の「見えなくする期間」に入っているか
create or replace function public.room_hidden(p_household uuid, p_at timestamptz)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select p_at is not null and exists (
    select 1 from public.household_hidden_periods p
     where p.household_id = p_household
       and p_at >= p.started_at
       and p_at <  p.ended_at
  );
$$;
revoke all on function public.room_hidden(uuid, timestamptz) from public, anon;
grant execute on function public.room_hidden(uuid, timestamptz) to authenticated;

-- ------------------------------------------------------------
-- 2. 相手が抜けたら期間を記録し、1つの値だけの設定を控えて消す
-- ------------------------------------------------------------
-- before delete なので、部屋の開始時刻（pairing_started_at）はまだ書き換わっていない
-- （書き換えるのは after トリガーの bump_pairing_started_at）。
create or replace function public.record_hidden_period()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  h record;
  members integer;
begin
  select id, pairing_started_at into h from public.households where id = old.household_id;
  -- 世帯ごと消しているところ（解散）なら何もしない
  if h.id is null then
    return old;
  end if;
  select count(*) into members from public.household_members where household_id = old.household_id;
  -- 2人の世帯から1人抜けるときだけ
  if members <> 2 then
    return old;
  end if;

  insert into public.household_hidden_periods
    (household_id, partner_id, started_at, ended_at, split_settings, calendar_settings)
  values (
    old.household_id, old.user_id, h.pairing_started_at, now(),
    (select to_jsonb(s) from public.split_settings s where s.household_id = old.household_id),
    (select to_jsonb(c) from public.calendar_settings c where c.household_id = old.household_id)
  );

  delete from public.split_settings where household_id = old.household_id;
  delete from public.calendar_settings where household_id = old.household_id;
  return old;
end;
$$;
revoke all on function public.record_hidden_period() from public, anon, authenticated;

drop trigger if exists household_members_hidden_period on public.household_members;
create trigger household_members_hidden_period
  before delete on public.household_members
  for each row execute function public.record_hidden_period();

-- ------------------------------------------------------------
-- 3. 課金切れで抜けた人が戻ったら、期間を消して設定を戻す
-- ------------------------------------------------------------
-- room_pauses の控えは、参加の処理（resumeRoomIfReturning）が部屋の開始時刻を戻したあとに消す。
-- このトリガーは参加（insert）の時点で走るので、控えはまだ残っている。
create or replace function public.restore_hidden_period()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  if not exists (
    select 1 from public.room_pauses where household_id = new.household_id and user_id = new.user_id
  ) then
    return null;
  end if;

  select * into p from public.household_hidden_periods
   where household_id = new.household_id and partner_id = new.user_id
   order by ended_at desc limit 1;
  if p.id is null then
    return null;
  end if;

  -- 設定は2人のときの値に戻す（1人のあいだに変えていても、2人の取り決めを優先）
  delete from public.split_settings where household_id = new.household_id;
  if p.split_settings is not null then
    insert into public.split_settings select * from jsonb_populate_record(null::public.split_settings, p.split_settings);
  end if;
  delete from public.calendar_settings where household_id = new.household_id;
  if p.calendar_settings is not null then
    insert into public.calendar_settings select * from jsonb_populate_record(null::public.calendar_settings, p.calendar_settings);
  end if;

  -- 部屋の開始時刻も、2人の期間の始まりに戻す（参加の処理も戻すが、ここでも戻しておく。
  -- そうしないと、次に抜けたときの期間が戻ってきた時刻からになり、前の分が漏れる）。
  -- このトリガーは bump_pairing_started_at（名前の順で先に走る）のあとに走る。
  update public.households set pairing_started_at = p.started_at where id = new.household_id;

  delete from public.household_hidden_periods where id = p.id;
  return null;
end;
$$;
revoke all on function public.restore_hidden_period() from public, anon, authenticated;

drop trigger if exists household_members_restore_period on public.household_members;
create trigger household_members_restore_period
  after insert on public.household_members
  for each row execute function public.restore_hidden_period();

-- ------------------------------------------------------------
-- 4. 各表に「見えなくする期間の共有の行は見せない」を付ける
-- ------------------------------------------------------------
-- restrictive なので、既存の「世帯メンバーなら操作できる」ポリシーと AND される。
-- select を絞れば、見えない行は更新も削除もできない（条件で行を読めないため）。
--
-- 割り勘と共有の買い物は、この SQL より前に作られた行だけ、これまでの「今の部屋が
-- 始まってから」の決まりも残す（前の相手との古い記録が急に見えるようにならないように）。
do $do$
declare
  t text;
  legacy constant timestamptz := '2026-12-01 00:00:00+09';
begin
  -- 共有のもの（全部が対象）
  foreach t in array array[
    'meal_plans', 'shared_todos', 'household_events', 'split_utilities'
  ] loop
    if to_regclass('public.' || t) is null then
      raise notice 'スキップ: public.% という表がありません', t;
      continue;
    end if;
    execute format('drop policy if exists "room scope" on public.%I', t);
    execute format($p$
      create policy "room scope" on public.%I as restrictive for select
        using (not public.room_hidden(household_id, created_at))
    $p$, t);
  end loop;

  -- 割り勘（これまでの区切りから乗り換え）
  foreach t in array array[
    'split_sessions', 'split_subscriptions', 'family_card_totals', 'split_utility_amounts'
  ] loop
    if to_regclass('public.' || t) is null then
      raise notice 'スキップ: public.% という表がありません', t;
      continue;
    end if;
    execute format('drop policy if exists "current pairing only" on public.%I', t);
    execute format('drop policy if exists "room scope" on public.%I', t);
    execute format($p$
      create policy "room scope" on public.%I as restrictive for select
        using (
          not public.room_hidden(household_id, created_at)
          and (
            coalesce(created_at, 'epoch'::timestamptz) >= %L
            or coalesce(created_at, 'epoch'::timestamptz)
               >= (select h.pairing_started_at from public.households h where h.id = %I.household_id)
          )
        )
    $p$, t, legacy, t);
  end loop;
end
$do$;

-- 持ち主のいる表: 自分のものは見えたまま
drop policy if exists "room scope" on public.routine_definitions;
create policy "room scope" on public.routine_definitions as restrictive for select
  using (user_id = auth.uid() or not public.room_hidden(household_id, created_at));

drop policy if exists "room scope" on public.local_calendar_events;
create policy "room scope" on public.local_calendar_events as restrictive for select
  using (user_id = auth.uid() or not public.room_hidden(household_id, created_at));

drop policy if exists "room scope" on public.routine_completions;
create policy "room scope" on public.routine_completions as restrictive for select
  using (completed_by = auth.uid() or not public.room_hidden(household_id, completed_at));

-- 共有の買い物（user_id が空）だけ区切る。自分だけのメモ（user_id が自分）は見えたまま
drop policy if exists "current pairing only for shared items" on public.shopping_items;
drop policy if exists "room scope" on public.shopping_items;
create policy "room scope" on public.shopping_items as restrictive for select
  using (
    user_id is not null
    or (
      not public.room_hidden(household_id, created_at)
      and (
        coalesce(created_at, 'epoch'::timestamptz) >= '2026-12-01 00:00:00+09'
        or coalesce(created_at, 'epoch'::timestamptz)
           >= (select h.pairing_started_at from public.households h where h.id = shopping_items.household_id)
      )
    )
  );

-- 確認: 0 が返れば成功（まだ誰も抜けていないので期間は無い）
select count(*) from public.household_hidden_periods;
