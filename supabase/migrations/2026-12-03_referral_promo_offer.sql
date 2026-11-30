-- ============================================================
-- 紹介の特典を、App Store のプロモーションオファーで受け取れるようにする
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-12-02_referrals.sql のあとに）
-- ============================================================
--
-- App Store で払っている人への特典を、オファーコードではなく
-- プロモーションオファー（App Store Connect のサブスクに作った referral_1m・無料1か月）にする。
-- アプリの設定 → invite の「1ヶ月無料を受け取る」から Apple の確認画面を出して受け取る。
-- 在庫も期限も無い。受け取ったらアプリが claim_referral_promo() で「受け取り済み」にする。
--
-- 運営の付与で使っている人は今までどおり premium_grants の期限を1か月延ばす。
-- オファーコードの表（offer_codes）と在庫は残すが、新しい特典には使わない。

-- 受け取った時刻
alter table public.referral_rewards add column if not exists claimed_at timestamptz;

-- 特典の種類に promo_offer を足す
alter table public.referral_rewards drop constraint if exists referral_rewards_kind_check;
alter table public.referral_rewards add constraint referral_rewards_kind_check
  check (kind in ('grant', 'no_change', 'promo_offer', 'offer_code', 'pending_code'));

-- 1人に +1か月を付ける: App Store で払っている人はプロモーションオファーを受け取れる状態にする
create or replace function public.give_referral_month(p_user uuid, p_referred uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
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
    insert into public.referral_rewards (user_id, referred_id, role, kind)
    values (p_user, p_referred, p_role, 'promo_offer')
    on conflict (referred_id, role) do nothing;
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

-- 受け取り済みにする（アプリが Apple の確認画面で確定したあとに呼ぶ）。自分の特典だけ
create or replace function public.claim_referral_promo(p_reward uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with done as (
    update public.referral_rewards
    set claimed_at = now()
    where id = p_reward and user_id = auth.uid() and kind = 'promo_offer' and claimed_at is null
    returning 1
  )
  select exists (select 1 from done);
$$;
revoke all on function public.claim_referral_promo(uuid) from public, anon;
grant execute on function public.claim_referral_promo(uuid) to authenticated;

-- 確認: 受け取り待ちの数（最初は 0）
select count(*) from public.referral_rewards where kind = 'promo_offer' and claimed_at is null;
