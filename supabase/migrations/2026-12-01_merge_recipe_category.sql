-- ============================================================
-- レシピの分類を「まとめる」（例: 汁物 → スープ）
-- Supabaseダッシュボード > SQL Editor で実行してください
-- （2026-11-19_recipe_categories.sql のあとに）
-- ============================================================
--
-- 分類は名前で見分けるので、同じ意味の分類が2つできることがある（2人が別の呼び方をした、など）。
-- 名前の変更では同じ名前にできない（同じ階層に同じ名前は作れない）ので、まとめる関数を用意する。
--
--   上の分類どうし: まとめる元のレシピを、まとめる先の分類に移す。元の下の分類は、
--                   先に同じ名前があればそれに合流し、無ければ先の下に移す。最後に元を消す。
--   下の分類どうし: まとめる元のレシピを、まとめる先（上の分類ごと）に移して、元を消す。
--                   上の分類が違っていてもよい。
-- 上と下をまたいではまとめない。

create or replace function public.merge_recipe_category(p_from uuid, p_into uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
  t record;
  ch record;
  same_name uuid;
  from_parent text;
  into_parent text;
  members uuid[];
begin
  if p_from = p_into then
    raise exception 'cannot merge a category into itself' using errcode = '22023';
  end if;
  select * into f from public.recipe_categories where id = p_from;
  select * into t from public.recipe_categories where id = p_into;
  if f is null or t is null or f.household_id <> t.household_id
     or not public.is_household_member(f.household_id) then
    raise exception 'category not found' using errcode = 'P0002';
  end if;
  if not public.household_entitled() then
    raise exception 'subscription required' using errcode = '42501';
  end if;
  if (f.parent_id is null) <> (t.parent_id is null) then
    raise exception 'categories must be on the same level' using errcode = '22023';
  end if;

  members := array(select user_id from public.household_members where household_id = f.household_id);

  if f.parent_id is null then
    -- 元の下の分類を、先の下へ（同じ名前があれば合流）
    for ch in select * from public.recipe_categories where parent_id = f.id loop
      select id into same_name from public.recipe_categories
       where parent_id = t.id and lower(btrim(name)) = lower(btrim(ch.name));
      if same_name is null then
        update public.recipe_categories
           set parent_id = t.id,
               position = coalesce((select max(position) from public.recipe_categories where parent_id = t.id), 0) + 1
         where id = ch.id;
      else
        delete from public.recipe_categories where id = ch.id;
      end if;
    end loop;
    update public.recipes set category = t.name
     where category = f.name and owner_id = any(members);
  else
    select name into from_parent from public.recipe_categories where id = f.parent_id;
    select name into into_parent from public.recipe_categories where id = t.parent_id;
    update public.recipes set category = into_parent, subcategory = t.name
     where category = from_parent and subcategory = f.name and owner_id = any(members);
  end if;

  delete from public.recipe_categories where id = f.id;
end;
$$;

revoke all on function public.merge_recipe_category(uuid, uuid) from public, anon;
grant execute on function public.merge_recipe_category(uuid, uuid) to authenticated;
