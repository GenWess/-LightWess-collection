-- ============================================================
-- LIGHTWESS COLLECTION — mise à jour 005 : les TOP 10 « de tout »
-- (animaux, célébrités, plats, voitures, musiques…)
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
-- ============================================================

create table if not exists public.tops (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  theme        text not null check (char_length(theme) between 1 and 40),
  title        text not null check (char_length(title) between 1 and 80),
  emoji        text check (char_length(emoji) <= 16),
  is_public    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists tops_user_idx on public.tops (user_id, updated_at desc);

create table if not exists public.top_items (
  top_id     uuid not null references public.tops(id) on delete cascade,
  position   integer not null check (position between 1 and 10),
  name       text not null check (char_length(name) between 1 and 80),
  image_url  text check (char_length(image_url) <= 600),
  note       text check (char_length(note) <= 200),
  primary key (top_id, position)
);

drop trigger if exists tops_touch on public.tops;
create trigger tops_touch before update on public.tops for each row execute function public.touch_updated_at();

alter table public.tops      enable row level security;
alter table public.top_items enable row level security;

create or replace function public.can_view_top(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tops where id = t and (is_public or user_id = auth.uid() or is_admin()));
$$;
create or replace function public.owns_top(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tops where id = t and user_id = auth.uid());
$$;

drop policy if exists tops_read on public.tops;
drop policy if exists tops_insert on public.tops;
drop policy if exists tops_update on public.tops;
drop policy if exists tops_delete on public.tops;
create policy tops_read   on public.tops for select to authenticated using (is_public or user_id = auth.uid() or is_admin());
create policy tops_insert on public.tops for insert to authenticated with check (user_id = auth.uid() and is_active_user());
create policy tops_update on public.tops for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy tops_delete on public.tops for delete to authenticated using (user_id = auth.uid() or is_admin());

drop policy if exists ti_read on public.top_items;
drop policy if exists ti_write on public.top_items;
create policy ti_read  on public.top_items for select to authenticated using (can_view_top(top_id));
create policy ti_write on public.top_items for all to authenticated using (owns_top(top_id)) with check (owns_top(top_id));
