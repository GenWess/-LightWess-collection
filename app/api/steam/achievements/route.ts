import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { achievementDates } from "@/lib/steam";

/** Succès Steam du joueur connecté pour un jeu (?appid=…) : nombre et dates du premier / dernier. */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const appid = Number(req.nextUrl.searchParams.get("appid"));
  if (!Number.isInteger(appid) || appid <= 0) return NextResponse.json({ error: "Jeu invalide." }, { status: 400 });
  const { data: me } = await supabase.from("profiles").select("steam_id").eq("id", user.id).single();
  if (!me?.steam_id) return NextResponse.json({ dates: null });
  return NextResponse.json({ dates: await achievementDates(me.steam_id, appid) }, { headers: { "Cache-Control": "private, max-age=300" } });
}
