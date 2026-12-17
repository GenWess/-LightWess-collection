import { NextResponse, type NextRequest } from "next/server";
import { isMediaStatus } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { ensureMedia } from "@/lib/tmdb";

/** Ajoute un titre TMDB à la base (sans doublon) et à la liste de l'utilisateur (« À voir » par défaut). */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { type?: string; tmdbId?: number; status?: string };
  const tmdbId = Number(body.tmdbId);
  if ((body.type !== "movie" && body.type !== "tv") || !Number.isInteger(tmdbId) || tmdbId <= 0) return NextResponse.json({ error: "Titre invalide." }, { status: 400 });

  try {
    const mediaId = await ensureMedia(supabase, body.type, tmdbId);
    const status = isMediaStatus(body.status) ? body.status : "a_voir";
    const { error } = await supabase.from("user_media").upsert({ user_id: user.id, media_id: mediaId, status }, { onConflict: "user_id,media_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return NextResponse.json({ mediaId });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
