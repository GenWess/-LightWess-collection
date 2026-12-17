import Link from "next/link";
import Avatar from "@/components/Avatar";
import { Rail } from "@/components/CatalogCard";
import MediaCard, { Poster, SoonBadge } from "@/components/MediaCard";
import { btnGhost, btnPrimary } from "@/components/ui";
import { KIND, railItem, mediaHref, mediaKey, mediaToCard, type Kind, type Media, type MediaStatus, type UserMedia } from "@/lib/media";
import { getSessionProfile } from "@/lib/supabase/server";
import { forYou, tmdbReady, topRated, trending, upcoming } from "@/lib/tmdb";
import type { MiniProfile } from "@/lib/types";
import { HeroBackdrop } from "../accueil/HomeBits";
import QuickSearch from "@/components/QuickSearch";
import KindSwitch from "./KindSwitch";
import MediaBrowse from "./MediaBrowse";


const VERB: Record<MediaStatus, string> = { a_voir: "veut voir", en_cours: "regarde", a_jour: "est à jour sur", vu: "a vu", abandonne: "a lâché" };
const ago = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} j`;
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

/** Page d'une rubrique (Films, Séries ou Animés) : recherche en haut, rangées, puis « Parcourir ». */
export default async function Hub({ kind, erreur }: { kind: Kind; erreur?: string }) {
  const k = KIND[kind];
  const { supabase, user, profile } = await getSessionProfile();
  const me = user!.id;

  const [{ data: mineData }, { data: friends }, { data: topIds }] = await Promise.all([
    supabase.from("user_media").select("status, rating, media:media(id, tmdb_id, tmdb_type, kind)").eq("user_id", me),
    supabase.rpc("my_friends"),
    supabase.rpc("media_top_rated", { p_kind: kind, lim: 24 }),
  ]);
  const mine = ((mineData ?? []) as unknown as { status: MediaStatus; rating: number | null; media: Pick<Media, "id" | "tmdb_id" | "tmdb_type" | "kind"> | null }[]).filter((m) => m.media);
  const owned: Record<string, MediaStatus> = Object.fromEntries(mine.map((m) => [mediaKey(m.media!.tmdb_type, m.media!.tmdb_id), m.status]));
  const seen = new Set(Object.keys(owned));
  const seeds = mine.filter((m) => m.media!.kind === kind && Number(m.rating ?? 0) >= 3.5)
    .sort((a, b) => Number(b.rating) - Number(a.rating))
    .map((m) => ({ type: m.media!.tmdb_type, tmdb_id: m.media!.tmdb_id, rating: Number(m.rating) }));
  const friendIds = ((friends ?? []) as { friend_id: string }[]).map((f) => f.friend_id);
  const tops = (topIds ?? []) as { media_id: string; avg_rating: number; raters: number }[];

  const ready = tmdbReady();
  const [trend, soon, best, picks, { data: acts }, { data: topMedia }] = await Promise.all([
    ready ? trending(kind) : [],
    ready ? upcoming(kind) : [],
    ready ? topRated(kind) : [],
    ready ? forYou(kind, seeds, seen) : [],
    friendIds.length
      ? supabase.from("user_media").select("id, status, rating, updated_at, media:media!inner(id, title, poster_url, backdrop_url, kind, tmdb_id, tmdb_type), profile:profiles(id,handle,display_name,avatar_url,accent_color)")
        .in("user_id", friendIds).eq("media.kind", kind).order("updated_at", { ascending: false }).limit(8)
      : Promise.resolve({ data: [] }),
    tops.length ? supabase.from("media").select("*").in("id", tops.map((t) => t.media_id)) : Promise.resolve({ data: [] }),
  ]);

  const activity = (acts ?? []) as unknown as (Pick<UserMedia, "id" | "status" | "rating" | "updated_at"> & { media: Media; profile: MiniProfile })[];
  const byId = new Map(((topMedia ?? []) as Media[]).map((m) => [m.id, m]));
  const lwBest = tops.filter((t) => byId.has(t.media_id)).map((t) => ({ m: byId.get(t.media_id)!, ...t }));
  const hero = trend.find((x) => x.backdrop_url && x.overview) ?? trend.find((x) => x.backdrop_url);
  const myCount = mine.filter((m) => m.media!.kind === kind && m.status === "vu").length;

  return (
    <div className="fade-up">
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-mute">{kind === "film" ? "Au cinéma, en streaming, les classiques" : kind === "serie" ? "Celles qu'on regarde, celles qu'on attend" : "Japanimation, saison après saison"}</p>
          <h1 className="text-[clamp(28px,4vw,40px)] font-bold leading-tight">{k.emoji} {k.label}</h1>
        </div>
        <KindSwitch kind={kind} />
      </div>
      {ready && <div className="mb-5"><QuickSearch mode="media" kind={kind} placeholder={`Chercher un ${k.one}…`} /></div>}

      {erreur && <p className="mb-4 rounded-2xl border border-no/30 bg-no/10 px-4 py-3 text-sm">Impossible d&apos;ouvrir ce titre pour l&apos;instant. Réessaie dans un moment.</p>}

      {!ready ? (
        <div className="rounded-[30px] border border-violet/30 bg-violet/[.07] p-6">
          <p className="text-lg font-bold">Il manque la clé du catalogue (TMDB)</p>
          <p className="mt-2 max-w-[65ch] text-ink2">Les affiches, dates et recommandations viennent de TMDB, gratuit. Crée un compte sur themoviedb.org, demande une clé d&apos;API dans tes paramètres, puis ajoute-la dans Vercel sous le nom <code className="rounded bg-white/10 px-1.5">TMDB_API_KEY</code> et redéploie.</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          {/* À l'affiche */}
          <section className="relative isolate flex min-h-[320px] flex-col justify-end overflow-hidden rounded-[30px] border border-white/10 p-5 sm:min-h-[380px] sm:p-7">
            {hero?.backdrop_url && <HeroBackdrop src={hero.backdrop_url} />}
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/65 to-night/5" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night/85 via-night/20 to-transparent" />
            {hero ? (
              <>
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-hi">{kind === "anime" ? "En ce moment" : "Tendance cette semaine"}</span>
                <h2 className="mt-1 max-w-[20ch] text-balance font-display text-[clamp(30px,4.6vw,52px)] font-bold leading-[1.0]">{hero.title}</h2>
                <p className="mt-2 text-sm font-semibold text-ink2">{[hero.year, ...hero.genres.slice(0, 2)].filter(Boolean).join(" · ")}{hero.rating ? <span className="text-[#FFD45C]"> · ★ {hero.rating.toFixed(1)}</span> : null}</p>
                {hero.overview && <p className="mt-2 line-clamp-2 max-w-[56ch] text-sm text-ink2/90">{hero.overview}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={mediaHref(hero)} className={btnPrimary}>Voir la fiche</a>
                  <Link href="/importer" className={`${btnGhost} backdrop-blur`}>📥 Importer en vrac</Link>
                  {myCount > 0 && <Link href={`/u/${profile!.handle}/ecrans?kind=${kind}`} className={`${btnGhost} backdrop-blur`}>{myCount} {k.label.toLowerCase()} vus</Link>}
                </div>
              </>
            ) : <p className="text-mute">Le catalogue ne répond pas pour l&apos;instant.</p>}
          </section>

          {/* Ce que regardent les amis */}
          <section className="flex flex-col rounded-[30px] border border-line bg-card/80 p-5 backdrop-blur">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" /></span>
              Tes amis et les {k.label.toLowerCase()}
            </h2>
            {activity.length ? (
              <ul className="-mx-2 flex flex-col">
                {activity.map((a) => (
                  <li key={a.id}>
                    <Link href={`/ecran/${a.media.id}?de=${a.profile.handle}`} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-white/5">
                      <span className="relative shrink-0">
                        <Poster m={a.media} className="w-9 rounded-md" fs={9} />
                        <span className="absolute -bottom-1 -right-1.5"><Avatar profile={a.profile} size={20} /></span>
                      </span>
                      <span className="min-w-0 flex-1 text-sm leading-snug">
                        <b>{a.profile.display_name || a.profile.handle}</b> <span className="text-mute">{VERB[a.status]}</span> <b className="text-ink">{a.media.title}</b>
                        {a.rating != null && <span className="text-[#FFD45C]"> · {Number(a.rating).toFixed(1)}★</span>}
                      </span>
                      <span className="shrink-0 text-xs text-faint">{ago(a.updated_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
                <p className="text-mute">{friendIds.length ? `Tes amis n'ont encore rien noté côté ${k.label.toLowerCase()}. Montre l'exemple !` : "Ajoute des amis pour voir ici ce qu'ils regardent et ce qu'ils en pensent."}</p>
                {!friendIds.length && <Link href="/amis" className={btnGhost}>Trouver des amis</Link>}
              </div>
            )}
          </section>
        </div>
      )}

      {picks.length > 0 && (
        <Rail title="Pour toi" hint={`D'après les ${k.label.toLowerCase()} que tu as le mieux notés`}>
          {picks.map((m) => <div key={mediaKey(m.type, m.tmdb_id)} className={railItem}><MediaCard m={m} status={owned[mediaKey(m.type, m.tmdb_id)]} /></div>)}
        </Rail>
      )}
      {ready && !seeds.length && (
        <p className="mt-10 rounded-3xl border border-dashed border-white/15 p-5 text-sm text-mute">
          <b className="text-ink">Des recommandations rien que pour toi&nbsp;:</b> note au moins un {k.one} 3,5★ ou plus, et cette rubrique se remplit avec ce qui ressemble à tes coups de cœur.
        </p>
      )}

      {lwBest.length > 0 && (
        <Rail title="Les mieux notés sur Lightwess" hint="La moyenne des notes des membres">
          {lwBest.map(({ m, avg_rating, raters }, i) => (
            <div key={m.id} className={railItem}>
              <MediaCard m={mediaToCard(m)} status={owned[mediaKey(m.tmdb_type, m.tmdb_id)]}
                badge={<span className="absolute left-2 top-2 z-[2] grid h-8 min-w-8 place-items-center rounded-full bg-black/70 px-2 font-display text-sm font-bold text-white backdrop-blur">{i + 1}</span>}
                line={<><span className="text-[#FFD45C]">★ {Number(avg_rating).toFixed(1)}</span> · {raters} note{raters > 1 ? "s" : ""}</>} />
            </div>
          ))}
        </Rail>
      )}

      {trend.length > 0 && (
        <Rail title={kind === "anime" ? "En ce moment" : "Tendances de la semaine"} hint={kind === "anime" ? "Les animés qui passent en ce moment" : `Les ${k.label.toLowerCase()} dont tout le monde parle`}>
          {trend.map((m) => <div key={mediaKey(m.type, m.tmdb_id)} className={railItem}><MediaCard m={m} status={owned[mediaKey(m.type, m.tmdb_id)]} /></div>)}
        </Rail>
      )}

      {soon.length > 0 && (
        <Rail title="Les plus attendus" hint="Pas encore sortis · les plus suivis d'abord, par date de sortie">
          {soon.map((m) => <div key={mediaKey(m.type, m.tmdb_id)} className={railItem}><MediaCard m={m} status={owned[mediaKey(m.type, m.tmdb_id)]} sub="date" badge={m.date ? <SoonBadge date={m.date} /> : null} /></div>)}
        </Rail>
      )}

      {best.length > 0 && (
        <Rail title="Les mieux notés de tous les temps" hint="Les classiques, d'après des millions de spectateurs">
          {best.map((m) => <div key={mediaKey(m.type, m.tmdb_id)} className={railItem}><MediaCard m={m} status={owned[mediaKey(m.type, m.tmdb_id)]} /></div>)}
        </Rail>
      )}

      {ready && <MediaBrowse key={kind} kind={kind} owned={owned} />}

      <p className="mt-10 text-center text-[11px] text-faint">Affiches, dates et résumés : TMDB (themoviedb.org). Ce site utilise l&apos;API de TMDB sans être approuvé ni certifié par TMDB.</p>
    </div>
  );
}
