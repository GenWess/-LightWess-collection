/**
 * Lecture d'une liste « en vrac » de films / séries / animés.
 * Exemples compris :
 *   Your Name 2016 9/10        Akira (1988) 4,5        Le Voyage de Chihiro - 5★
 *   Perfect Blue 1997 ★★★★½    Paprika : 8              Jujutsu Kaisen 4.5/5
 *   1. Spirited Away (2001)    - Ghost in the Shell 1995 ★★★★
 */
export type BulkEntry = { raw: string; title: string; year: number | null; rating: number | null; watched?: string | null };

const half = (v: number) => Math.min(5, Math.max(0.5, Math.round(v * 2) / 2));

export function parseRating(s: string, strict = false): { rating: number | null; rest: string } {
  let rest = s;
  let rating: number | null = null;
  // « 4,5★ » ou « 5 ⭐ » : un chiffre suivi d'une étoile.
  const numStar = rest.match(/(\d(?:[.,]\d)?)\s*[★⭐]\s*$/u);
  if (numStar) {
    const v = Number(numStar[1].replace(",", "."));
    if (v > 0 && v <= 5) return { rating: half(v), rest: rest.slice(0, numStar.index).trim() };
  }
  // Étoiles dessinées : ★★★½, ****
  const stars = rest.match(/([★⭐*]{1,5})\s*(½|1\/2|,5|\.5)?\s*$/u);
  if (stars && !/^\*+$/.test(rest.trim())) {
    rating = half([...stars[1]].length + (stars[2] ? 0.5 : 0));
    return { rating, rest: rest.slice(0, stars.index).trim() };
  }
  // 9/10, 4.5/5, 8,5 / 10
  const frac = rest.match(/(\d{1,2}(?:[.,]\d)?)\s*\/\s*(10|5|20|100)\s*(?:★|⭐|étoiles?)?\s*$/i);
  if (frac) {
    const v = Number(frac[1].replace(",", ".")), max = Number(frac[2]);
    if (v <= max) rating = half((v / max) * 5);
    return { rating, rest: rest.slice(0, frac.index).trim() };
  }
  // 4,5★, 4 étoiles, note : 8, ou un nombre seul en fin de ligne (≤ 10, et pas une année)
  // En mode « strict » (jeux : « Metal Gear Solid 3 »), un chiffre seul n'est une note que s'il est séparé du titre.
  const num = rest.match(strict
    ? /(?:[:\-–—|(,]\s*)(\d{1,2}(?:[.,]\d)?)\s*(?:★|⭐|étoiles?|stars?|pts?)?\s*\)?\s*$|\s(\d(?:[.,]5))\s*$/i
    : /(?:^|[\s:\-–—|(])(\d{1,2}(?:[.,]\d)?)\s*(?:★|⭐|étoiles?|stars?|pts?)?\s*\)?\s*$/i);
  if (num) {
    const v = Number((num[1] ?? num[2]).replace(",", "."));
    if (v > 0 && v <= 10) {
      rating = half(v > 5 ? v / 2 : v);
      return { rating, rest: rest.slice(0, num.index! + (num[0].length - num[0].trimStart().length)).trim() };
    }
  }
  return { rating, rest };
}

export function parseLine(raw: string, strict = false): BulkEntry | null {
  let s = raw.replace(/\t/g, " ").trim();
  if (!s) return null;
  s = s.replace(/^\s*(?:\d{1,3}\s*[.)\-–]\s+|[-•*·▪►]\s+)/, ""); // puces et numéros de liste
  const r = parseRating(s, strict);
  s = r.rest.replace(/[\s:\-–—|,;]+$/, "");
  // Année : la dernière année plausible (entre parenthèses ou séparée), jamais tout le titre (« 1917 »).
  let year: number | null = null;
  const y = s.match(/^(.*\S)\s*[([]?\s*((?:18|19|20)\d{2})\s*[)\]]?$/);
  if (y && y[1].replace(/[\s:\-–—|,;([]+$/, "").length > 0) {
    const n = Number(y[2]);
    if (n >= 1880 && n <= new Date().getFullYear() + 2) { year = n; s = y[1]; }
  }
  const title = s.replace(/[\s:\-–—|,;([]+$/, "").replace(/^["'«“\s]+|["'»”\s]+$/g, "").trim();
  if (title.length < 1 || /^\d+$/.test(title) && title.length < 3) return null;
  return { raw, title, year, rating: r.rating };
}

export const parseBulk = (text: string) => text.split(/\r?\n/).map((l) => parseLine(l)).filter((x): x is BulkEntry => !!x).slice(0, 300);

/** Petit lecteur CSV (guillemets compris). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/**
 * Export Letterboxd (Réglages → Import & Export → Export your data) :
 * ratings.csv, diary.csv ou watched.csv. Colonnes : Date, Name, Year, (Rating), (Watched Date).
 */
export function parseLetterboxd(text: string): BulkEntry[] {
  const rows = csvRows(text.replace(/^\uFEFF/, ""));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  const iName = col("name"), iYear = col("year"), iRating = col("rating"), iWatched = col("watched date"), iDate = col("date");
  if (iName < 0) return [];
  const seen = new Map<string, BulkEntry>();
  for (const r of rows.slice(1)) {
    const title = (r[iName] ?? "").trim();
    if (!title) continue;
    const year = Number(r[iYear]) || null;
    const rating = iRating >= 0 && r[iRating] ? half(Number(r[iRating])) : null;
    const watched = (iWatched >= 0 ? r[iWatched] : iDate >= 0 ? r[iDate] : "")?.trim() || null;
    const key = `${title.toLowerCase()}|${year}`;
    const prev = seen.get(key);
    // Revu plusieurs fois : on garde la note la plus récente et le premier visionnage.
    seen.set(key, { raw: `${title} (${year ?? "?"})`, title, year, rating: rating ?? prev?.rating ?? null, watched: prev?.watched ?? (watched && /^\d{4}-\d{2}-\d{2}$/.test(watched) ? watched : null) });
  }
  return [...seen.values()].slice(0, 1000);
}

/* ————————————————————— Jeux vidéo ————————————————————— */

/** Consoles reconnues dans une ligne (ordre : les plus précises d'abord). */
const CONSOLES: [RegExp, string][] = [
  [/\b(ps ?5|playstation ?5)\b/i, "PlayStation 5"], [/\b(ps ?4|playstation ?4)\b/i, "PlayStation 4"],
  [/\b(ps ?3|playstation ?3)\b/i, "PlayStation 3"], [/\b(ps ?2|playstation ?2)\b/i, "PlayStation 2"],
  [/\b(ps ?1|psx|ps one|playstation ?1?)\b/i, "PlayStation 1"], [/\b(ps ?vita|vita)\b/i, "PS Vita"], [/\bpsp\b/i, "PSP"],
  [/\bxbox ?(series ?[xs]?|sx)\b/i, "Xbox Series"], [/\bxbox ?one\b/i, "Xbox One"], [/\bxbox ?360\b/i, "Xbox 360"], [/\bxbox\b/i, "Xbox"],
  [/\bswitch ?2\b/i, "Switch 2"], [/\b(switch|nintendo switch)\b/i, "Switch"], [/\bwii ?u\b/i, "Wii U"], [/\bwii\b/i, "Wii"],
  [/\b(game ?cube|gc|ngc)\b/i, "GameCube"], [/\b(n64|nintendo ?64)\b/i, "Nintendo 64"], [/\b(snes|super ?nintendo|super ?nes)\b/i, "Super Nintendo"],
  [/\b(nes)\b/i, "NES"], [/\b(3ds|2ds)\b/i, "3DS"], [/\b(nds|ds)\b/i, "DS"], [/\b(gba|game ?boy ?advance)\b/i, "Game Boy Advance"],
  [/\b(gbc|gb|game ?boy( color)?)\b/i, "Game Boy"], [/\b(mega ?drive|genesis)\b/i, "Mega Drive"], [/\bdreamcast\b/i, "Dreamcast"],
  [/\b(saturn)\b/i, "Saturn"], [/\b(steam ?deck)\b/i, "Steam Deck"], [/\b(pc|steam|epic|gog)\b/i, "PC"], [/\b(mobile|android|iphone|ios)\b/i, "Mobile"],
];

export type GameStatus = "a_faire" | "en_cours" | "joue" | "termine" | "platine" | "abandonne";
export type GameEntry = BulkEntry & { platform: string | null; hours: number | null; status: GameStatus | null };

/**
 * Une ligne de jeu écrite comme on veut :
 *   Final Fantasy X PS2 2001 fini 18/20 60h
 *   Zelda Ocarina of Time (N64) platiné ★★★★★
 *   Pokémon Rubis GBA - 4,5 - 120 heures
 *   Shadow of the Colossus, abandonné
 */
export function parseGameLine(raw: string): GameEntry | null {
  let s = raw.replace(/\t/g, " ").trim();
  if (!s) return null;
  s = s.replace(/^\s*(?:\d{1,3}\s*[.)\-–]\s+|[-•*·▪►]\s+)/, "");
  // Heures : « 60h », « 60 h », « 120 heures »
  let hours: number | null = null;
  s = s.replace(/(?:^|[\s,;(\-–|])(\d{1,4}(?:[.,]\d)?)\s*(?:h|hr?s?|heures?)(?=$|[\s,;)\-–|])/i, (_m, n) => { hours = Number(String(n).replace(",", ".")); return " | "; });
  // Statut
  let status: GameStatus | null = null;
  // Limites de mot qui comprennent les accents (\b ne connaît pas « é »).
  const w = (p: string) => new RegExp(`(?<![\\p{L}\\d])(?:${p})(?![\\p{L}\\d])`, "iu");
  const st: [RegExp, GameStatus][] = [
    [w("platin[ée]e?s?|plat|100 ?%"), "platine"], [w("abandonn[ée]e?s?|drop(?:p[ée])?|lâch[ée]"), "abandonne"],
    [w("en cours|commenc[ée]|je joue"), "en_cours"], [w("à faire|a faire|backlog|wishlist"), "a_faire"],
    [w("finis?|termin[ée]e?s?|done|complet"), "termine"], [w("jou[ée]|online|sans fin"), "joue"],
  ];
  for (const [re, k] of st) if (re.test(s)) { status = k; s = s.replace(re, " | "); break; }
  // Console (entre parenthèses ou seule)
  let platform: string | null = null;
  for (const [re, name] of CONSOLES) {
    const m = s.match(re);
    if (m) { platform = name; s = s.slice(0, m.index) + " | " + s.slice(m.index! + m[0].length); break; }
  }
  // Les morceaux retirés laissent un « | » : il sépare le titre de la note (« Halo 3 | 4 »).
  s = s.replace(/\(\s*[|]?\s*\)/g, " | ").replace(/(\s*\|\s*)+/g, " | ").replace(/\s{2,}/g, " ").trim();
  s = s.replace(/^[\s|,;\-–]+|[\s|,;\-–]+$/g, "").replace(/\s*\|\s*(?=[\s,;\-–]*$)/, "");
  const base = parseLine(s, true);
  if (!base) return null;
  return { ...base, title: base.title.replace(/\s*\|\s*/g, " ").replace(/[\s,;\-–]+$/, "").trim(), raw, hours, platform, status };
}

export const parseGames = (text: string) => text.split(/\r?\n/).map(parseGameLine).filter((x): x is GameEntry => !!x).slice(0, 300);
