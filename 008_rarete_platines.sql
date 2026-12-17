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
