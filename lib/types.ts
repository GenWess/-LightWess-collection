export type Game = {
  id: string;
  igdb_id: number | null;
  steam_appid: number | null;
  slug: string | null;
  name: string;
  cover_url: string | null;
  banner_url: string | null;
  release_year: number | null;
  genres: string[];
  platforms: string[];
  summary: string | null;
  summary_fr?: string | null;
  avg_hours: number | null;
  dominant_color: string | null;
};

export type Status = "a_faire" | "en_cours" | "joue" | "termine" | "platine" | "abandonne";

export type UserGame = {
  id: string;
  user_id: string;
  game_id: string;
  status: Status;
  rating: number | null;
  scores: Record<string, number>;
  difficulty: number | null;
  review: string | null;
  has_spoilers: boolean;
  spoiler_text?: string | null;
  started_on: string | null;
  finished_on: string | null;
  playtime_hours: number | null;
  platform: string | null;
  top_rank: number | null;
  source: "manual" | "steam" | "swipe";
  created_at: string;
  updated_at: string;
};

export type MiniProfile = {
  id: string;
  handle: string | null;
  display_name: string | null;
  avatar_url: string | null;
  accent_color: string;
};

export const STATUSES: { key: Status; label: string; short: string }[] = [
  { key: "a_faire", label: "À faire", short: "À faire" },
  { key: "en_cours", label: "En cours", short: "En cours" },
  { key: "joue", label: "Joué (jeu sans fin)", short: "∞ Joué" },
  { key: "termine", label: "Terminé", short: "Terminé" },
  { key: "platine", label: "Platine / 100 %", short: "Platine" },
  { key: "abandonne", label: "Abandonné", short: "Abandonné" },
];
export const STATUS_LABEL: Record<Status, string> = Object.fromEntries(STATUSES.map((s) => [s.key, s.label])) as Record<Status, string>;

export const CATEGORIES: { key: string; label: string }[] = [
  { key: "graphismes", label: "Graphismes" },
  { key: "histoire", label: "Histoire" },
  { key: "gameplay", label: "Gameplay" },
  { key: "ambiance", label: "Ambiance & son" },
  { key: "duree", label: "Durée de vie" },
];

export const PLATFORMS = [
  "PC", "PlayStation 5", "PlayStation 4", "Xbox Series", "Xbox One", "Switch", "Switch 2", "Steam Deck", "Mobile",
  // Rétro
  "PlayStation 3", "PlayStation 2", "PlayStation 1", "PSP", "PS Vita", "Xbox 360", "Xbox", "Wii U", "Wii", "GameCube", "Nintendo 64",
  "Super Nintendo", "NES", "3DS", "DS", "Game Boy Advance", "Game Boy", "Mega Drive", "Dreamcast", "Saturn", "Autre",
];

/** Couleur de repli stable à partir d'un texte (quand le jeu n'a pas encore de couleur). */
export function colorFromText(s: string): string {
  let h = 0;
  for (const c of s) h = (h * 33 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 58%)`;
}

/** Genres IGDB (en anglais) → français. */
const GENRES_FR: Record<string, string> = {
  "Role-playing (RPG)": "RPG", "Adventure": "Aventure", "Shooter": "Tir", "Platform": "Plateforme", "Puzzle": "Réflexion",
  "Racing": "Course", "Real Time Strategy (RTS)": "Stratégie temps réel", "Strategy": "Stratégie", "Simulator": "Simulation",
  "Sport": "Sport", "Fighting": "Combat", "Hack and slash/Beat 'em up": "Beat'em all", "Turn-based strategy (TBS)": "Stratégie au tour par tour",
  "Tactical": "Tactique", "Indie": "Indé", "Arcade": "Arcade", "Music": "Musique", "Visual Novel": "Visual novel",
  "Card & Board Game": "Cartes et plateau", "MOBA": "MOBA", "Point-and-click": "Point & click", "Quiz/Trivia": "Quiz", "Pinball": "Flipper",
};
export const genreFr = (g: string) => GENRES_FR[g] ?? g;
