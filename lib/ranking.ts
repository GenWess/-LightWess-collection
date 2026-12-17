/** Classement et badges, calculés à partir des fonctions SQL `leaderboard()` (jeux) et `leaderboard_screens()` (films, séries, animés). */
import type { SupabaseClient } from "@supabase/supabase-js";

export type LeaderRow = {
  id: string; handle: string; display_name: string | null; avatar_url: string | null; accent_color: string; role: string;
  games: number; finished: number; platinum: number; hours: number; reviews: number; avg_rating: number | null;
  films: number; series: number; animes: number; screen: number; mreviews: number;
  /** Tout ce qui a été fini ou vu : jeux terminés + films + séries + animés. */
  total: number; allreviews: number;
};

export type Family = "global" | "jeux" | "ecrans";
export const FAMILIES: { key: Family; label: string }[] = [
  { key: "global", label: "🌍 Tout" },
  { key: "jeux", label: "🎮 Jeux" },
  { key: "ecrans", label: "🎬 Écrans" },
];

const h = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} h`;
export const CATS = [
  { key: "total", family: "global", label: "Touche-à-tout", short: "Tout", unit: (v: number) => `${v} fini${v > 1 ? "s" : ""} ou vu${v > 1 ? "s" : ""}`, icon: "🌟", hint: "Jeux terminés + films, séries et animés vus" },
  { key: "allreviews", family: "global", label: "Grande plume", short: "Avis", unit: (v: number) => `${v} avis`, icon: "🖋️", hint: "Tous les avis écrits, jeux et écrans" },
  { key: "hours", family: "jeux", label: "Plus gros joueur", short: "Heures", unit: h, icon: "⏱️", hint: "Heures de jeu" },
  { key: "platinum", family: "jeux", label: "Chasseur de platines", short: "Platines", unit: (v: number) => `${v} platine${v > 1 ? "s" : ""}`, icon: "🏆", hint: "Jeux à 100 %" },
  { key: "games", family: "jeux", label: "Plus grosse collection", short: "Jeux", unit: (v: number) => `${v} jeu${v > 1 ? "x" : ""}`, icon: "📚", hint: "Jeux dans la collection" },
  { key: "finished", family: "jeux", label: "Finisseur", short: "Terminés", unit: (v: number) => `${v} terminé${v > 1 ? "s" : ""}`, icon: "✅", hint: "Jeux terminés" },
  { key: "reviews", family: "jeux", label: "Critique de jeux", short: "Avis jeux", unit: (v: number) => `${v} avis`, icon: "✍️", hint: "Avis écrits sur des jeux" },
  { key: "films", family: "ecrans", label: "Cinéphile", short: "Films", unit: (v: number) => `${v} film${v > 1 ? "s" : ""}`, icon: "🎬", hint: "Films vus" },
  { key: "series", family: "ecrans", label: "Sériephile", short: "Séries", unit: (v: number) => `${v} série${v > 1 ? "s" : ""}`, icon: "📺", hint: "Séries vues ou à jour" },
  { key: "animes", family: "ecrans", label: "Otaku", short: "Animés", unit: (v: number) => `${v} animé${v > 1 ? "s" : ""}`, icon: "🌸", hint: "Animés vus ou à jour" },
  { key: "screen", family: "ecrans", label: "Accro aux écrans", short: "Visionnage", unit: h, icon: "🍿", hint: "Heures devant films, séries et animés (environ)" },
  { key: "mreviews", family: "ecrans", label: "Critique ciné", short: "Avis écrans", unit: (v: number) => `${v} avis`, icon: "🎞️", hint: "Avis écrits sur des films, séries et animés" },
] as const;
export type CatKey = (typeof CATS)[number]["key"];

export function normalize(rows: unknown[], screens: unknown[] = []): LeaderRow[] {
  const sc = new Map((screens as Record<string, unknown>[]).map((x) => [x.id as string, x]));
  return (rows as Record<string, unknown>[]).map((r) => {
    const s = sc.get(r.id as string) ?? {};
    const films = Number(s.films ?? 0), series = Number(s.series ?? 0), animes = Number(s.animes ?? 0);
    const finished = Number(r.finished ?? 0), reviews = Number(r.reviews ?? 0), mreviews = Number(s.media_reviews ?? 0);
    return {
      ...(r as unknown as LeaderRow),
      games: Number(r.games ?? 0), finished, platinum: Number(r.platinum ?? 0),
      hours: Number(r.hours ?? 0), reviews, avg_rating: r.avg_rating == null ? null : Number(r.avg_rating),
      films, series, animes, screen: Math.round(Number(s.screen_minutes ?? 0) / 60), mreviews,
      total: finished + films + series + animes, allreviews: reviews + mreviews,
    };
  });
}

/** Les deux classements (jeux + écrans) réunis. Si la mise à jour 012 n'est pas faite, les écrans restent à 0. */
export async function fetchLeaderboard(supabase: SupabaseClient) {
  const [{ data, error }, { data: screens }] = await Promise.all([supabase.rpc("leaderboard"), supabase.rpc("leaderboard_screens")]);
  return { rows: normalize(data ?? [], screens ?? []), error };
}

/** Classe les joueurs dans une catégorie (ex aequo = même rang). Ceux à 0 ne sont pas classés. */
export function rank(rows: LeaderRow[], key: CatKey) {
  const sorted = rows.filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key] || a.handle.localeCompare(b.handle));
  let last = -1, pos = 0;
  return sorted.map((r, i) => {
    if (r[key] !== last) { pos = i + 1; last = r[key]; }
    return { ...r, pos };
  });
}

export type Badge = { key: string; label: string; icon: string; tone: "gold" | "violet" | "plain"; hint: string };

/** Badges d'un joueur + style de son pseudo (violet / or pour les meilleurs). */
export function badgesFor(id: string, rows: LeaderRow[]): { badges: Badge[]; nameTier: "gold" | "violet" | null } {
  const me = rows.find((r) => r.id === id);
  const badges: Badge[] = [];
  let nameTier: "gold" | "violet" | null = null;
  if (!me) return { badges, nameTier };

  // Podiums : on garde les 4 meilleurs (sinon le profil serait couvert de badges).
  const podiums: (Badge & { pos: number })[] = [];
  for (const c of CATS) {
    const r = rank(rows, c.key).find((x) => x.id === id);
    if (!r || r.pos > 3) continue;
    podiums.push({ pos: r.pos, key: c.key, icon: c.icon, label: r.pos === 1 ? c.label : `Top ${r.pos} · ${c.short}`, tone: r.pos === 1 ? "gold" : "violet", hint: `${r.pos}ᵉ du site · ${c.unit(r[c.key])}` });
    if (c.key === "hours" || c.key === "total") nameTier = r.pos === 1 ? "gold" : nameTier ?? "violet";
    else if (r.pos === 1 && !nameTier) nameTier = "violet";
  }
  podiums.sort((a, b) => a.pos - b.pos).slice(0, 4).forEach(({ pos: _p, ...b }) => { void _p; badges.push(b); });

  const miles: [boolean, Badge][] = [
    [me.finished >= 100, { key: "f100", icon: "💯", label: "100 jeux finis", tone: "plain", hint: "A terminé 100 jeux ou plus" }],
    [me.finished >= 50 && me.finished < 100, { key: "f50", icon: "🎖️", label: "50 jeux finis", tone: "plain", hint: "A terminé 50 jeux ou plus" }],
    [me.finished >= 10 && me.finished < 50, { key: "f10", icon: "🎮", label: "10 jeux finis", tone: "plain", hint: "A terminé 10 jeux ou plus" }],
    [me.platinum >= 5, { key: "p5", icon: "💎", label: "Perfectionniste", tone: "plain", hint: "5 jeux ou plus à 100 %" }],
    [me.hours >= 1000, { key: "h1000", icon: "🔥", label: "1 000 heures", tone: "plain", hint: "Plus de 1 000 heures de jeu" }],
    [me.allreviews >= 10, { key: "r10", icon: "🖋️", label: "Plume", tone: "plain", hint: "10 avis écrits ou plus" }],
    [me.films >= 100, { key: "fi100", icon: "🎞️", label: "100 films", tone: "plain", hint: "100 films vus ou plus" }],
    [me.animes >= 30, { key: "an30", icon: "🍥", label: "Otaku confirmé", tone: "plain", hint: "30 animés vus ou plus" }],
    [me.series >= 30, { key: "se30", icon: "🛋️", label: "Binge-watcher", tone: "plain", hint: "30 séries vues ou plus" }],
  ];
  miles.forEach(([ok, b]) => ok && badges.push(b));
  if (me.role === "admin") badges.unshift({ key: "admin", icon: "🛡️", label: "Modérateur", tone: "plain", hint: "Modère le site" });
  return { badges, nameTier };
}

/** Classes CSS du pseudo selon le rang. */
export const nameClass = (t: "gold" | "violet" | null) =>
  t === "gold" ? "name-gold" : t === "violet" ? "name-violet" : "";
