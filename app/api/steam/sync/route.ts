import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { syncSteam } from "@/lib/steam-sync";

export const maxDuration = 60;
/** On ne redemande pas à Steam plus d'une fois toutes les 30 minutes (sauf bouton « Synchroniser maintenant »). */
const MIN_GAP = 30 * 60 * 1000;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const force = req.nextUrl.searchParams.get("force") === "1";

  const { data: me, error } = await supabase.from("profiles").select("steam_id, steam_auto_sync, steam_synced_at, steam_known_appids").eq("id", user.id).single();
  if (error) return NextResponse.json({ skipped: "migration" }); // mise à jour 009 pas encore faite
  if (!me?.steam_id) return NextResponse.json({ skipped: "no-steam" });
  if (!force && me.steam_auto_sync === false) return NextResponse.json({ skipped: "off" });
  if (!force && me.steam_synced_at && Date.now() - new Date(me.steam_synced_at).getTime() < MIN_GAP) return NextResponse.json({ skipped: "recent" });

  try {
    const r = await syncSteam(supabase, user.id, me.steam_id, me.steam_known_appids as number[] | null, me.steam_synced_at);
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
