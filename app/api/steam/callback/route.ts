import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { verifySteamLogin } from "@/lib/steam";

/** Retour de Steam : on vérifie la signature puis on relie le compte Steam au profil. */
export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/parametres?steam=${q}`, req.url));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/connexion", req.url));

  const steamId = await verifySteamLogin(req.nextUrl.searchParams).catch(() => null);
  if (!steamId) return back("erreur");

  const { data: before } = await supabase.from("profiles").select("steam_id").eq("id", user.id).single();
  const { error } = await supabase.from("profiles").update({ steam_id: steamId }).eq("id", user.id);
  // Nouveau compte Steam : la synchro automatique repart de zéro (elle mémorise d'abord la bibliothèque).
  if (!error && before?.steam_id !== steamId) await supabase.from("profiles").update({ steam_known_appids: null, steam_synced_at: null }).eq("id", user.id).then(() => null, () => null);
  if (error) return back(error.code === "23505" ? "deja-lie" : "erreur");
  return back("ok");
}
