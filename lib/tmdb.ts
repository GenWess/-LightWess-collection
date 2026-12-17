import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { genreName, type CardMedia, type Kind, type TmdbType } from "./media";

/**
 * Catalogue des films, séries et animés : TMDB (themoviedb.org), en français.
 * Clé gratuite à mettre dans Vercel : TMDB_API_KEY (la « clé d'API » v3,
 * ou le « jeton d'accès en lecture » v4, les deux marchent).
 * Les rubriques sont mises en cache 1 h à 1 jour : rien à mettre à jour à la main.
 */

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";

export const tmdbReady = () => !!(process.env.TMDB_API_KEY || process.env.TMDB_READ_TOKEN || "").trim();

export async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}, revalidate = 3600): Promise<T> {
  const key = (process.env.TMDB_API_KEY || "").trim();
  const token = (process.env.TMDB_READ_TOKEN || "").trim() || (key.startsWith("eyJ") ? key : "");
  if (!key && !token) throw new Error("Clé TMDB manquante (TMDB_API_KEY dans Vercel).");
  const url = new URL(BASE + path);
  url.searchParams.set("language", "fr-FR");
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  if (!token) url.searchParams.set("api_key", key);
  const r = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}`, Accept: "application/json" } : { Accept: "application/json" },
    next: { revalidate },
    signal: AbortSignal.timeout(7000),
  });
  if (r.status === 401) throw new Error("TMDB refuse la clé : vérifie TMDB_API_KEY dans Vercel.");
  if (!r.ok) throw new Error(`TMDB ne répond pas (${r.status}).`);
  return (await r.json()) as T;
}

export const poster = (p?: string | null, size: "w342" | "w500" | "w780" = "w500") => (p ? `${IMG}/${size}${p}` : null);
export const backdrop = (p?: string | null, size: "w780" | "w1280" | "original" = "w1280") => (p ? `${IMG}/${size}${p}` : null);

export type TmdbItem = {
  id: number;
  media_type?: string;
  title?: string; name?: string; original_title?: string; original_name?: string;
  poster_path?: string | null; backdrop_path?: string | null;
  release_date?: string; first_air_date?: string;
  genre_ids?: number[]; genres?: { id: number; name: string }[];
  original_language?: string; origin_country?: string[];
  vote_average?: number; vote_count?: number; popularity?: number;
  overview?: string; adult?: boolean;
};
type Page = { results: TmdbItem[]; total_pages?: number };

/** Un animé = de l'animation venue du Japon. Le reste : film ou série selon le type. */
export function kindOf(it: TmdbItem, type: TmdbType): Kind {
  const ids = it.genre_ids ?? it.genres?.map((g) => g.id) ?? [];
  const jp = it.original_language === "ja" || (it.origin_country ?? []).includes("JP");
  if (ids.includes(16) && jp) return "anime";
  return type === "movie" ? "film" : "serie";
}

export function toCard(it: TmdbItem, type: TmdbType): CardMedia {
  const date = (type === "movie" ? it.release_date : it.first_air_date) || null;
  const ids = it.genre_ids ?? it.genres?.map((g) => g.id) ?? [];
  return {
    tmdb_id: it.id, type, kind: kindOf(it, type),
    title: (type === "movie" ? it.title : it.name) || it.original_title || it.original_name || "Sans titre",
    poster_url: poster(it.poster_path), backdrop_url: backdrop(it.backdrop_path),
    date, year: date ? Number(date.slice(0, 4)) : null,
    rating: it.vote_average && (it.vote_count ?? 0) >= 20 ? Math.round(it.vote_average * 5) / 10 : null,
    genres: ids.filter((g) => g !== 16 || type === "movie").map(genreName).filter((x): x is string => !!x).slice(0, 3),
    overview: it.overview || undefined,
  };
}

const typeFor = (k: Kind): TmdbType => (k === "film" ? "movie" : "tv");
const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
/** Une rubrique ne doit jamais casser la page : en cas de souci, elle est simplement vide. */
const safe = async (fn: () => Promise<CardMedia[]>) => fn().catch(() => [] as CardMedia[]);
const clean = (xs: CardMedia[], kind: Kind) => {
  const seen = new Set<string>();
  return xs.filter((x) => x.kind === kind && x.poster_url && !seen.has(`${x.type}${x.tmdb_id}`) && seen.add(`${x.type}${x.tmdb_id}`));
};
const ANIME = { with_genres: "16", with_original_language: "ja" };

async function pages(path: string, params: Record<string, string | number | undefined>, type: TmdbType, n = 1, revalidate = 3600) {
  const all = await Promise.all(Array.from({ length: n }, (_, i) => tmdb<Page>(path, { ...params, page: i + 1 }, revalidate).catch(() => ({ results: [] }))));
  return all.flatMap((p) => p.results.filter((x) => !x.adult).map((x) => toCard(x, type)));
}

/** Tendances de la semaine (animés : ceux qui passent en ce moment). */
export const trending = (kind: Kind) => safe(async () => {
  if (kind === "anime") return clean(await pages("/discover/tv", { ...ANIME, sort_by: "popularity.desc", "air_date.gte": day(-60), "vote_count.gte": 30 }, "tv", 2), kind);
  const t = typeFor(kind);
  return clean(await pages(`/trending/${t}/week`, {}, t, 2), kind);
});

/** Les mieux notés de tous les temps. */
export const topRated = (kind: Kind) => safe(async () => {
  if (kind === "anime") return clean(await pages("/discover/tv", { ...ANIME, sort_by: "vote_average.desc", "vote_count.gte": 400 }, "tv", 2, 86400), kind);
  const t = typeFor(kind);
  return clean(await pages(`/${t}/top_rated`, {}, t, kind === "serie" ? 3 : 2, 86400), kind);
});

/** Les plus attendus : pas encore sortis, triés par popularité. */
export const upcoming = (kind: Kind) => safe(async () => {
  if (kind === "film") return clean(await pages("/discover/movie", { sort_by: "popularity.desc", "primary_release_date.gte": day(1), "primary_release_date.lte": day(400) }, "movie", 2), kind)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")).slice(0, 24);
  const params = { sort_by: "popularity.desc", "first_air_date.gte": day(1), "first_air_date.lte": day(400), ...(kind === "anime" ? ANIME : {}) };
  return clean(await pages("/discover/tv", params, "tv", 2), kind).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")).slice(0, 24);
});

/** Recherche texte (films + séries + animés), éventuellement limitée à une rubrique. */
export async function search(q: string, kind?: Kind): Promise<CardMedia[]> {
  const res = await tmdb<Page>("/search/multi", { query: q.slice(0, 80), include_adult: "false" }, 600);
  const out = res.results
    .filter((x) => (x.media_type === "movie" || x.media_type === "tv") && !x.adult)
    .map((x) => toCard(x, x.media_type as TmdbType))
    .filter((x) => !kind || x.kind === kind);
  return out.sort((a, b) => Number(!!b.poster_url) - Number(!!a.poster_url));
}

export type DiscoverQuery = { kind: Kind; genre?: number; sort?: string; page?: number };

/** Parcourir une rubrique avec un genre et un tri (comme l'Explorer des jeux). */
export async function discover(o: DiscoverQuery): Promise<CardMedia[]> {
  const t = typeFor(o.kind);
  const dateKey = t === "movie" ? "primary_release_date" : "first_air_date";
  const genres = [o.kind === "anime" ? "16" : "", o.genre ? String(o.genre) : ""].filter(Boolean).join(",");
  const p: Record<string, string | number | undefined> = {
    with_genres: genres || undefined,
    with_original_language: o.kind === "anime" ? "ja" : undefined,
    include_adult: "false",
    page: Math.max(1, Math.min(20, (o.page ?? 0) + 1)),
  };
  const sort = o.sort ?? "popular";
  if (sort === "rating") Object.assign(p, { sort_by: "vote_average.desc", "vote_count.gte": t === "movie" ? 800 : 250 });
  else if (sort === "recent") Object.assign(p, { sort_by: `${dateKey}.desc`, [`${dateKey}.lte`]: day(), "vote_count.gte": 15 });
  else if (sort === "upcoming") Object.assign(p, { sort_by: "popularity.desc", [`${dateKey}.gte`]: day(1) });
  else Object.assign(p, { sort_by: "popularity.desc", "vote_count.gte": 20 });
  // (Les films/séries d'animation japonaise vont dans « Animés » : « clean » les retire des autres rubriques.)
  const res = await tmdb<Page>(`/discover/${t}`, p, 3600);
  return clean(res.results.filter((x) => !x.adult).map((x) => toCard(x, t)), o.kind);
}

type Details = TmdbItem & {
  runtime?: number; episode_run_time?: number[]; number_of_seasons?: number; number_of_episodes?: number;
  tagline?: string; status?: string;
  videos?: { results: { key: string; site: string; type: string; iso_639_1?: string; official?: boolean }[] };
  recommendations?: Page; similar?: Page;
  credits?: { cast?: { name: string; character?: string; profile_path?: string | null }[]; crew?: { name: string; job: string }[] };
  created_by?: { name: string }[];
};

export async function details(type: TmdbType, id: number) {
  return tmdb<Details>(`/${type}/${id}`, { append_to_response: "videos,recommendations,credits", include_video_language: "fr,en,null" }, 21600);
}

/** Ligne prête pour la table « media ». */
export function toMediaRow(d: Details, type: TmdbType) {
  const c = toCard(d, type);
  const vids = d.videos?.results?.filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")) ?? [];
  const trailer = vids.find((v) => v.iso_639_1 === "fr" && v.type === "Trailer") ?? vids.find((v) => v.type === "Trailer") ?? vids[0];
  return {
    tmdb_id: d.id, tmdb_type: type, kind: c.kind, title: c.title,
    original_title: (type === "movie" ? d.original_title : d.original_name) || null,
    poster_url: c.poster_url, backdrop_url: c.backdrop_url,
    release_date: c.date, release_year: c.year,
    genres: (d.genres ?? []).filter((g) => g.id !== 16 || type === "movie").map((g) => genreName(g.id) ?? g.name).slice(0, 4),
    overview: d.overview || null,
    runtime: type === "movie" ? d.runtime || null : d.episode_run_time?.[0] || null,
    seasons: d.number_of_seasons ?? null, episodes: d.number_of_episodes ?? null,
    tmdb_rating: c.rating, trailer_key: trailer?.key ?? null,
  };
}

/** Enregistre (ou retrouve) un titre TMDB dans la base, sans doublon. */
export async function ensureMedia(supabase: SupabaseClient, type: TmdbType, tmdbId: number): Promise<string> {
  const { data: existing } = await supabase.from("media").select("id").eq("tmdb_type", type).eq("tmdb_id", tmdbId).maybeSingle();
  if (existing) return existing.id as string;
  const d = await details(type, tmdbId);
  const { data, error } = await supabase.from("media").insert(toMediaRow(d, type)).select("id").single();
  if (error) {
    // Ajouté au même moment par quelqu'un d'autre : on relit.
    const { data: again } = await supabase.from("media").select("id").eq("tmdb_type", type).eq("tmdb_id", tmdbId).maybeSingle();
    if (again) return again.id as string;
    throw new Error(error.message);
  }
  return data.id as string;
}

/**
 * Recommandations personnelles : on part des titres que tu as le mieux notés,
 * on regarde ce que TMDB conseille pour chacun, et on garde ce qui revient le plus souvent.
 */
export async function forYou(kind: Kind, seeds: { type: TmdbType; tmdb_id: number; rating: number }[], exclude: Set<string>): Promise<CardMedia[]> {
  if (!seeds.length) return [];
  const picked = seeds.slice(0, 8);
  const lists = await Promise.all(picked.map((s) => tmdb<Page>(`/${s.type}/${s.tmdb_id}/recommendations`, {}, 86400).then((p) => ({ s, p })).catch(() => null)));
  const score = new Map<string, { c: CardMedia; n: number }>();
  for (const l of lists) {
    if (!l) continue;
    l.p.results.slice(0, 20).forEach((it, i) => {
      const c = toCard(it, l.s.type);
      const k = `${c.type}:${c.tmdb_id}`;
      if (c.kind !== kind || !c.poster_url || exclude.has(k)) return;
      const cur = score.get(k) ?? { c, n: 0 };
      cur.n += l.s.rating / 5 + (20 - i) / 40;
      score.set(k, cur);
    });
  }
  return [...score.values()].sort((a, b) => b.n - a.n).map((x) => x.c).slice(0, 24);
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Retrouve un titre écrit à la main (« Akira 1988 ») dans le catalogue.
 * On cherche en français puis en anglais, et on classe : même titre exact, même année, rubrique voulue, popularité.
 */
export async function matchTitle(title: string, year: number | null, kind?: Kind): Promise<CardMedia[]> {
  const q = title.slice(0, 80);
  const [fr, en] = await Promise.all([
    tmdb<Page>("/search/multi", { query: q, include_adult: "false" }, 86400).catch(() => ({ results: [] as TmdbItem[] })),
    tmdb<Page>("/search/multi", { query: q, include_adult: "false", language: "en-US" }, 86400).catch(() => ({ results: [] as TmdbItem[] })),
  ]);
  const byKey = new Map<string, { c: CardMedia; score: number; names: string[] }>();
  [...fr.results, ...en.results].forEach((x, i) => {
    if ((x.media_type !== "movie" && x.media_type !== "tv") || x.adult) return;
    const c = toCard(x, x.media_type);
    const k = `${c.type}:${c.tmdb_id}`;
    const cur = byKey.get(k) ?? { c, score: 0, names: [] };
    cur.names.push(x.title ?? x.name ?? "", x.original_title ?? x.original_name ?? "");
    cur.score = Math.max(cur.score, 20 - (i % 20) * 0.4 + Math.min(10, Math.log10((x.vote_count ?? 0) + 1) * 3));
    byKey.set(k, cur);
  });
  const want = norm(title);
  return [...byKey.values()].map((x) => {
    let s = x.score;
    if (x.names.some((n) => norm(n) === want)) s += 30;
    if (year && x.c.year) s += x.c.year === year ? 40 : Math.abs(x.c.year - year) === 1 ? 15 : -25;
    if (kind && x.c.kind === kind) s += 12;
    if (!x.c.poster_url) s -= 8;
    return { c: x.c, s };
  }).sort((a, b) => b.s - a.s).map((x) => x.c).slice(0, 5);
}
