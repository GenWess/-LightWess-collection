-- =====================================================================
-- Lightwess Collection : mise à jour 009 — synchronisation Steam automatique
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
-- =====================================================================
alter table public.profiles add column if not exists steam_auto_sync    boolean not null default true;
alter table public.profiles add column if not exists steam_synced_at    timestamptz;
alter table public.profiles add column if not exists steam_known_appids integer[];  -- la bibliothèque Steam à la dernière synchro
