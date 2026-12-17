import { NextResponse, type NextRequest } from "next/server";
import { isKind } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { matchTitle } from "@/lib/tmdb";

export const maxDuration = 60;

/** Retrouve dans le catalogue une série de titres écrits à la main (30 au maximum par appel). */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { items?: { title: string; year: number | null }[]; kind?: string };
  const items = (body.items ?? []).slice(0, 30).map((x) => ({ title: String(x.title ?? "").slice(0, 120), year: Number(x.year) || null }));
  const kind = isKind(body.kind) ? body.kind : undefined;
  const out: unknown[] = new Array(items.length);
  for (let i = 0; i < items.length; i += 6) {
    await Promise.all(items.slice(i, i + 6).map(async (it, j) => {
      out[i + j] = it.title ? await matchTitle(it.title, it.year, kind).catch(() => []) : [];
    }));
  }
  return NextResponse.json({ results: out });
}
