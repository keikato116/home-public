-- ============================================================
-- 紹介コード（別のカップルを紹介したら、紹介した人とされた人に +1ヶ月）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-10-21_premium_grants.sql のあとに）
-- ============================================================
--
-- 流れ:
--   1. だれでも自分の紹介コードを1つ持つ（my_referral_code()）
--   2. 新しく始める人が、最初の設定（スライド）で紹介コードを入れる（redeem_referral_code()）
--      入れられるのは: アカウントを作って14日以内・App Store でまだ買ったことがない・
--      まだ誰のコードも入れていない・紹介した人と同じ世帯ではない、人だけ
--   3. その人が App Store で加入したら（無料トライアルの開始を含む）、紹介した人と
--      入れた人の両方に +1ヶ月（subscriptions のトリガー）
--      - App Store で払っている人 → 1ヶ月無料のオファーコードを1つ割り当てる（offer_codes の在庫から）
--      - 払っていない人（運営の付与で使っている人）→ premium_grants の期限を1ヶ月延ばす（無期限ならそのまま）
--      - オファーコードの在庫が無いとき → 「コード待ち」として残し、在庫を足したときに割り当てる
--
-- 相手（パートナー）の招待は対象外（2人とも加入しないと使えない作りなので、特典が無くても起きる）。
-- 上限は無し。加入（Apple ID ごとに1回の無料トライアル）を条件にしているので、
-- アカウントを作り直して増やすことはできない。

-- ------------------------------------------------------------
-- 表
-- ------------------------------------------------------------

-- 自分の紹介コード。読み書きは下の関数からだけ
create table if not exists public.referral_codes (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;

-- だれのコードをだれが入れたか。1人1回（referred_id が主キー）
create table if not exists public.referrals (
  referred_id  uuid primary key references auth.users(id) on delete cascade,
  referrer_id  uuid references auth.users(id) on delete set null,
  code         text not null,
  created_at   timestamptz not null default now(),
  rewarded_at  timestamptz          -- 入れた人が加入して、両方に特典を付けた時刻
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;

-- App Store のオファーコード（1ヶ月無料・1回限り）の在庫。運営が App Store Connect で
-- 作って CSV を入れる（下の「運営用」を参照）
create table if not exists public.offer_codes (
  code        text primary key,
  expires_at  timestamptz,          -- App Store Connect で決めたコードの期限
  assigned_to uuid references auth.users(id) on delete set null,
  assigned_at timestamptz,
  added_at    timestamptz not null default now()
);
alter table public.offer_codes enable row level security;

-- 付けた特典の記録（アプリの「invite」の画面に出す）
--   kind: grant        … 運営の付与を1ヶ月延ばした（無期限の人は延ばすものが無いので no_change）
--         offer_code   … オファーコードを割り当てた（offer_code に入っている）
--         pending_code … App Store で払っているがコードの在庫が無かった。在庫を足すと offer_code になる
create table if not exists public.referral_rewards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null,        -- どの紹介による特典か（referrals.referred_id）
  role        text not null check (role in ('referrer', 'referred')),
  kind        text not null check (kind in ('grant', 'no_change', 'offer_code', 'pending_code')),
  offer_code  text references public.offer_codes(code) on delete set null,
  created_at  timestamptz not null default now(),
  unique (referred_id, role)
);
create index if not exists referral_rewards_user_idx on public.referral_rewards (user_id);
alter table public.referral_rewards enable row level security;

-- 自分の特典だけ読める（コードを受け取るリンクを出すため）。書き込みは関数からだけ
drop policy if exists "read own referral rewards" on public.referral_rewards;
create policy "read own referral rewards" on public.referral_rewards
  for select using (user_id = auth.uid());
revoke all on public.referral_codes, public.referrals, public.offer_codes from anon, authenticated;
revoke all on public.referral_rewards from anon;
grant select on public.referral_rewards to authenticated;

-- ------------------------------------------------------------
-- 自分の紹介コード（無ければ作る）
-- ------------------------------------------------------------
create or replace function public.my_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  -- 読み間違えやすい 0 O 1 I L は使わない
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select code into v_code from public.referral_codes where user_id = auth.uid();
  if v_code is not null then
    return v_code;
  end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    begin
      insert into public.referral_codes (user_id, code) values (auth.uid(), v_code);
      return v_code;
    exception when unique_violation then
      -- 自分の行がもうある（同時に2回呼ばれた）ならそれを返す。コードの重複なら作り直す
      select code into v_code from public.referral_codes where user_id = auth.uid();
      if v_code is not null then
        return v_code;
      end if;
    end;
  end loop;
end;
$$;
revoke all on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

-- ------------------------------------------------------------
-- 紹介コードを入れられるか / 入れたか（最初の設定のスライドを出すかに使う）
-- ------------------------------------------------------------
create or replace function public.referral_eligible(p_user uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select
    -- アカウントを作って14日以内
    exists (select 1 from auth.users u where u.id = p_user and u.created_at > now() - interval '14 days')
    -- まだ誰のコードも入れていない
    and not exists (select 1 from public.referrals r where r.referred_id = p_user)
    -- App Store でまだ買ったことがない（手入力の付与は除く）
    and not exists (
      select 1 from public.subscriptions s
      where s.user_id = p_user
        and s.product_id is distinct from 'manual_grant'
        and s.status <> 'inactive'
    );
$$;
revoke all on function public.referral_eligible(uuid) from public, anon, authenticated;

-- 画面用: { code: 自分のコード or null, eligible: 入れられるか, redeemed: 入れたか, referred_count: 紹介して特典が付いた数 }
create or replace function public.referral_status()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'code', (select code from public.referral_codes where user_id = auth.uid()),
    'eligible', public.referral_eligible(auth.uid()),
    'redeemed', exists (select 1 from public.referrals where referred_id = auth.uid()),
    'referred_count', (select count(*) from public.referrals where referrer_id = auth.uid() and rewarded_at is not null)
  );
$$;
revoke all on function public.referral_status() from public, anon;
grant execute on function public.referral_status() to authenticated;

-- ------------------------------------------------------------
-- 紹介コードを入れる
-- ------------------------------------------------------------
-- 戻り値: 'ok' / 'not_found'（そのコードは無い）/ 'own_code'（自分のコード）/
--         'not_eligible'（入れられる期間を過ぎた・入れ済み・加入済み）/ 'same_household'（相手のコード）
create or replace function public.redeem_referral_code(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_referrer uuid;
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select user_id into v_referrer from public.referral_codes where code = v_code;
  if v_referrer is null then
    return 'not_found';
  end if;
  if v_referrer = v_me then
    return 'own_code';
  end if;
  if not public.referral_eligible(v_me) then
    return 'not_eligible';
  end if;
  -- 相手（パートナー）のコードは対象外
  if exists (
    select 1 from public.household_members a
    join public.household_members b on b.household_id = a.household_id
    where a.user_id = v_me and b.user_id = v_referrer
  ) then
    return 'same_household';
  end if;

  insert into public.referrals (referred_id, referrer_id, code)
  values (v_me, v_referrer, v_code)
  on conflict (referred_id) do nothing;
  return 'ok';
end;
$$;
revoke all on function public.redeem_referral_code(text) from public, anon;
grant execute on function public.redeem_referral_code(text) to authenticated;

-- ------------------------------------------------------------
-- 1人に +1ヶ月を付ける（中から呼ぶだけ）
-- ------------------------------------------------------------
create or replace function public.give_referral_month(p_user uuid, p_referred uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_paying boolean;
  v_grant_expires timestamptz;
  v_has_grant boolean;
begin
  if p_user is null then
    return;  -- 紹介した人がアカウントを消していた
  end if;

  v_paying := exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.product_id is distinct from 'manual_grant'
      and s.status in ('active', 'in_grace')
      and (s.expires_at is null or s.expires_at > now())
  );

  if v_paying then
    -- 期限まで1週間以上あるコードを、期限の近いものから使う
    select code into v_code from public.offer_codes
    where assigned_to is null and (expires_at is null or expires_at > now() + interval '7 days')
    order by expires_at nulls last, added_at
    limit 1
    for update skip locked;

    if v_code is not null then
      update public.offer_codes set assigned_to = p_user, assigned_at = now() where code = v_code;
      insert into public.referral_rewards (user_id, referred_id, role, kind, offer_code)
      values (p_user, p_referred, p_role, 'offer_code', v_code)
      on conflict (referred_id, role) do nothing;
    else
      insert into public.referral_rewards (user_id, referred_id, role, kind)
      values (p_user, p_referred, p_role, 'pending_code')
      on conflict (referred_id, role) do nothing;
    end if;
    return;
  end if;

  select true, expires_at into v_has_grant, v_grant_expires
  from public.premium_grants where user_id = p_user;

  if coalesce(v_has_grant, false) and v_grant_expires is null then
    -- 無期限の付与。延ばすものが無い
    insert into public.referral_rewards (user_id, referred_id, role, kind)
    values (p_user, p_referred, p_role, 'no_change')
    on conflict (referred_id, role) do nothing;
    return;
  end if;

  insert into public.premium_grants (user_id, expires_at, note)
  values (p_user, now() + interval '1 month', '紹介の特典')
  on conflict (user_id) do update
    set expires_at = greatest(coalesce(public.premium_grants.expires_at, now()), now()) + interval '1 month',
        note = coalesce(public.premium_grants.note, '紹介の特典');

  insert into public.referral_rewards (user_id, referred_id, role, kind)
  values (p_user, p_referred, p_role, 'grant')
  on conflict (referred_id, role) do nothing;
end;
$$;
revoke all on function public.give_referral_month(uuid, uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 入れた人が App Store で加入したら、両方に特典
-- ------------------------------------------------------------
-- RevenueCat の webhook が subscriptions を書いたときに動く。失敗しても webhook は止めない
-- （特典は後から reward_pending_referrals() で付け直せる）。
create or replace function public.reward_referral(p_referred uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref public.referrals%rowtype;
begin
  select * into v_ref from public.referrals
  where referred_id = p_referred and rewarded_at is null
  for update;
  if not found then
    return false;
  end if;
  -- 先に入れた人（referred）に付ける。入れた人は加入したばかりなので、オファーコードになる
  perform public.give_referral_month(v_ref.referred_id, v_ref.referred_id, 'referred');
  perform public.give_referral_month(v_ref.referrer_id, v_ref.referred_id, 'referrer');
  update public.referrals set rewarded_at = now() where referred_id = p_referred;
  return true;
end;
$$;
revoke all on function public.reward_referral(uuid) from public, anon, authenticated;

create or replace function public.on_subscription_reward_referral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('active', 'in_grace') and new.product_id is distinct from 'manual_grant' then
    begin
      perform public.reward_referral(new.user_id);
    exception when others then
      raise warning 'referral reward failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists subscriptions_reward_referral on public.subscriptions;
create trigger subscriptions_reward_referral
  after insert or update of status on public.subscriptions
  for each row execute function public.on_subscription_reward_referral();

-- ------------------------------------------------------------
-- 運営用
-- ------------------------------------------------------------
-- オファーコードを足す（App Store Connect でダウンロードした CSV のコードを並べる）:
--   select public.add_offer_codes(array['CODE1','CODE2', ...], '2027-06-30');
-- 足すと「コード待ち」の人に順番に割り当てる。戻り値は割り当てた数。
--
-- 在庫の確認:
--   select count(*) filter (where assigned_to is null) as left,
--          count(*) filter (where assigned_to is not null) as used
--   from public.offer_codes;
--
-- 付け損ねた特典を付け直す（加入済みなのに rewarded_at が空のもの）:
--   select public.reward_pending_referrals();

create or replace function public.add_offer_codes(p_codes text[], p_expires date default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pending public.referral_rewards%rowtype;
  v_code text;
  v_assigned int := 0;
begin
  insert into public.offer_codes (code, expires_at)
  select distinct upper(btrim(c)), p_expires::timestamptz
  from unnest(p_codes) c
  where btrim(c) <> ''
  on conflict (code) do nothing;

  for v_pending in
    select * from public.referral_rewards where kind = 'pending_code' order by created_at
  loop
    select code into v_code from public.offer_codes
    where assigned_to is null and (expires_at is null or expires_at > now() + interval '7 days')
    order by expires_at nulls last, added_at
    limit 1
    for update skip locked;
    exit when v_code is null;
    update public.offer_codes set assigned_to = v_pending.user_id, assigned_at = now() where code = v_code;
    update public.referral_rewards set kind = 'offer_code', offer_code = v_code where id = v_pending.id;
    v_assigned := v_assigned + 1;
  end loop;
  return v_assigned;
end;
$$;
revoke all on function public.add_offer_codes(text[], date) from public, anon, authenticated;

create or replace function public.reward_pending_referrals()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  for v_id in
    select r.referred_id from public.referrals r
    join public.subscriptions s on s.user_id = r.referred_id
    where r.rewarded_at is null
      and s.product_id is distinct from 'manual_grant'
      and s.status in ('active', 'in_grace')
  loop
    if public.reward_referral(v_id) then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.reward_pending_referrals() from public, anon, authenticated;

-- 確認: 0 が返れば成功
select count(*) from public.referrals;
