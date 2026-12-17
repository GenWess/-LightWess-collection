/**
 * Lecture d'une liste « en vrac » de films / séries / animés.
 * Exemples compris :
 *   Your Name 2016 9/10        Akira (1988) 4,5        Le Voyage de Chihiro - 5★
 *   Perfect Blue 1997 ★★★★½    Paprika : 8              Jujutsu Kaisen 4.5/5
 *   1. Spirited Away (2001)    - Ghost in the Shell 1995 ★★★★
 */
export type BulkEntry = { raw: string; title: string; year: number | null; rating: number | null; watched?: string | null };

const half = (v: number) => Math.min(5, Math.max(0.5, Math.round(v * 2) / 2));

export function parseRating(s: string): { rating: number | null; rest: string } {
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
  const num = rest.match(/(?:^|[\s:\-–—|(])(\d{1,2}(?:[.,]\d)?)\s*(?:★|⭐|étoiles?|stars?|pts?)?\s*\)?\s*$/i);
  if (num) {
    const v = Number(num[1].replace(",", "."));
    if (v > 0 && v <= 10) {
      rating = half(v > 5 ? v / 2 : v);
      return { rating, rest: rest.slice(0, num.index! + (num[0].length - num[0].trimStart().length)).trim() };
    }
  }
  return { rating, rest };
}

export function parseLine(raw: string): BulkEntry | null {
  let s = raw.replace(/\t/g, " ").trim();
  if (!s) return null;
  s = s.replace(/^\s*(?:\d{1,3}\s*[.)\-–]\s+|[-•*·▪►]\s+)/, ""); // puces et numéros de liste
  const r = parseRating(s);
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

export const parseBulk = (text: string) => text.split(/\r?\n/).map(parseLine).filter((x): x is BulkEntry => !!x).slice(0, 300);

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
