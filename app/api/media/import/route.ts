import { NextResponse, type NextRequest } from "next/server";
import { isMediaStatus } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { ensureMedia } from "@/lib/tmdb";

export const maxDuration = 60;

type Item = { type: "movie" | "tv"; tmdbId: number; rating: number | null; status?: string; watched?: string | null };

/**
 * Ajoute d'un coup une série de titres à la vidéothèque (20 au maximum par appel).
 * Ce qui est déjà dans la vidéothèque n'est pas écrasé : on complète seulement la note ou la date si elles manquaient.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { items?: Item[] };
  const items = (body.items ?? []).slice(0, 20).filter((x) => (x.type === "movie" || x.type === "tv") && Number.isInteger(x.tmdbId) && x.tmdbId > 0);

  let added = 0, updated = 0, failed = 0;
  for (let i = 0; i < items.length; i += 4) {
    await Promise.all(items.slice(i, i + 4).map(async (it) => {
      try {
        const mediaId = await ensureMedia(supabase, it.type, it.tmdbId);
        const rating = it.rating != null && it.rating >= 0.5 && it.rating <= 5 ? Math.round(it.rating * 2) / 2 : null;
        const watched = it.watched && /^\d{4}-\d{2}-\d{2}$/.test(it.watched) ? it.watched : null;
        const status = isMediaStatus(it.status) ? it.status : "vu";
        const { data: had } = await supabase.from("user_media").select("id, rating, watched_on").eq("user_id", user.id).eq("media_id", mediaId).maybeSingle();
        if (had) {
          const patch: Record<string, unknown> = {};
          if (had.rating == null && rating != null) patch.rating = rating;
          if (!had.watched_on && watched) patch.watched_on = watched;
          if (Object.keys(patch).length) { await supabase.from("user_media").update(patch).eq("id", had.id); updated++; }
          return;
        }
        const { error } = await supabase.from("user_media").insert({ user_id: user.id, media_id: mediaId, status, rating, watched_on: watched });
        if (error) throw error;
        added++;
      } catch { failed++; }
    }));
  }
  return NextResponse.json({ added, updated, failed });
}
