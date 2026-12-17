import type { Metadata } from "next";
import { getSessionProfile } from "@/lib/supabase/server";
import { tmdbReady } from "@/lib/tmdb";
import BulkImport from "./BulkImport";

export const metadata: Metadata = { title: "Importer en vrac" };

/** Ajouter d'un coup tous ses films, séries et animés : texte libre, export Letterboxd ou captures d'écran. */
export default async function Page() {
  const { profile } = await getSessionProfile();
  return (
    <div className="fade-up mx-auto max-w-3xl">
      <p className="text-sm font-semibold text-mute">Films, séries, animés</p>
      <h1 className="text-[clamp(28px,4vw,40px)] font-bold leading-tight">📥 Importer en vrac</h1>
      <p className="mb-6 mt-1 text-ink2">Colle ta liste comme elle vient, ton export Letterboxd ou des captures d&apos;écran : le site retrouve chaque titre avec son affiche, tu vérifies, et tout arrive sur ton profil.</p>
      {tmdbReady() ? <BulkImport handle={profile!.handle!} /> : (
        <p className="rounded-3xl border border-violet/30 bg-violet/[.07] p-6 text-ink2">Il faut d&apos;abord la clé TMDB dans Vercel (TMDB_API_KEY) pour retrouver les titres.</p>
      )}
    </div>
  );
}
