import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ownedGames, steamCover, steamHeader, type OwnedGame } from "./steam";

export type SyncResult = { added: string[]; started: string[]; hours: number; baseline?: boolean };

const hoursOf = (min: number) => (min ? Math.round((min / 60) * 10) / 10 : null);
const today = () => new Date().toISOString().slice(0, 10);

/** Retrouve (ou crée) la fiche de chaque jeu Steam, sans doublon. */
async function gameIds(supabase: SupabaseClient, games: OwnedGame[]) {
  const ids = new Map<number, string>();
  if (!games.length) return ids;
  const appids = games.map((g) => g.appid);
  const { data: known } = await supabase.from("games").select("id, steam_appid").in("steam_appid", appids);
  (known ?? []).forEach((k) => ids.set(k.steam_appid as number, k.id as string));
  const missing = games.filter((g) => !ids.has(g.appid)).map((g) => ({
    steam_appid: g.appid, name: g.name, cover_url: steamCover(g.appid), banner_url: steamHeader(g.appid), platforms: ["PC"],
  }));
  if (missing.length) {
    await supabase.from("games").upsert(missing, { onConflict: "steam_appid", ignoreDuplicates: true });
    const { data: again } = await supabase.from("games").select("id, steam_appid").in("steam_appid", missing.map((m) => m.steam_appid));
    (again ?? []).forEach((k) => ids.set(k.steam_appid as number, k.id as string));
  }
  return ids;
}

/**
 * Synchronisation automatique avec Steam (appelée à l'ouverture du site).
 * - Jeu acheté depuis la dernière fois → ajouté en « À faire ».
 * - Jeu lancé depuis la dernière fois → passe « En cours » s'il était « À faire »,
 *   ou est ajouté en « En cours » s'il n'était pas dans la collection.
 * - Heures de jeu mises à jour (jamais baissées).
 * On ne touche jamais aux notes, avis, ni aux jeux Terminés / Platine / Abandonnés (à part leurs heures).
 * La première fois, on mémorise juste la bibliothèque actuelle : rien n'est ajouté en masse.
 */
export async function syncSteam(supabase: SupabaseClient, userId: string, steamId: string, knownAppids: number[] | null, lastSync: string | null): Promise<SyncResult> {
  const owned = await ownedGames(steamId);
  const since = lastSync ? Math.floor(new Date(lastSync).getTime() / 1000) : null;
  const known = knownAppids ? new Set(knownAppids) : null;
  const playedRecently = (g: OwnedGame) => (since ? (g.rtime_last_played ?? 0) > since : (g.playtime_2weeks ?? 0) > 0);

  const { data: mine } = await supabase.from("user_games").select("id, status, playtime_hours, started_on, game:games(steam_appid, name)").eq("user_id", userId);
  const have = new Map(((mine ?? []) as unknown as { id: string; status: string; playtime_hours: number | null; started_on: string | null; game: { steam_appid: number | null; name: string } | null }[])
    .filter((m) => m.game?.steam_appid).map((m) => [m.game!.steam_appid!, m]));

  const res: SyncResult = { added: [], started: [], hours: 0, baseline: !known };

  // 1. Nouveaux jeux : achetés depuis la dernière synchro, ou lancés alors qu'ils n'étaient pas dans la collection.
  const fresh = owned.filter((g) => !have.has(g.appid) && ((known && !known.has(g.appid)) || playedRecently(g)));
  if (fresh.length) {
    const ids = await gameIds(supabase, fresh);
    const rows = fresh.filter((g) => ids.has(g.appid)).map((g) => {
      const playing = playedRecently(g);
      return {
        user_id: userId, game_id: ids.get(g.appid)!, status: playing ? "en_cours" : "a_faire",
        started_on: playing ? today() : null, playtime_hours: hoursOf(g.playtime_forever), platform: "PC", source: "steam",
      };
    });
    if (rows.length) {
      const { data } = await supabase.from("user_games").upsert(rows, { onConflict: "user_id,game_id", ignoreDuplicates: true }).select("game_id");
      const added = new Set((data ?? []).map((d) => d.game_id as string));
      fresh.forEach((g) => { if (added.has(ids.get(g.appid) ?? "")) (playedRecently(g) ? res.started : res.added).push(g.name); });
    }
  }

  // 2. Jeux déjà dans la collection : heures + passage en « En cours ».
  for (const g of owned) {
    const row = have.get(g.appid);
    if (!row) continue;
    const patch: Record<string, unknown> = {};
    const h = hoursOf(g.playtime_forever);
    if (h != null && Number(row.playtime_hours ?? 0) < h) { patch.playtime_hours = h; res.hours++; }
    if (row.status === "a_faire" && playedRecently(g)) {
      patch.status = "en_cours";
      if (!row.started_on) patch.started_on = today();
      res.started.push(g.name);
    }
    if (Object.keys(patch).length) await supabase.from("user_games").update(patch).eq("id", row.id);
  }

  await supabase.from("profiles").update({ steam_synced_at: new Date().toISOString(), steam_known_appids: owned.map((g) => g.appid) }).eq("id", userId);
  return res;
}
