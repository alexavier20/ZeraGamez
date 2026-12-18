alter table public.tier_lists
  add column is_favorite boolean not null default false;
