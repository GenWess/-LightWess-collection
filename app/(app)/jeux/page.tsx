import type { Metadata } from "next";
import Link from "next/link";
import CatalogCard, { Rail } from "@/components/CatalogCard";
import Cover from "@/components/Cover";
import QuickSearch from "@/components/QuickSearch";
import { GENRES, PLATFORMS_IGDB, allTimeGreats, bestRecent, forGenres, genreId, newReleases, upcoming } from "@/lib/catalog";
import { railItem } from "@/lib/media";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Game, Status } from "@/lib/types";
import { Countdown } from "../accueil/HomeBits";
import Explorer from "./Explorer";

export const metadata: Metadata = { title: "Jeux vidéo" };

/** Rubrique Jeux vidéo : recherche en haut, rangées du catalogue, puis « Parcourir » avec tous les filtres. */
export default async function Jeux({ searchParams }: { searchParams: Promise<{ q?: string; genre?: string; erreur?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await getSessionProfile();
  const me = user!.id;

  const [{ data: mineData }, { data: trend }] = await Promise.all([
    supabase.from("user_games").select("status, rating, game:games(id, igdb_id, genres)").eq("user_id", me),
    supabase.rpc("trending_games", { days: 30, lim: 18 }),
  ]);
  const mine = ((mineData ?? []) as unknown as { status: Status; rating: number | null; game: Pick<Game, "id" | "igdb_id" | "genres"> | null }[]).filter((m) => m.game);
  const owned = new Map<number, Status>(mine.filter((m) => m.game!.igdb_id).map((m) => [m.game!.igdb_id!, m.status]));

  // Genres préférés : ceux des jeux terminés ou bien notés.
  const gc = new Map<number, number>();
  mine.filter((m) => m.status === "termine" || m.status === "platine" || Number(m.rating ?? 0) >= 4)
    .forEach((m) => m.game!.genres?.forEach((g) => { const id = genreId(g); if (id) gc.set(id, (gc.get(id) ?? 0) + 1 + Number(m.rating ?? 0) / 5); }));
  const favGenres = [...gc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);

  const trendIds = (trend ?? []) as { game_id: string; players: number }[];
  const [news, soon, best, picks, { data: trendGames }] = await Promise.all([
    newReleases(), upcoming(), bestRecent(),
    favGenres.length ? forGenres(favGenres, [...owned.keys()]) : allTimeGreats(),
    trendIds.length ? supabase.from("games").select("*").in("id", trendIds.map((t) => t.game_id)) : Promise.resolve({ data: [] }),
  ]);
  const players = new Map(trendIds.map((t) => [t.game_id, Number(t.players)]));
  const trending = ((trendGames ?? []) as Game[]).sort((a, b) => (players.get(b.id) ?? 0) - (players.get(a.id) ?? 0));
  const forYou = picks.filter((g) => !owned.has(g.igdb_id)).slice(0, 20);
  const ownedList = [...owned.entries()];

  return (
    <div className="fade-up">
      <div className="mb-4">
        <p className="text-sm font-semibold text-mute">Tout le catalogue, toutes les plateformes</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-[clamp(28px,4vw,40px)] font-bold leading-tight">🎮 Jeux vidéo</h1>
          <Link href="/importer?type=jeux" className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/10">📥 Importer en vrac</Link>
        </div>
      </div>
      <QuickSearch mode="games" placeholder="Elden Ring, Zelda, Hades, Final Fantasy…" />
      {sp.erreur && <p className="mt-4 rounded-2xl border border-no/30 bg-no/10 px-4 py-3 text-sm">Impossible d&apos;ouvrir ce jeu pour l&apos;instant. Réessaie dans un moment.</p>}

      {forYou.length > 0 && (
        <Rail title="Pour toi" hint={favGenres.length ? `D'après tes genres préférés : ${favGenres.map((id) => GENRES.find((g) => g.id === id)?.fr).filter(Boolean).join(", ")}` : "Des incontournables très bien notés"}>
          {forYou.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} sub="rating" /></div>)}
        </Rail>
      )}
      {news.length > 0 && (
        <Rail title="Nouvelles sorties" hint="Sortis ces dernières semaines">
          {news.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} status={owned.get(g.igdb_id)} sub="date" /></div>)}
        </Rail>
      )}
      {trending.length > 0 && (
        <Rail title="Populaires sur Lightwess" hint="Les jeux les plus ajoutés et joués par les membres ce mois-ci">
          {trending.map((g, i) => (
            <Link key={g.id} href={`/jeu/${g.id}`} className={`${railItem} group block`}>
              <Cover game={g} className="shadow-[0_18px_30px_-18px_rgba(0,0,0,.85)] transition group-hover:-translate-y-1 [--cover-fs:34px]">
                <span className="absolute left-2 top-2 z-[2] grid h-8 min-w-8 place-items-center rounded-full bg-black/70 px-2 font-display text-sm font-bold text-white backdrop-blur">{i + 1}</span>
              </Cover>
              <p className="mt-2 truncate text-sm font-semibold">{g.name}</p>
              <p className="text-xs text-mute">{players.get(g.id)} joueur{(players.get(g.id) ?? 0) > 1 ? "s" : ""}</p>
            </Link>
          ))}
        </Rail>
      )}
      {soon.length > 0 && (
        <Rail title="Les plus attendus" hint="Les sorties à venir les plus suivies">
          {soon.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} status={owned.get(g.igdb_id)} sub="date" badge={g.release_date ? <Countdown at={g.release_date} /> : null} /></div>)}
        </Rail>
      )}
      {best.length > 0 && (
        <Rail title="Les mieux notés du moment" hint="Sortis ces 18 derniers mois, salués par la critique et les joueurs">
          {best.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} status={owned.get(g.igdb_id)} sub="rating" /></div>)}
        </Rail>
      )}

      <section className="mt-12" id="parcourir">
        <h2 className="text-[22px] font-bold">Parcourir les jeux</h2>
        <p className="mb-3 text-sm text-mute">Par genre, plateforme, année, et trié comme tu veux.</p>
        <Explorer owned={ownedList} genres={GENRES.map(({ id, fr }) => ({ id, fr }))} platforms={PLATFORMS_IGDB} initialQ={sp.q ?? ""} initialGenre={Number(sp.genre) || 0} />
      </section>
    </div>
  );
}
