begin;

alter table public.lists
  add column is_favorite boolean not null default false;

create policy lists_update_favorite_own
on public.lists
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant update (is_favorite) on table public.lists to authenticated;

drop function public.get_my_lists();

create function public.get_my_lists()
returns table (
  id bigint,
  name text,
  description text,
  system_key text,
  game_count bigint,
  covers text[],
  is_favorite boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  return query
  select
    user_list.id,
    user_list.name,
    user_list.description,
    user_list.system_key,
    item_count.game_count,
    coalesce(manual_covers.covers, latest_covers.covers, array[]::text[]),
    user_list.is_favorite
  from public.lists as user_list
  cross join lateral (
    select count(*)::bigint as game_count
    from public.list_items as counted_item
    where counted_item.list_id = user_list.id
  ) as item_count
  cross join lateral (
    select array_agg(selected_game.cover_url order by cover_item.position) as covers
    from public.list_cover_items as cover_item
    join public.games as selected_game
      on selected_game.id = cover_item.game_id
      and selected_game.user_id = v_user_id
    where cover_item.list_id = user_list.id
  ) as manual_covers
  cross join lateral (
    select array_agg(recent_cover.cover_url order by recent_cover.added_at desc, recent_cover.game_id desc) as covers
    from (
      select
        covered_game.cover_url,
        covered_item.added_at,
        covered_item.game_id
      from public.list_items as covered_item
      join public.games as covered_game
        on covered_game.id = covered_item.game_id
        and covered_game.user_id = v_user_id
      where covered_item.list_id = user_list.id
        and covered_game.cover_url is not null
      order by covered_item.added_at desc, covered_item.game_id desc
      limit 3
    ) as recent_cover
  ) as latest_covers
  where user_list.user_id = v_user_id
  order by user_list.created_at desc, user_list.id desc;
end;
$$;

revoke all on function public.get_my_lists() from public, anon, authenticated;
grant execute on function public.get_my_lists() to authenticated;

commit;
