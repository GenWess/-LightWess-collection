import type { Metadata } from "next";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import CatalogCard, { Rail } from "@/components/CatalogCard";
import Cover from "@/components/Cover";
import MediaCard, { Poster, SoonBadge } from "@/components/MediaCard";
import { btnGhost } from "@/components/ui";
import { GENRES, allTimeGreats, forGenres, genreId, newReleases, upcoming } from "@/lib/catalog";
import { KIND, KINDS, KIND_PATH, mediaHref, mediaKey, railItem, type CardMedia, type Kind, type Media, type MediaStatus } from "@/lib/media";
import { getSessionProfile } from "@/lib/supabase/server";
import { tmdbReady, trending as mediaTrending, upcoming as mediaUpcoming } from "@/lib/tmdb";
import { genreFr, type Game, type MiniProfile, type Status } from "@/lib/types";
import { Countdown, HeroBackdrop } from "./HomeBits";

export const metadata: Metadata = { title: "Accueil" };

const GAME_VERB: Record<Status, string> = { a_faire: "veut jouer à", en_cours: "joue à", joue: "a joué à", termine: "a terminé", platine: "a platiné", abandonne: "a abandonné" };
const MEDIA_VERB: Record<MediaStatus, string> = { a_voir: "veut voir", en_cours: "regarde", a_jour: "est à jour sur", vu: "a vu", abandonne: "a lâché" };
const ago = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} j`;
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};
const hello = () => {
  const h = Number(new Date().toLocaleString("fr-FR", { hour: "numeric", hour12: false, timeZone: "Europe/Paris" }));
  return h < 5 ? "Encore debout" : h < 18 ? "Salut" : "Bonsoir";
};

type Act = { key: string; at: string; href: string; who: MiniProfile; verb: string; title: string; rating: number | null; cover: { name: string; cover_url: string | null; banner_url?: string | null }; tall: boolean; tag: string };
type Hero = { title: string; image: string; href: string; line: string; tag: string };

const seeAll = (href: string) => <Link href={href} className="text-sm font-semibold text-violet-hi hover:underline">Tout voir →</Link>;

/** Accueil : tout se mélange (jeux, films, séries, animés). Chaque rangée renvoie vers sa catégorie. */
export default async function Accueil() {
  const { supabase, user, profile } = await getSessionProfile();
  const me = user!.id;
  const ready = tmdbReady();

  const [{ data: mineData }, { data: myMedia }, { data: friends }] = await Promise.all([
    supabase.from("user_games").select("status, rating, finished_on, game:games(id, igdb_id, genres)").eq("user_id", me),
    supabase.from("user_media").select("status, watched_on, media:media(tmdb_id, tmdb_type)").eq("user_id", me),
    supabase.rpc("my_friends"),
  ]);
  const mine = ((mineData ?? []) as unknown as { status: Status; rating: number | null; finished_on: string | null; game: Pick<Game, "id" | "igdb_id" | "genres"> | null }[]).filter((m) => m.game);
  const owned = new Map<number, Status>(mine.filter((m) => m.game!.igdb_id).map((m) => [m.game!.igdb_id!, m.status]));
  const mediaRows = ((myMedia ?? []) as unknown as { status: MediaStatus; watched_on: string | null; media: { tmdb_id: number; tmdb_type: "movie" | "tv" } | null }[]).filter((m) => m.media);
  const ownedMedia: Record<string, MediaStatus> = Object.fromEntries(mediaRows.map((m) => [mediaKey(m.media!.tmdb_type, m.media!.tmdb_id), m.status]));
  const friendIds = ((friends ?? []) as { friend_id: string }[]).map((f) => f.friend_id);

  const gc = new Map<number, number>();
  mine.filter((m) => m.status === "termine" || m.status === "platine" || Number(m.rating ?? 0) >= 4)
    .forEach((m) => m.game!.genres?.forEach((g) => { const id = genreId(g); if (id) gc.set(id, (gc.get(id) ?? 0) + 1 + Number(m.rating ?? 0) / 5); }));
  const favGenres = [...gc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);

  const none = Promise.resolve([] as CardMedia[]);
  const [news, soon, picks, films, series, animes, filmsSoon, { data: gameActs }, { data: mediaActs }] = await Promise.all([
    newReleases(), upcoming(),
    favGenres.length ? forGenres(favGenres, [...owned.keys()]) : allTimeGreats(),
    ready ? mediaTrending("film") : none,
    ready ? mediaTrending("serie") : none,
    ready ? mediaTrending("anime") : none,
    ready ? mediaUpcoming("film") : none,
    friendIds.length
      ? supabase.from("user_games").select("id, status, rating, updated_at, game:games(id,name,cover_url,banner_url,dominant_color), profile:profiles(id,handle,display_name,avatar_url,accent_color)").in("user_id", friendIds).order("updated_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    friendIds.length
      ? supabase.from("user_media").select("id, status, rating, updated_at, kind, media:media(id,title,poster_url,backdrop_url), profile:profiles(id,handle,display_name,avatar_url,accent_color)").in("user_id", friendIds).order("updated_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
  ]);

  // Activité des amis : jeux et écrans mélangés, du plus récent au plus ancien.
  const acts: Act[] = [
    ...((gameActs ?? []) as unknown as { id: string; status: Status; rating: number | null; updated_at: string; game: Game | null; profile: MiniProfile }[]).filter((a) => a.game).map((a) => ({
      key: "g" + a.id, at: a.updated_at, href: `/jeu/${a.game!.id}?de=${a.profile.handle}`, who: a.profile, verb: GAME_VERB[a.status], title: a.game!.name,
      rating: a.rating, cover: a.game!, tall: false, tag: "🎮",
    })),
    ...((mediaActs ?? []) as unknown as { id: string; status: MediaStatus; rating: number | null; updated_at: string; kind: Kind; media: Pick<Media, "id" | "title" | "poster_url" | "backdrop_url"> | null; profile: MiniProfile }[]).filter((a) => a.media).map((a) => ({
      key: "m" + a.id, at: a.updated_at, href: `/ecran/${a.media!.id}?de=${a.profile.handle}`, who: a.profile, verb: MEDIA_VERB[a.status], title: a.media!.title,
      rating: a.rating, cover: { name: a.media!.title, cover_url: a.media!.poster_url, banner_url: a.media!.backdrop_url }, tall: true, tag: KIND[a.kind]?.emoji ?? "🎬",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 9);

  const forYou = picks.filter((g) => !owned.has(g.igdb_id)).slice(0, 20);
  // À la une : un jour un jeu, un jour un film ou une série.
  const day = Math.floor(Date.now() / 86400000);
  const gameHero = news.find((g) => g.banner_url);
  const screenHero = [films, series, animes][day % 3].find((m) => m.backdrop_url) ?? films.find((m) => m.backdrop_url);
  const hero: Hero | undefined = (day % 2 === 0 || !gameHero) && screenHero
    ? { title: screenHero.title, image: screenHero.backdrop_url!, href: mediaHref(screenHero), line: [screenHero.year, ...screenHero.genres.slice(0, 2)].filter(Boolean).join(" · "), tag: `${KIND[screenHero.kind].emoji} Tendance` }
    : gameHero ? { title: gameHero.name, image: gameHero.banner_url!, href: `/api/games/open/${gameHero.igdb_id}`, line: [gameHero.release_year, gameHero.genres.slice(0, 2).map(genreFr).join(", ")].filter(Boolean).join(" · "), tag: "🎮 Nouvelle sortie" } : undefined;

  const year = new Date().getFullYear();
  const doneThisYear = mine.filter((m) => (m.status === "termine" || m.status === "platine") && m.finished_on?.startsWith(String(year))).length;
  const seenThisYear = mediaRows.filter((m) => m.status === "vu" && m.watched_on?.startsWith(String(year))).length;
  const mediaRail = (list: CardMedia[], sub?: "date") => list.map((m) => (
    <div key={mediaKey(m.type, m.tmdb_id)} className={railItem}>
      <MediaCard m={m} status={ownedMedia[mediaKey(m.type, m.tmdb_id)]} sub={sub} badge={sub === "date" && m.date ? <SoonBadge date={m.date} /> : null} />
    </div>
  ));

  return (
    <div className="fade-up">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {/* À la une */}
        <section className="relative isolate flex min-h-[300px] flex-col justify-end overflow-hidden rounded-[30px] border border-white/10 p-5 sm:min-h-[360px] sm:p-7">
          {hero && <HeroBackdrop src={hero.image} />}
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/70 to-night/10" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night/80 via-transparent to-transparent" />
          <p className="text-sm font-semibold text-ink2">{hello()} {profile?.display_name || `@${profile?.handle}`} 👋</p>
          <h1 className="mt-1 max-w-[20ch] text-balance font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.02]">
            {doneThisYear || seenThisYear
              ? <>En {year} : <span className="text-violet-hi">{doneThisYear} jeu{doneThisYear > 1 ? "x" : ""}</span> et <span className="text-violet-hi">{seenThisYear} visionnage{seenThisYear > 1 ? "s" : ""}</span>.</>
              : <>Qu&apos;est-ce qu&apos;on lance aujourd&apos;hui&nbsp;?</>}
          </h1>
          {hero && (
            <a href={hero.href} className="mt-4 flex max-w-md items-center gap-3 rounded-2xl border border-white/15 bg-black/35 p-3 pr-4 backdrop-blur-md transition hover:border-white/30 hover:bg-black/50">
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-violet-hi">{hero.tag}</span>
                <b className="block truncate">{hero.title}</b>
                <span className="block truncate text-xs text-mute">{hero.line}</span>
              </span>
              <span aria-hidden="true" className="ml-auto text-lg text-ink2">→</span>
            </a>
          )}
          {/* Les 4 catégories, à portée de pouce */}
          <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link href="/jeux" className={`${btnGhost} backdrop-blur`}>🎮 Jeux vidéo</Link>
            {KINDS.map((k) => <Link key={k.key} href={KIND_PATH[k.key]} className={`${btnGhost} backdrop-blur`}>{k.emoji} {k.label}</Link>)}
          </div>
        </section>

        {/* Activité des amis, tout mélangé */}
        <section className="flex flex-col rounded-[30px] border border-line bg-card/80 p-5 backdrop-blur">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" /></span>
              Activité des amis
            </h2>
            {acts.length > 0 && <Link href="/fil" className="text-sm font-semibold text-mute hover:text-ink">Tout voir</Link>}
          </div>
          {acts.length ? (
            <ul className="-mx-2 flex flex-col">
              {acts.map((a) => (
                <li key={a.key}>
                  <Link href={a.href} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-white/5">
                    <span className="relative shrink-0">
                      {a.tall ? <Poster m={{ title: a.cover.name, poster_url: a.cover.cover_url, backdrop_url: a.cover.banner_url ?? null }} fs={9} className="w-9 rounded-md" />
                        : <Cover game={a.cover} className="w-9 rounded-md [--cover-fs:9px]" />}
                      <span className="absolute -bottom-1 -right-1.5"><Avatar profile={a.who} size={20} /></span>
                    </span>
                    <span className="min-w-0 flex-1 text-sm leading-snug">
                      <b>{a.who.display_name || a.who.handle}</b> <span className="text-mute">{a.verb}</span> <b className="text-ink">{a.title}</b> <span aria-hidden="true">{a.tag}</span>
                      {a.rating != null && <span className="text-[#FFD45C]"> · {String(Number(a.rating)).replace(".", ",")}★</span>}
                    </span>
                    <span className="shrink-0 text-xs text-faint">{ago(a.at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
              <p className="text-mute">Ajoute des amis pour voir ici ce qu&apos;ils jouent, regardent et notent.</p>
              <Link href="/amis" className={btnGhost}>Trouver des amis</Link>
            </div>
          )}
        </section>
      </div>

      {forYou.length > 0 && (
        <Rail title="🎮 Jeux pour toi" hint={favGenres.length ? `D'après tes genres préférés : ${favGenres.map((id) => GENRES.find((g) => g.id === id)?.fr).filter(Boolean).join(", ")}` : "Des incontournables très bien notés"} action={seeAll("/jeux")}>
          {forYou.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} sub="rating" /></div>)}
        </Rail>
      )}
      {films.length > 0 && <Rail title="🎬 Films tendance" hint="Ceux dont tout le monde parle cette semaine" action={seeAll("/films")}>{mediaRail(films)}</Rail>}
      {news.length > 0 && (
        <Rail title="🎮 Nouvelles sorties" hint="Les jeux sortis ces dernières semaines" action={seeAll("/jeux")}>
          {news.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} status={owned.get(g.igdb_id)} sub="date" /></div>)}
        </Rail>
      )}
      {series.length > 0 && <Rail title="📺 Séries du moment" hint="Les séries les plus suivies cette semaine" action={seeAll("/series")}>{mediaRail(series)}</Rail>}
      {animes.length > 0 && <Rail title="🌸 Animés en ce moment" hint="Ceux qui passent en ce moment" action={seeAll("/animes")}>{mediaRail(animes)}</Rail>}
      {soon.length > 0 && (
        <Rail title="🎮 Jeux les plus attendus" hint="Les sorties à venir les plus suivies" action={seeAll("/jeux")}>
          {soon.map((g) => <div key={g.igdb_id} className={railItem}><CatalogCard g={g} status={owned.get(g.igdb_id)} sub="date" badge={g.release_date ? <Countdown at={g.release_date} /> : null} /></div>)}
        </Rail>
      )}
      {filmsSoon.length > 0 && <Rail title="🎬 Films les plus attendus" hint="Bientôt au cinéma ou en streaming" action={seeAll("/films")}>{mediaRail(filmsSoon, "date")}</Rail>}

      <p className="mt-10 text-center text-[11px] text-faint">Jeux : IGDB.com · Films, séries et animés : TMDB (themoviedb.org), utilisé sans être approuvé ni certifié par TMDB.</p>
    </div>
  );
}
