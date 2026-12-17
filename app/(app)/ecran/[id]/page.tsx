import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import { Rail } from "@/components/CatalogCard";
import Glow from "@/components/Glow";
import MediaCard, { Poster } from "@/components/MediaCard";
import ReviewText from "@/components/ReviewText";
import { Stars } from "@/components/Stars";
import { fmtNote } from "@/lib/rating";
import { KIND, MEDIA_CATEGORIES, MEDIA_STATUS_LABEL, fmtRuntime, mediaKey, railItem, type Media, type MediaStatus, type UserMedia } from "@/lib/media";
import { getSessionProfile } from "@/lib/supabase/server";
import { details, toCard, toMediaRow, tmdbReady } from "@/lib/tmdb";
import type { MiniProfile } from "@/lib/types";
import FoldEditor from "../../jeu/[id]/FoldEditor";
import MediaEditor from "./MediaEditor";
import KindChanger from "./KindChanger";
import QuickSearch from "@/components/QuickSearch";
import KindSwitch from "../../ecrans/KindSwitch";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ de?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Introuvable" };
  const { supabase } = await getSessionProfile();
  const { data } = await supabase.from("media").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Fiche" };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fmtDate = (d: string) => new Date(d + (d.length === 10 ? "T12:00:00" : "")).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const FRIEND_VERB: Record<MediaStatus, string> = { a_voir: "veut le voir", en_cours: "est dessus", a_jour: "est à jour", vu: "l'a vu", abandonne: "a lâché" };

type Row = UserMedia & { profile: MiniProfile; isFriend: boolean };

export default async function MediaPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { de } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await getSessionProfile();

  const { data } = await supabase.from("media").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  let m = data as Media & { updated_at: string };
  const k = KIND[m.kind];

  const [{ data: mine }, { data: others }, { data: friends }, { data: tops }, { data: site }, extra] = await Promise.all([
    supabase.from("user_media").select("*").eq("media_id", id).eq("user_id", user!.id).maybeSingle(),
    supabase.from("user_media").select("*, profile:profiles(id,handle,display_name,avatar_url,accent_color)").eq("media_id", id).neq("user_id", user!.id).order("updated_at", { ascending: false }).limit(200),
    supabase.rpc("my_friends"),
    supabase.from("user_media").select("top_rank, media_id").eq("user_id", user!.id).eq("kind", m.kind).not("top_rank", "is", null),
    supabase.rpc("media_site_stats", { p_media: id }),
    tmdbReady() ? details(m.tmdb_type, m.tmdb_id).catch(() => null) : Promise.resolve(null),
  ]);

  // La fiche est rafraîchie de temps en temps (nouvelle saison, affiche, bande-annonce…).
  if (extra && Date.now() - new Date(m.updated_at).getTime() > 7 * 86400000) {
    const row = toMediaRow(extra, m.tmdb_type);
    const { kind: _k, ...rest } = row; // le classement film/série/animé ne change pas
    void _k;
    await supabase.from("media").update(rest).eq("id", id).then(() => null, () => null);
    m = { ...m, ...rest };
  }

  const friendIds = new Set(((friends ?? []) as { friend_id: string }[]).map((f) => f.friend_id));
  const rows: Row[] = ((others ?? []) as (UserMedia & { profile: MiniProfile })[]).map((r) => ({ ...r, isFriend: friendIds.has(r.user_id) }));
  const rated = rows.filter((r) => r.rating != null);
  const friendRated = rated.filter((r) => r.isFriend);
  const friendAvg = avg(friendRated.map((r) => Number(r.rating)));
  const st = ((site ?? []) as { avg_rating: number | null; raters: number; members: number }[])[0];
  const cats = MEDIA_CATEGORIES[m.kind];
  const catSource = friendRated.length ? friendRated : rated;
  const catAvgs = cats.map((c) => ({ ...c, v: avg(catSource.map((r) => r.scores?.[c.key]).filter((x): x is number => typeof x === "number")) }));
  const friendsWithIt = rows.filter((r) => r.isFriend);

  let focus = de ? rows.find((r) => r.profile.handle?.toLowerCase() === de.toLowerCase()) ?? null : null;
  if (de && !focus) {
    const { data: who } = await supabase.from("profiles").select("id,handle,display_name,avatar_url,accent_color").eq("handle", de.toLowerCase()).maybeSingle();
    if (who && who.id !== user!.id) {
      const { data: theirs } = await supabase.from("user_media").select("*").eq("user_id", who.id).eq("media_id", id).maybeSingle();
      if (theirs) focus = { ...(theirs as UserMedia), profile: who as MiniProfile, isFriend: friendIds.has(who.id) };
    }
  }

  const reviews = rows.filter((r) => r.rating != null || r.review || r.spoiler_text).sort((a, b) => Number(b.isFriend) - Number(a.isFriend));
  const recos = (extra?.recommendations?.results ?? []).map((x) => toCard(x, m.tmdb_type)).filter((x) => x.poster_url).slice(0, 18);
  const cast = (extra?.credits?.cast ?? []).slice(0, 8);
  const director = m.tmdb_type === "movie" ? extra?.credits?.crew?.find((c) => c.job === "Director")?.name : extra?.created_by?.map((c) => c.name).join(", ");
  const facts = [
    m.release_year,
    ...m.genres.slice(0, 3),
    m.tmdb_type === "movie" ? fmtRuntime(m.runtime) : [m.seasons ? `${m.seasons} saison${m.seasons > 1 ? "s" : ""}` : null, m.episodes ? `${m.episodes} épisodes` : null].filter(Boolean).join(", "),
  ].filter(Boolean);

  return (
    <div className="fade-up">
      <Glow color={m.dominant_color} image={m.poster_url} />
      {/* Passer à un autre titre ou à une autre rubrique sans revenir en arrière */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <KindSwitch kind={m.kind} />
        <div className="min-w-0 flex-1"><QuickSearch mode="media" placeholder="Chercher un autre film, série ou animé…" /></div>
      </div>

      <section className="relative overflow-hidden rounded-[28px] border border-line">
        {m.backdrop_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.backdrop_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/75 to-night/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-night/70 to-transparent" />
        <div className="relative grid gap-6 p-5 sm:grid-cols-[190px_1fr] sm:items-end sm:p-8">
          <Poster m={m} className="w-36 shadow-2xl sm:w-full" fs={40} priority />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink2">
              {facts.join(" · ")}
            </p>
            <h1 className="mt-1 text-balance text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.03]">{m.title}</h1>
            {m.original_title && m.original_title !== m.title && <p className="text-sm text-mute">{m.original_title}</p>}
            <div className="mt-3"><KindChanger mediaId={m.id} kind={m.kind} type={m.tmdb_type} /></div>
            {director && <p className="mt-2 text-sm text-mute">{m.tmdb_type === "movie" ? "Réalisé par" : "Créé par"} <span className="font-semibold text-ink2">{director}</span></p>}
            <div className="mt-4 flex flex-wrap gap-x-7 gap-y-3">
              <div><b className="block font-display text-3xl text-violet-hi">{friendAvg != null ? fmtNote(Math.round(friendAvg * 10) / 10) : "–"}</b><span className="text-xs text-mute">moyenne amis</span></div>
              <div><b className="block font-display text-3xl">{st?.avg_rating != null ? fmtNote(Math.round(Number(st.avg_rating) * 10) / 10) : "–"}</b><span className="text-xs text-mute">sur Lightwess</span></div>
              <div><b className="block font-display text-3xl">{st?.members ?? 0}</b><span className="text-xs text-mute">membres l&apos;ont</span></div>
              <div><b className="block font-display text-3xl">{m.tmdb_rating != null ? fmtNote(Number(m.tmdb_rating)) : "–"}</b><span className="text-xs text-mute">note du public</span></div>
            </div>
            {m.trailer_key && (
              <a href={`https://www.youtube.com/watch?v=${m.trailer_key}`} target="_blank" rel="noopener noreferrer"
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/20 bg-black/35 px-4 font-semibold backdrop-blur transition hover:bg-black/55">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
                Bande-annonce
              </a>
            )}
          </div>
        </div>
      </section>

      {focus && (
        <section className="mt-6 rounded-3xl border p-5 sm:p-6" style={{ borderColor: (focus.profile.accent_color || "#8b5cf6") + "66", background: `linear-gradient(135deg, ${(focus.profile.accent_color || "#8b5cf6")}1f, transparent 60%), var(--color-card)` }}>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/u/${focus.profile.handle}`} className="flex items-center gap-3">
              <Avatar profile={focus.profile} size={48} />
              <span><span className="block text-xs font-semibold uppercase tracking-wider text-mute">L&apos;avis de</span><b className="text-lg hover:underline">{focus.profile.display_name || `@${focus.profile.handle}`}</b></span>
            </Link>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-sm font-semibold">{MEDIA_STATUS_LABEL[focus.status]}</span>
            {focus.rating != null && <span className="ml-auto flex items-center gap-2"><Stars value={Number(focus.rating)} size={18} /><b className="font-display text-2xl">{fmtNote(Number(focus.rating))}</b></span>}
          </div>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {focus.watched_on && <div><dt className="text-xs text-mute">Vu le</dt><dd className="font-semibold">{fmtDate(focus.watched_on)}</dd></div>}
            {focus.platform && <div><dt className="text-xs text-mute">Où</dt><dd className="font-semibold">{focus.platform}</dd></div>}
            {focus.top_rank && <div><dt className="text-xs text-mute">Son {k.top.toLowerCase()}</dt><dd className="font-semibold">N°{focus.top_rank}</dd></div>}
          </dl>
          {Object.keys(focus.scores ?? {}).length > 0 && (
            <div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {cats.filter((c) => typeof focus.scores?.[c.key] === "number").map((c) => (
                <div key={c.key} className="grid grid-cols-[130px_1fr_30px] items-center gap-3 text-sm">
                  <span className="text-mute">{c.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/8"><span className="block h-full rounded-full" style={{ width: `${(focus.scores[c.key] / 5) * 100}%`, background: focus.profile.accent_color || "#8b5cf6" }} /></span>
                  <b className="text-right">{fmtNote(focus.scores[c.key])}</b>
                </div>
              ))}
            </div>
          )}
          <ReviewText r={focus} className="mt-4 text-[15px]" />
        </section>
      )}
      {de && !focus && <p className="mt-6 rounded-2xl border border-line bg-card/70 px-4 py-3 text-sm text-mute">@{de} n&apos;a pas ce titre dans sa vidéothèque (ou elle n&apos;est pas visible pour toi).</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <FoldEditor folded={!!focus && !mine} gameName={m.title} cta="Ajouter à ma vidéothèque" prompt={<>Tu as vu <b className="text-ink">{m.title}</b>, ou tu veux le voir ?</>}>
          <MediaEditor mediaId={m.id} title={m.title} kind={m.kind} type={m.tmdb_type} entry={(mine as UserMedia | null) ?? null}
            topsUsed={((tops ?? []) as { top_rank: number; media_id: string }[]).filter((t) => t.media_id !== m.id).map((t) => t.top_rank)} />
        </FoldEditor>

        <div className="flex flex-col gap-6">
          {m.overview && (
            <section className="rounded-3xl border border-line bg-card/80 p-5">
              <h2 className="text-lg font-bold">Synopsis</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink2">{m.overview}</p>
            </section>
          )}

          <section className="rounded-3xl border border-line bg-card/80 p-5">
            <h2 className="text-lg font-bold">Notes par catégorie <span className="text-sm font-normal text-mute">{friendRated.length ? "(amis)" : "(tous)"}</span></h2>
            <div className="mt-3 flex flex-col gap-2.5">
              {catAvgs.map((c) => (
                <div key={c.key} className="grid grid-cols-[130px_1fr_34px] items-center gap-3 text-sm">
                  <span className="text-mute">{c.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/8"><span className="block h-full rounded-full bg-violet" style={{ width: `${((c.v ?? 0) / 5) * 100}%` }} /></span>
                  <b className="text-right">{c.v != null ? c.v.toFixed(1).replace(".", ",") : "–"}</b>
                </div>
              ))}
            </div>
          </section>

          {friendsWithIt.length > 0 && (
            <section className="rounded-3xl border border-line bg-card/80 p-5">
              <h2 className="text-lg font-bold">Tes amis et ce {k.one}</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {friendsWithIt.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 text-sm">
                    <a href={`/u/${f.profile.handle}`} className="font-semibold hover:underline">@{f.profile.handle}</a>
                    <span className="text-mute">{FRIEND_VERB[f.status]}</span>
                    {f.rating != null && <Stars value={Number(f.rating)} size={13} />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {cast.length > 0 && (
            <section className="rounded-3xl border border-line bg-card/80 p-5">
              <h2 className="text-lg font-bold">{m.kind === "anime" ? "Voix (VO)" : "Casting"}</h2>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                {cast.map((c) => (
                  <li key={c.name + c.character} className="flex min-w-0 items-center gap-2.5">
                    {c.profile_path
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={`https://image.tmdb.org/t/p/w185${c.profile_path}`} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                      : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-bold">{c.name.charAt(0)}</span>}
                    <span className="min-w-0 text-sm leading-tight"><b className="block truncate">{c.name}</b>{c.character && <span className="block truncate text-xs text-mute">{c.character}</span>}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">Avis des membres <span className="text-base font-normal text-mute">{reviews.length}</span></h2>
        {reviews.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {reviews.map((r) => (
              <article key={r.id} className="rounded-3xl border border-line bg-card/80 p-4">
                <header className="flex flex-wrap items-center gap-2 text-sm">
                  <Link href={`/u/${r.profile.handle}`} className="flex items-center gap-2 font-semibold hover:underline"><Avatar profile={r.profile} size={30} />@{r.profile.handle}</Link>
                  {r.isFriend && <span className="rounded-full bg-violet/20 px-2 py-0.5 text-[11px] font-semibold text-violet-hi">ami</span>}
                  <span className="text-faint">· {MEDIA_STATUS_LABEL[r.status]}</span>
                </header>
                {r.rating != null && <div className="mt-2 flex items-center gap-2"><Stars value={Number(r.rating)} /><b>{fmtNote(Number(r.rating))}</b></div>}
                <ReviewText r={r} className="mt-2" />
              </article>
            ))}
          </div>
        ) : <p className="rounded-3xl border border-line bg-card/70 p-6 text-mute">Aucun avis pour l&apos;instant. Sois le premier !</p>}
      </section>

      {recos.length > 0 && (
        <Rail title="Si tu as aimé, essaie aussi" hint="Des titres proches de celui-ci">
          {recos.map((x) => <div key={mediaKey(x.type, x.tmdb_id)} className={railItem}><MediaCard m={x} /></div>)}
        </Rail>
      )}

      <p className="mt-10 text-center text-[11px] text-faint">Informations et images : TMDB (themoviedb.org)</p>
    </div>
  );
}
