-- =====================================================================
-- LIGHTWESS COLLECTION — TOUT EN UN (mises à jour 007 à 012)
-- Colle TOUT ce fichier dans Supabase → SQL Editor → New query → Run.
-- On peut le lancer même si certaines parties ont déjà été faites : rien n'est cassé ni dupliqué.
-- =====================================================================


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


-- =====================================================================
-- Lightwess Collection : mise à jour 008 — rareté des platines
-- Pour chaque jeu : combien de membres y ont joué, et combien l'ont platiné.
-- Seulement des totaux (jamais qui a quoi). On peut le relancer sans risque.
-- À coller dans Supabase → SQL Editor → Run.
-- =====================================================================
create or replace function public.platinum_rarity(game_ids uuid[])
returns table (game_id uuid, players bigint, platinum bigint)
language sql stable security definer set search_path = public as $$
  select ug.game_id,
         count(*) filter (where ug.status <> 'a_faire')  as players,
         count(*) filter (where ug.status = 'platine')   as platinum
  from user_games ug join profiles p on p.id = ug.user_id
  where ug.game_id = any(game_ids) and not p.is_banned and auth.uid() is not null
  group by ug.game_id;
$$;
revoke all on function public.platinum_rarity(uuid[]) from public, anon;
grant execute on function public.platinum_rarity(uuid[]) to authenticated;


-- =====================================================================
-- Lightwess Collection : mise à jour 009 — synchronisation Steam automatique
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
-- =====================================================================
alter table public.profiles add column if not exists steam_auto_sync    boolean not null default true;
alter table public.profiles add column if not exists steam_synced_at    timestamptz;
alter table public.profiles add column if not exists steam_known_appids integer[];  -- la bibliothèque Steam à la dernière synchro


-- =====================================================================
-- Lightwess Collection : mise à jour 010 — point rouge des groupes + changer la catégorie d'un titre
-- Retient quand chacun a lu chaque groupe pour la dernière fois.
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
-- =====================================================================
create table if not exists public.group_reads (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  read_at  timestamptz not null default now(),
  primary key (user_id, group_id)
);
alter table public.group_reads enable row level security;
grant select, insert, update, delete on public.group_reads to authenticated;
drop policy if exists greads_own on public.group_reads;
create policy greads_own on public.group_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Groupes où quelqu'un d'autre a écrit depuis ma dernière visite.
create or replace function public.unread_group_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.group_id
  from group_members m
  left join group_reads r on r.group_id = m.group_id and r.user_id = m.user_id
  where m.user_id = auth.uid()
    and exists (
      select 1 from group_messages gm
      where gm.group_id = m.group_id and gm.user_id <> auth.uid()
        and gm.created_at > coalesce(r.read_at, m.joined_at)
    );
$$;
revoke all on function public.unread_group_ids() from public, anon;
grant execute on function public.unread_group_ids() to authenticated;

-- « J'ai lu ce groupe » (appelé en ouvrant la discussion).
create or replace function public.mark_group_read(gid uuid) returns void
language sql security definer set search_path = public as $$
  insert into group_reads (user_id, group_id, read_at) values (auth.uid(), gid, now())
  on conflict (user_id, group_id) do update set read_at = now();
$$;
revoke all on function public.mark_group_read(uuid) from public, anon;
grant execute on function public.mark_group_read(uuid) to authenticated;

-- =====================================================================
-- Changer la catégorie d'un titre (Film / Série / Animé) depuis sa fiche
-- =====================================================================
-- Un film peut devenir un animé (et inversement), une série aussi ; jamais un film en série.
-- Quand la catégorie change, chaque vidéothèque suit (et le titre sort des anciens tops).
create or replace function public.media_kind_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind is distinct from old.kind then
    if (new.tmdb_type = 'movie' and new.kind = 'serie') or (new.tmdb_type = 'tv' and new.kind = 'film') then
      raise exception 'Catégorie impossible pour ce titre';
    end if;
    update user_media set kind = new.kind, top_rank = null where media_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists media_kind_trg on public.media;
create trigger media_kind_trg after update of kind on public.media
  for each row execute function public.media_kind_changed();


-- =====================================================================
-- Lightwess Collection : mise à jour 011 — dates de début / fin d'après les succès Steam
-- =====================================================================
alter table public.user_games add column if not exists steam_dates_checked boolean not null default false;


-- =====================================================================
-- Lightwess Collection : mise à jour 012 — classement films / séries / animés
-- Uniquement des totaux par membre (jamais le détail). Mêmes règles que le classement des jeux :
-- les membres en « Moi seul » n'apparaissent pas.
-- =====================================================================
create or replace function public.leaderboard_screens()
returns table (id uuid, films bigint, series bigint, animes bigint, screen_minutes bigint, media_reviews bigint, media_rated bigint, media_avg numeric)
language sql stable security definer set search_path = public as $$
  select p.id,
         count(um.id) filter (where um.kind = 'film'  and um.status = 'vu'),
         count(um.id) filter (where um.kind = 'serie' and um.status in ('vu', 'a_jour')),
         count(um.id) filter (where um.kind = 'anime' and um.status in ('vu', 'a_jour')),
         coalesce(sum(case when um.status in ('vu', 'a_jour') then
           case when m.tmdb_type = 'movie' then coalesce(m.runtime, 0) else coalesce(m.runtime, 0) * coalesce(m.episodes, 0) end
         end), 0)::bigint,
         count(um.id) filter (where coalesce(char_length(um.review), 0) + coalesce(char_length(um.spoiler_text), 0) > 0),
         count(um.rating),
         round(avg(um.rating), 2)
  from profiles p
  left join user_media um on um.user_id = p.id
  left join media m on m.id = um.media_id
  where p.handle is not null and not p.is_banned and p.collection_visibility <> 'private'
    and auth.uid() is not null
  group by p.id;
$$;
revoke all on function public.leaderboard_screens() from public, anon;
grant execute on function public.leaderboard_screens() to authenticated;
