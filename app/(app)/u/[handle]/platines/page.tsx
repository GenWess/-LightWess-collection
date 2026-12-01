import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GameTile from "@/components/GameTile";
import PeekTile from "@/components/GamePeek";
import MiniProfileHeader from "@/components/MiniProfileHeader";
import { createClient, type Profile } from "@/lib/supabase/server";
import { withFixedCovers } from "@/lib/steam-repair";
import type { Game, UserGame } from "@/lib/types";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Platines de @${decodeURIComponent(handle)}` };
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : undefined);

export default async function Page({ params }: Props) {
  const { handle } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("profiles").select("*").eq("handle", decodeURIComponent(handle).toLowerCase()).maybeSingle();
  if (!data) notFound();
  const p = data as Profile;
  const isMe = user?.id === p.id;
  const { data: canView } = await supabase.rpc("can_view_collection", { owner: p.id });
  const { data: rowsData } = canView
    ? await supabase.from("user_games").select("*, game:games(*)").eq("user_id", p.id).eq("status", "platine")
    : { data: [] };
  const rows = (await withFixedCovers(supabase, (rowsData ?? []) as (UserGame & { game: Game })[]))
    .sort((a, b) => (b.finished_on ?? b.updated_at).localeCompare(a.finished_on ?? a.updated_at));
  const owner = { id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, accent_color: p.accent_color };
  const hours = rows.reduce((s, r) => s + Number(r.playtime_hours ?? 0), 0);

  return (
    <div className="fade-up">
      <MiniProfileHeader p={p} title="🏆 Platines" subtitle={`${rows.length} jeu${rows.length > 1 ? "x" : ""} à 100 %${hours ? ` · ${Math.round(hours)} h` : ""}`} />
      {!canView ? (
        <p className="mt-6 rounded-3xl border border-line bg-card/70 p-8 text-center text-mute">Collection privée.</p>
      ) : rows.length ? (
        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {rows.map((r) => (
            <div key={r.id} className="rounded-[18px] p-[3px] shadow-[0_0_28px_-10px_#f5b400]" style={{ background: "linear-gradient(135deg,#ffe08a,#f5b400 45%,#8a5a00)" }}>
              {isMe ? <GameTile game={r.game} entry={r} sub={fmt(r.finished_on)} /> : <PeekTile row={r} owner={owner} sub={fmt(r.finished_on)} />}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-6 rounded-3xl border border-dashed border-white/15 p-10 text-center text-mute">{isMe ? "Aucun platine pour l'instant. Mets un jeu en « Platine / 100 % » pour qu'il apparaisse ici." : `@${p.handle} n'a pas encore de platine.`}</p>
      )}
    </div>
  );
}
