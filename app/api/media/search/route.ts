import { NextResponse, type NextRequest } from "next/server";
import { isKind } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { discover, search } from "@/lib/tmdb";

/**
 * Catalogue films / séries / animés.
 * - ?q=… : recherche par titre ;
 * - sinon : on parcourt la rubrique (?kind=…&genre=…&sort=popular|rating|recent|upcoming&page=…).
 */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind");
  const q = (sp.get("q") ?? "").trim();
  try {
    const results = q.length >= 2
      ? await search(q, isKind(kind) ? kind : undefined)
      : await discover({ kind: isKind(kind) ? kind : "film", genre: Number(sp.get("genre")) || undefined, sort: sp.get("sort") ?? undefined, page: Number(sp.get("page")) || 0 });
    return NextResponse.json({ results });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
