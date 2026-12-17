import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureMedia } from "@/lib/tmdb";

/** Ouvre la fiche d'un film / d'une série du catalogue : on l'enregistre si besoin, puis on redirige vers sa page. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ type: string; tmdbId: string }> }) {
  const { type, tmdbId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/connexion", req.url));
  const id = Number(tmdbId);
  if ((type !== "movie" && type !== "tv") || !Number.isInteger(id) || id <= 0) return NextResponse.redirect(new URL("/ecrans", req.url));
  try {
    const mediaId = await ensureMedia(supabase, type, id);
    return NextResponse.redirect(new URL(`/ecran/${mediaId}`, req.url));
  } catch {
    return NextResponse.redirect(new URL("/ecrans?erreur=1", req.url));
  }
}
