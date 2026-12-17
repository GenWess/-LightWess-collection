-- =====================================================================
-- Lightwess Collection : mise à jour 007
-- FILMS, SÉRIES et ANIMÉS (partie « Écrans »), tops affichables sur le profil
-- (avec l'œil pour les montrer ou les cacher), et suppression du swipe.
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
-- =====================================================================

-- 1. FICHES (cache local des fiches TMDB, partagé entre tous les membres)
create table if not exists public.media (
  id             uuid primary key default gen_random_uuid(),
  tmdb_id        integer not null,
  tmdb_type      text not null check (tmdb_type in ('movie', 'tv')),
  kind           text not null check (kind in ('film', 'serie', 'anime')),
  title          text not null,
  original_title text,
  poster_url     text,
  backdrop_url   text,
  release_date   date,
  release_year   integer,
  genres         text[] not null default '{}',
  overview       text,
  runtime        integer,          -- minutes (films) ou durée d'un épisode (séries)
  seasons        integer,
  episodes       integer,
  tmdb_rating    numeric(3,1),     -- note TMDB ramenée sur 5
  trailer_key    text,             -- identifiant YouTube de la bande-annonce
  dominant_color text check (dominant_color is null or dominant_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (tmdb_type, tmdb_id)
);
create index if not exists media_kind_idx on public.media (kind);

-- 2. CE QUE CHACUN A VU / VEUT VOIR, + son avis
create table if not exists public.user_media (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  media_id      uuid not null references public.media(id) on delete cascade,
  kind          text not null default 'film' check (kind in ('film', 'serie', 'anime')), -- recopié de la fiche (pour les tops)
  status        text not null default 'a_voir' check (status in ('a_voir', 'en_cours', 'a_jour', 'vu', 'abandonne')),
  rating        numeric(2,1) check (rating is null or (rating between 0.5 and 5 and rating * 2 = floor(rating * 2))),
  scores        jsonb not null default '{}',
  review        text check (char_length(review) <= 5000),
  spoiler_text  text check (char_length(spoiler_text) <= 5000),
  has_spoilers  boolean not null default false,
  started_on    date,
  watched_on    date,
  platform      text check (char_length(platform) <= 40),
  top_rank      smallint check (top_rank between 1 and 5),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, media_id)
);
create index if not exists user_media_user_idx on public.user_media (user_id, kind, status);
create index if not exists user_media_media_idx on public.user_media (media_id);
create unique index if not exists user_media_top_uniq on public.user_media (user_id, kind, top_rank) where top_rank is not null;

-- Le « kind » suit toujours celui de la fiche.
create or replace function public.user_media_kind() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select kind into new.kind from media where id = new.media_id;
  return new;
end $$;
drop trigger if exists user_media_kind_trg on public.user_media;
create trigger user_media_kind_trg before insert or update of media_id on public.user_media
  for each row execute function public.user_media_kind();

drop trigger if exists media_touch on public.media;
create trigger media_touch before update on public.media for each row execute function public.touch_updated_at();
drop trigger if exists user_media_touch on public.user_media;
create trigger user_media_touch before update on public.user_media for each row execute function public.touch_updated_at();

-- 3. TOPS DU PROFIL : l'œil (visible / masqué) pour chaque top
alter table public.profiles add column if not exists show_top_film  boolean not null default true;
alter table public.profiles add column if not exists show_top_serie boolean not null default true;
alter table public.profiles add column if not exists show_top_anime boolean not null default true;

-- 4. SÉCURITÉ (mêmes règles que les jeux : la confidentialité de la collection s'applique)
alter table public.media      enable row level security;
alter table public.user_media enable row level security;
grant select on public.media to anon;
grant select, insert, update on public.media to authenticated;
grant select, insert, update, delete on public.user_media to authenticated;

drop policy if exists media_read on public.media;
drop policy if exists media_insert on public.media;
drop policy if exists media_update on public.media;
drop policy if exists media_delete on public.media;
create policy media_read   on public.media for select using (true);
create policy media_insert on public.media for insert to authenticated with check (is_active_user());
create policy media_update on public.media for update to authenticated using (is_active_user());
create policy media_delete on public.media for delete to authenticated using (is_admin());

drop policy if exists um_read on public.user_media;
drop policy if exists um_insert on public.user_media;
drop policy if exists um_update on public.user_media;
drop policy if exists um_delete on public.user_media;
drop policy if exists um_admin_update on public.user_media;
create policy um_read   on public.user_media for select to authenticated using (can_view_collection(user_id));
create policy um_insert on public.user_media for insert to authenticated with check (user_id = auth.uid() and is_active_user());
create policy um_update on public.user_media for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy um_admin_update on public.user_media for update to authenticated using (is_admin()) with check (is_admin());
create policy um_delete on public.user_media for delete to authenticated using (user_id = auth.uid() or is_admin());

-- 5. LES MIEUX NOTÉS SUR LIGHTWESS (uniquement des moyennes, jamais le détail)
create or replace function public.media_top_rated(p_kind text, lim integer default 24)
returns table (media_id uuid, avg_rating numeric, raters bigint)
language sql stable security definer set search_path = public as $$
  select um.media_id, round(avg(um.rating), 2), count(*)
  from user_media um join profiles p on p.id = um.user_id
  where um.kind = p_kind and um.rating is not null
    and not p.is_banned and p.collection_visibility <> 'private' and auth.uid() is not null
  group by um.media_id
  order by round(avg(um.rating), 2) desc, count(*) desc
  limit lim;
$$;
revoke all on function public.media_top_rated(text, integer) from public, anon;
grant execute on function public.media_top_rated(text, integer) to authenticated;

-- Moyenne d'un titre sur tout le site (pour sa fiche).
create or replace function public.media_site_stats(p_media uuid)
returns table (avg_rating numeric, raters bigint, members bigint)
language sql stable security definer set search_path = public as $$
  select round(avg(um.rating), 2), count(um.rating), count(*)
  from user_media um join profiles p on p.id = um.user_id
  where um.media_id = p_media and not p.is_banned and auth.uid() is not null;
$$;
revoke all on function public.media_site_stats(uuid) from public, anon;
grant execute on function public.media_site_stats(uuid) to authenticated;

-- 6. Temps réel (mises à jour en direct)
do $$ begin
  alter publication supabase_realtime add table public.user_media;
exception when others then null; end $$;

-- 7. LE SWIPE (« Découvrir ») EST RETIRÉ : on supprime ses données.
drop table if exists public.swipes;
