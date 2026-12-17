import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureIgdbGame } from "@/lib/games-server";

export const maxDuration = 60;
const STATUSES = ["a_faire", "en_cours", "joue", "termine", "platine", "abandonne"];
type Item = { igdbId: number; status?: string; rating?: number | null; platform?: string | null; hours?: number | null };

/**
 * Import en vrac de jeux (vieilles consoles, jeux hors Steam…), 15 par appel.
 * Un jeu déjà dans la collection n'est pas écrasé : on complète seulement ce qui manque (note, console, heures).
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { items?: Item[] };
  const items = (body.items ?? []).slice(0, 15).filter((x) => Number.isInteger(x.igdbId) && x.igdbId > 0);

  let added = 0, updated = 0, failed = 0;
  for (let i = 0; i < items.length; i += 3) {
    await Promise.all(items.slice(i, i + 3).map(async (it) => {
      try {
        const gameId = await ensureIgdbGame(supabase, it.igdbId);
        const status = STATUSES.includes(it.status ?? "") ? it.status! : "termine";
        const rating = it.rating != null && it.rating >= 0.5 && it.rating <= 5 && status !== "a_faire" ? Math.round(it.rating * 2) / 2 : null;
        const platform = typeof it.platform === "string" && it.platform ? it.platform.slice(0, 40) : null;
        const hours = it.hours != null && it.hours >= 0 && it.hours < 100000 ? Math.round(it.hours * 10) / 10 : null;
        const { data: had } = await supabase.from("user_games").select("id, rating, platform, playtime_hours").eq("user_id", user.id).eq("game_id", gameId).maybeSingle();
        if (had) {
          const patch: Record<string, unknown> = {};
          if (had.rating == null && rating != null) patch.rating = rating;
          if (!had.platform && platform) patch.platform = platform;
          if (had.playtime_hours == null && hours != null) patch.playtime_hours = hours;
          if (Object.keys(patch).length) { await supabase.from("user_games").update(patch).eq("id", had.id); updated++; }
          return;
        }
        const { error } = await supabase.from("user_games").insert({ user_id: user.id, game_id: gameId, status, rating, platform, playtime_hours: hours, source: "manual" });
        if (error) throw error;
        added++;
      } catch { failed++; }
    }));
  }
  return NextResponse.json({ added, updated, failed });
}
