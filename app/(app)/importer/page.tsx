import type { Metadata } from "next";
import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { tmdbReady } from "@/lib/tmdb";
import BulkImport from "./BulkImport";
import GameBulkImport from "./GameBulkImport";

export const metadata: Metadata = { title: "Importer en vrac" };

/** Tout ajouter d'un coup : jeux (vieilles consoles, hors Steam…) ou films, séries et animés. */
export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const games = type === "jeux";
  const { profile } = await getSessionProfile();
  const tab = (on: boolean) => `flex min-h-11 flex-1 items-center justify-center rounded-full px-3 text-[15px] font-semibold transition ${on ? "bg-violet text-white shadow-[0_8px_24px_-10px_#8b5cf6]" : "text-mute hover:text-ink"}`;
  return (
    <div className="fade-up mx-auto max-w-3xl">
      <h1 className="text-[clamp(28px,4vw,40px)] font-bold leading-tight">📥 Importer en vrac</h1>
      <p className="mb-5 mt-1 text-ink2">
        {games
          ? "Pas sur Steam, ou des années de souvenirs sur PS2, GameCube, Game Boy… ? Écris ta liste comme elle te vient : le site retrouve chaque jeu avec sa jaquette, tu vérifies, et tout arrive dans ta collection."
          : "Colle ta liste comme elle vient, ton export Letterboxd ou des captures d'écran : le site retrouve chaque titre avec son affiche, tu vérifies, et tout arrive sur ton profil."}
      </p>
      <nav className="mb-6 flex rounded-full border border-white/10 bg-card p-1" aria-label="Que veux-tu importer ?">
        <Link href="/importer?type=jeux" scroll={false} aria-current={games ? "page" : undefined} className={tab(games)}>🎮 Jeux vidéo</Link>
        <Link href="/importer" scroll={false} aria-current={!games ? "page" : undefined} className={tab(!games)}>🎬 Films, séries, animés</Link>
      </nav>
      {games ? <GameBulkImport key="g" handle={profile!.handle!} /> : tmdbReady() ? <BulkImport key="m" handle={profile!.handle!} /> : (
        <p className="rounded-3xl border border-violet/30 bg-violet/[.07] p-6 text-ink2">Il faut d&apos;abord la clé TMDB dans Vercel (TMDB_API_KEY) pour retrouver les films et séries.</p>
      )}
    </div>
  );
}
