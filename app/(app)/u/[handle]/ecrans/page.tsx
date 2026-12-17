import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MiniProfileHeader from "@/components/MiniProfileHeader";
import ScreenTops, { type Candidate, type TopItem } from "@/components/ScreenTops";
import { btnPrimary } from "@/components/ui";
import { KINDS, isKind, type Kind, type Media, type UserMedia } from "@/lib/media";
import { fmtNote } from "@/lib/rating";
import { createClient, type Profile } from "@/lib/supabase/server";
import MediaShelf, { type ShelfRow } from "./MediaShelf";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ kind?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Films & séries de @${decodeURIComponent(handle)}` };
}

export default async function Page({ params, searchParams }: Props) {
  const { handle } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("profiles").select("*").eq("handle", decodeURIComponent(handle).toLowerCase()).maybeSingle();
  if (!data) notFound();
  const p = data as Profile;
  const isMe = user?.id === p.id;
  const { data: canView } = await supabase.rpc("can_view_collection", { owner: p.id });
  const { data: rowsData } = canView
    ? await supabase.from("user_media").select("id, status, rating, watched_on, started_on, updated_at, platform, top_rank, kind, scores, review, spoiler_text, has_spoilers, media:media(*)").eq("user_id", p.id).order("updated_at", { ascending: false })
    : { data: [] };
  const rows = ((rowsData ?? []) as unknown as (ShelfRow & Pick<UserMedia, "top_rank" | "kind">)[]).filter((r) => r.media);

  const seen = rows.filter((r) => r.status === "vu");
  const rated = rows.filter((r) => r.rating != null);
  const avg = rated.length ? rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length : null;
  // Temps devant l'écran (environ) : durée des films vus + durée des épisodes des séries terminées.
  const minutes = seen.reduce((s, r) => s + (r.media.tmdb_type === "movie" ? r.media.runtime ?? 0 : (r.media.runtime ?? 0) * (r.media.episodes ?? 0)), 0);
  const tops = Object.fromEntries(KINDS.map(({ key }) => [key, [1, 2, 3, 4, 5].map((n) => {
    const r = rows.find((x) => x.kind === key && x.top_rank === n);
    return r ? ({ ...(r.media as Media), rating: r.rating != null ? Number(r.rating) : null, entry: { status: r.status, rating: r.rating, scores: r.scores ?? {}, review: r.review, spoiler_text: r.spoiler_text, has_spoilers: r.has_spoilers, watched_on: r.watched_on, started_on: r.started_on, platform: r.platform, top_rank: r.top_rank } } as TopItem) : null;
  })])) as Record<Kind, (TopItem | null)[]>;
  const candidates = isMe ? (Object.fromEntries(KINDS.map(({ key }) => [key, rows.filter((r) => r.kind === key && r.status !== "a_voir").map((r) => ({ media: r.media, rating: r.rating != null ? Number(r.rating) : null, status: r.status }))])) as Record<Kind, Candidate[]>) : undefined;
  const owner = { id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, accent_color: p.accent_color };
  const show = { film: p.show_top_film !== false, serie: p.show_top_serie !== false, anime: p.show_top_anime !== false };
  const stat = "rounded-3xl border border-line bg-card/80 p-4";

  return (
    <div className="fade-up">
      <MiniProfileHeader p={p} title="🎬 Films & séries" subtitle={`${rows.length} titre${rows.length > 1 ? "s" : ""} dans la vidéothèque`} />
      {!canView ? (
        <p className="mt-6 rounded-3xl border border-line bg-card/70 p-8 text-center text-mute">Vidéothèque privée.</p>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {KINDS.map((k) => (
              <div key={k.key} className={stat}>
                <b className="block font-display text-[28px] leading-none">{seen.filter((r) => r.media.kind === k.key).length}</b>
                <span className="mt-1 block text-[13px] text-mute">{k.label.toLowerCase()} vus</span>
              </div>
            ))}
            <div className={stat}><b className="block font-display text-[28px] leading-none">{avg != null ? fmtNote(Math.round(avg * 10) / 10) : "–"}</b><span className="mt-1 block text-[13px] text-mute">note moyenne</span></div>
            <div className={`${stat} col-span-2 sm:col-span-1`}><b className="block font-display text-[28px] leading-none">{minutes ? `≈${Math.round(minutes / 60)} h` : "–"}</b><span className="mt-1 block text-[13px] text-mute">devant l&apos;écran</span></div>
          </div>

          <ScreenTops mine={isMe} handle={p.handle!} show={show} tops={tops} candidates={candidates} link={false} owner={owner} />

          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Vidéothèque</h2>{isMe && <Link href="/importer" className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/10">📥 Importer en vrac</Link>}</div>
            {rows.length || !isMe ? (
              <MediaShelf rows={rows} initialKind={isKind(sp.kind) ? sp.kind : "tous"} owner={isMe ? undefined : owner} />
            ) : (
              <div className="rounded-3xl border border-dashed border-white/15 p-10 text-center">
                <p className="text-xl font-bold">Rien pour l&apos;instant</p>
                <p className="mx-auto mt-2 max-w-md text-mute">Ajoute les films, séries et animés que tu as vus (ou que tu veux voir) et note-les.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2"><Link href="/importer" className={btnPrimary}>📥 Tout importer d&apos;un coup</Link><Link href="/films" className="inline-flex min-h-11 items-center rounded-2xl border border-white/15 px-5 font-semibold">Parcourir les films</Link></div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
