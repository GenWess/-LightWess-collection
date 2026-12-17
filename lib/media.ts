/** Films, séries et animés : types et libellés partagés (serveur + navigateur). */

export type Kind = "film" | "serie" | "anime";
export type TmdbType = "movie" | "tv";
export type MediaStatus = "a_voir" | "en_cours" | "a_jour" | "vu" | "abandonne";

export type Media = {
  id: string;
  tmdb_id: number;
  tmdb_type: TmdbType;
  kind: Kind;
  title: string;
  original_title: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  release_year: number | null;
  genres: string[];
  overview: string | null;
  runtime: number | null;
  seasons: number | null;
  episodes: number | null;
  tmdb_rating: number | null;
  trailer_key: string | null;
  dominant_color: string | null;
};

export type UserMedia = {
  id: string;
  user_id: string;
  media_id: string;
  kind: Kind;
  status: MediaStatus;
  rating: number | null;
  scores: Record<string, number>;
  review: string | null;
  spoiler_text: string | null;
  has_spoilers: boolean;
  started_on: string | null;
  watched_on: string | null;
  platform: string | null;
  top_rank: number | null;
  created_at: string;
  updated_at: string;
};

/** Un titre du catalogue TMDB (pas forcément encore enregistré sur le site). */
export type CardMedia = {
  tmdb_id: number;
  type: TmdbType;
  kind: Kind;
  title: string;
  poster_url: string | null;
  backdrop_url: string | null;
  year: number | null;
  date: string | null;      // AAAA-MM-JJ
  rating: number | null;    // sur 5
  genres: string[];
  overview?: string;
  /** Déjà enregistré sur le site : on ouvre directement sa fiche. */
  local_id?: string;
};

export const KINDS: { key: Kind; label: string; one: string; emoji: string; top: string }[] = [
  { key: "film", label: "Films", one: "film", emoji: "🎬", top: "Top films" },
  { key: "serie", label: "Séries", one: "série", emoji: "📺", top: "Top séries" },
  { key: "anime", label: "Animés", one: "animé", emoji: "🌸", top: "Top animés" },
];
export const KIND: Record<Kind, (typeof KINDS)[number]> = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<Kind, (typeof KINDS)[number]>;
export const isKind = (k: unknown): k is Kind => k === "film" || k === "serie" || k === "anime";

/** Statuts : « À jour » n'existe que pour les séries et animés (on attend la suite). */
export const MEDIA_STATUSES: { key: MediaStatus; label: string; short: string; tvOnly?: boolean }[] = [
  { key: "a_voir", label: "À voir", short: "À voir" },
  { key: "en_cours", label: "En cours", short: "En cours", tvOnly: true },
  { key: "a_jour", label: "À jour (j'attends la suite)", short: "À jour", tvOnly: true },
  { key: "vu", label: "Vu", short: "Vu" },
  { key: "abandonne", label: "Abandonné", short: "Abandonné" },
];
export const MEDIA_STATUS_LABEL: Record<MediaStatus, string> = Object.fromEntries(MEDIA_STATUSES.map((s) => [s.key, s.short])) as Record<MediaStatus, string>;
export const statusesFor = (type: TmdbType) => MEDIA_STATUSES.filter((s) => type === "tv" || !s.tvOnly);
export const isMediaStatus = (s: unknown): s is MediaStatus => MEDIA_STATUSES.some((x) => x.key === s);

/** Les catégories de notes changent selon ce qu'on regarde. */
export const MEDIA_CATEGORIES: Record<Kind, { key: string; label: string }[]> = {
  film: [
    { key: "scenario", label: "Scénario" },
    { key: "realisation", label: "Réalisation & image" },
    { key: "acteurs", label: "Acteurs" },
    { key: "musique", label: "Musique & son" },
    { key: "emotion", label: "Émotion" },
  ],
  serie: [
    { key: "scenario", label: "Scénario" },
    { key: "personnages", label: "Personnages & acteurs" },
    { key: "rythme", label: "Rythme" },
    { key: "realisation", label: "Réalisation & image" },
    { key: "emotion", label: "Émotion" },
  ],
  anime: [
    { key: "scenario", label: "Scénario" },
    { key: "animation", label: "Animation & dessin" },
    { key: "personnages", label: "Personnages" },
    { key: "musique", label: "Musique & openings" },
    { key: "emotion", label: "Émotion" },
  ],
};

export const WATCH_PLATFORMS = ["Cinéma", "Netflix", "Prime Video", "Disney+", "Canal+", "Max", "Apple TV+", "Crunchyroll", "ADN", "Paramount+", "TV / replay", "DVD / Blu-ray", "Autre"];

/** Genres TMDB (identifiants stables) en français. */
export const MOVIE_GENRES: { id: number; fr: string }[] = [
  { id: 28, fr: "Action" }, { id: 12, fr: "Aventure" }, { id: 35, fr: "Comédie" }, { id: 18, fr: "Drame" },
  { id: 878, fr: "Science-fiction" }, { id: 14, fr: "Fantastique" }, { id: 27, fr: "Horreur" }, { id: 53, fr: "Thriller" },
  { id: 80, fr: "Crime" }, { id: 9648, fr: "Mystère" }, { id: 10749, fr: "Romance" }, { id: 16, fr: "Animation" },
  { id: 10751, fr: "Familial" }, { id: 36, fr: "Histoire" }, { id: 10752, fr: "Guerre" }, { id: 99, fr: "Documentaire" },
  { id: 10402, fr: "Musique" }, { id: 37, fr: "Western" },
];
export const TV_GENRES: { id: number; fr: string }[] = [
  { id: 10759, fr: "Action & aventure" }, { id: 35, fr: "Comédie" }, { id: 18, fr: "Drame" }, { id: 10765, fr: "SF & fantastique" },
  { id: 80, fr: "Crime" }, { id: 9648, fr: "Mystère" }, { id: 16, fr: "Animation" }, { id: 10751, fr: "Familial" },
  { id: 99, fr: "Documentaire" }, { id: 10764, fr: "Téléréalité" }, { id: 10768, fr: "Guerre & politique" }, { id: 10762, fr: "Enfants" },
  { id: 37, fr: "Western" },
];
/** Genres proposés comme filtres pour chaque rubrique. */
export const GENRES_FOR: Record<Kind, { id: number; fr: string }[]> = {
  film: MOVIE_GENRES.filter((g) => g.id !== 16),
  serie: TV_GENRES.filter((g) => g.id !== 16 && g.id !== 10762),
  anime: TV_GENRES.filter((g) => [10759, 35, 18, 10765, 9648, 80, 10751].includes(g.id)),
};
const ALL_GENRES = new Map<number, string>([...MOVIE_GENRES, ...TV_GENRES].map((g) => [g.id, g.fr]));
export const genreName = (id: number) => ALL_GENRES.get(id) ?? null;

export const mediaKey = (type: TmdbType, tmdbId: number) => `${type}:${tmdbId}`;
export const mediaHref = (m: Pick<CardMedia, "type" | "tmdb_id" | "local_id">) => (m.local_id ? `/ecran/${m.local_id}` : `/api/media/open/${m.type}/${m.tmdb_id}`);

/** Durée lisible : « 2 h 28 ». */
export const fmtRuntime = (min: number | null) => (!min ? null : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);

/** Convertit une fiche enregistrée en carte. */
export const mediaToCard = (m: Media): CardMedia => ({
  tmdb_id: m.tmdb_id, type: m.tmdb_type, kind: m.kind, title: m.title, poster_url: m.poster_url, backdrop_url: m.backdrop_url,
  year: m.release_year, date: m.release_date, rating: m.tmdb_rating, genres: m.genres, local_id: m.id,
});

/** Largeur d'une affiche dans une rangée qui défile. */
export const railItem = "w-[38%] shrink-0 snap-start sm:w-[150px] lg:w-[168px]";

/** Chaque rubrique a sa propre page dans le menu. */
export const KIND_PATH: Record<Kind, string> = { film: "/films", serie: "/series", anime: "/animes" };
