import type { SupabaseClient } from "@supabase/supabase-js";
import type { MiniProfile } from "./types";

/** Un top 10 « de tout » (animaux, plats, voitures…), en dehors des jeux vidéo. */
export type Top = {
  id: string; user_id: string; theme: string; title: string; emoji: string | null; is_public: boolean;
  created_at: string; updated_at: string;
};
export type TopItem = { position: number; name: string; image_url: string | null; note: string | null };
export type TopSummary = Top & { profile: MiniProfile; count: number; preview: TopItem[] };

export type Theme = { key: string; title: string; emoji: string; hint: string; group: string };

/** Les thèmes proposés. « libre » permet d'inventer le sien. */
export const THEMES: Theme[] = [
  // Vivant & nature
  { key: "animaux", title: "Top 10 animaux", emoji: "🐾", hint: "Panda roux, loutre, lion…", group: "Vivant & nature" },
  { key: "chiens", title: "Top 10 races de chiens", emoji: "🐶", hint: "Golden Retriever, Corgi…", group: "Vivant & nature" },
  { key: "pays", title: "Top 10 pays", emoji: "🌍", hint: "Japon, Italie, Canada…", group: "Vivant & nature" },
  { key: "villes", title: "Top 10 villes", emoji: "🏙️", hint: "Tokyo, Lille, New York…", group: "Vivant & nature" },
  { key: "vacances", title: "Top 10 destinations de vacances", emoji: "🏝️", hint: "Bali, Corse, Islande…", group: "Vivant & nature" },
  // Bouffe
  { key: "repas", title: "Top 10 repas", emoji: "🍝", hint: "Lasagnes, raclette, sushis…", group: "Bouffe" },
  { key: "desserts", title: "Top 10 desserts", emoji: "🍰", hint: "Tiramisu, crêpes, fondant…", group: "Bouffe" },
  { key: "fastfood", title: "Top 10 fast-foods", emoji: "🍔", hint: "Burgers, tacos, kebab…", group: "Bouffe" },
  { key: "snacks", title: "Top 10 snacks & bonbons", emoji: "🍿", hint: "Kinder Bueno, Haribo…", group: "Bouffe" },
  { key: "boissons", title: "Top 10 boissons", emoji: "🥤", hint: "Ice tea, Oasis, chocolat chaud…", group: "Bouffe" },
  { key: "fruits", title: "Top 10 fruits", emoji: "🍓", hint: "Mangue, fraise, litchi…", group: "Bouffe" },
  // Gens
  { key: "celebrites", title: "Top 10 célébrités", emoji: "⭐", hint: "Acteurs, chanteurs, influenceurs…", group: "Les gens" },
  { key: "chanteurs", title: "Top 10 chanteurs & rappeurs", emoji: "🎤", hint: "Tes artistes préférés", group: "Les gens" },
  { key: "acteurs", title: "Top 10 acteurs & actrices", emoji: "🎭", hint: "Omar Sy, Zendaya…", group: "Les gens" },
  { key: "sportifs", title: "Top 10 sportifs", emoji: "🏆", hint: "Mbappé, Wembanyama…", group: "Les gens" },
  { key: "createurs", title: "Top 10 youtubeurs & streamers", emoji: "📹", hint: "Ceux que tu regardes tout le temps", group: "Les gens" },
  // Culture
  { key: "musiques", title: "Top 10 musiques", emoji: "🎵", hint: "Tes sons du moment", group: "Culture" },
  { key: "albums", title: "Top 10 albums", emoji: "💿", hint: "Ceux que tu écoutes en entier", group: "Culture" },
  { key: "films", title: "Top 10 films", emoji: "🎬", hint: "Interstellar, Intouchables…", group: "Culture" },
  { key: "series", title: "Top 10 séries", emoji: "📺", hint: "Breaking Bad, Arcane…", group: "Culture" },
  { key: "animes", title: "Top 10 animés", emoji: "🍥", hint: "One Piece, Frieren…", group: "Culture" },
  { key: "mangas", title: "Top 10 mangas", emoji: "📚", hint: "Berserk, Naruto…", group: "Culture" },
  { key: "dessins_animes", title: "Top 10 dessins animés", emoji: "🧸", hint: "Ceux de ton enfance", group: "Culture" },
  { key: "livres", title: "Top 10 livres", emoji: "📖", hint: "Romans, BD, sagas…", group: "Culture" },
  { key: "heros", title: "Top 10 super-héros & méchants", emoji: "🦸", hint: "Spider-Man, Joker…", group: "Culture" },
  { key: "persos_jv", title: "Top 10 persos de jeux vidéo", emoji: "🎮", hint: "Kratos, Link, Aloy…", group: "Culture" },
  // Objets & trucs
  { key: "voitures", title: "Top 10 voitures", emoji: "🚗", hint: "Porsche 911, Clio 2…", group: "Objets & trucs" },
  { key: "marques", title: "Top 10 marques", emoji: "🏷️", hint: "Nike, Apple, LEGO…", group: "Objets & trucs" },
  { key: "consoles", title: "Top 10 consoles", emoji: "🕹️", hint: "PS2, Game Boy, Switch…", group: "Objets & trucs" },
  { key: "applis", title: "Top 10 applis", emoji: "📱", hint: "Celles que tu ouvres le plus", group: "Objets & trucs" },
  { key: "sports", title: "Top 10 sports", emoji: "🏀", hint: "Basket, foot, escalade…", group: "Objets & trucs" },
  { key: "equipes", title: "Top 10 équipes de sport", emoji: "🏟️", hint: "Clubs de foot, NBA…", group: "Objets & trucs" },
];

export const FREE_THEME: Theme = { key: "libre", title: "Mon top 10", emoji: "✨", hint: "Ce que tu veux", group: "Libre" };
export const themeOf = (key: string) => THEMES.find((t) => t.key === key) ?? FREE_THEME;

/** Charge des tops avec leur auteur, leur nombre d'éléments et les premiers éléments (pour l'aperçu). */
export async function loadTops(supabase: SupabaseClient, filter: { userId?: string; userIds?: string[]; publicOnly?: boolean; limit?: number }): Promise<TopSummary[]> {
  let q = supabase.from("tops").select("*, profile:profiles(id,handle,display_name,avatar_url,accent_color), items:top_items(position,name,image_url,note)")
    .order("updated_at", { ascending: false }).limit(filter.limit ?? 60);
  if (filter.userId) q = q.eq("user_id", filter.userId);
  if (filter.userIds) q = q.in("user_id", filter.userIds.length ? filter.userIds : ["00000000-0000-0000-0000-000000000000"]);
  if (filter.publicOnly) q = q.eq("is_public", true);
  const { data, error } = await q;
  if (error) return [];
  return ((data ?? []) as unknown as (Top & { profile: MiniProfile; items: TopItem[] })[]).map(({ items, ...t }) => ({
    ...t,
    count: items.length,
    preview: items.sort((a, b) => a.position - b.position).slice(0, 3),
  }));
}

/** Petite recherche Wikipédia (français) : nom + photo libre de droits pour remplir un top. */
export type WikiHit = { title: string; description: string | null; image: string | null };
export async function searchWiki(q: string, signal?: AbortSignal): Promise<WikiHit[]> {
  const url = "https://fr.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", origin: "*", redirects: "1",
    generator: "search", gsrsearch: q, gsrlimit: "8", gsrnamespace: "0",
    prop: "pageimages|description", piprop: "thumbnail", pithumbsize: "400",
  });
  const r = await fetch(url, { signal });
  if (!r.ok) return [];
  const j = await r.json() as { query?: { pages?: Record<string, { index: number; title: string; description?: string; thumbnail?: { source: string } }> } };
  return Object.values(j.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ title: p.title, description: p.description ?? null, image: p.thumbnail?.source ?? null }));
}
