-- v6 : nouveau statut « Joué » pour les jeux sans fin (Rocket League, Warframe, MMO…)
-- À coller dans Supabase → SQL Editor, puis Run.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.user_games'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.user_games drop constraint %I', c);
  end loop;
end $$;

alter table public.user_games
  add constraint user_games_status_check
  check (status in ('a_faire', 'en_cours', 'joue', 'termine', 'platine', 'abandonne'));
