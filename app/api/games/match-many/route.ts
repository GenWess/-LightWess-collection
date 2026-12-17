import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { esc, igdb, img, type IgdbGame } from "@/lib/igdb";

export const maxDuration = 60;

export type GameCand = { igdb_id: number; name: string; cover_url: string | null; release_year: number | null; platforms: string[] };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Import en vrac : pour chaque ligne (titre + année éventuelle), les 5 jeux les plus probables. 30 lignes max par appel. */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { items?: { title: string; year: number | null }[] };
  const items = (body.items ?? []).slice(0, 30).map((x) => ({ title: String(x.title ?? "").replace(/[™®©]/g, "").slice(0, 100).trim(), year: Number(x.year) || null }));

  const out: GameCand[][] = new Array(items.length).fill([]);
  // 4 recherches en parallèle maximum (limite de l'API IGDB).
  for (let i = 0; i < items.length; i += 4) {
    await Promise.all(items.slice(i, i + 4).map(async (it, j) => {
      if (it.title.length < 2) return;
      try {
        const r = await igdb<IgdbGame[]>("games", `search "${esc(it.title)}"; fields name,cover.image_id,first_release_date,platforms.abbreviation,platforms.name,total_rating_count; where version_parent = null; limit 10;`);
        const want = norm(it.title);
        out[i + j] = r.map((g) => {
          const year = g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null;
          let s = Math.min(12, Math.log10((g.total_rating_count ?? 0) + 1) * 4);
          if (norm(g.name) === want) s += 30;
          else if (norm(g.name).startsWith(want) || want.startsWith(norm(g.name))) s += 8;
          if (it.year && year) s += year === it.year ? 25 : Math.abs(year - it.year) <= 1 ? 8 : -10;
          if (!g.cover) s -= 6;
          return { s, c: { igdb_id: g.id, name: g.name, cover_url: img(g.cover?.image_id, "t_cover_big"), release_year: year, platforms: (g.platforms ?? []).map((p) => p.abbreviation || p.name).slice(0, 5) } };
        }).sort((a, b) => b.s - a.s).slice(0, 5).map((x) => x.c);
      } catch { /* ligne non trouvée */ }
    }));
    if (i + 4 < items.length) await new Promise((r) => setTimeout(r, 260));
  }
  return NextResponse.json({ results: out });
}
