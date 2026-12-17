import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MiniProfileHeader from "@/components/MiniProfileHeader";
import { createClient, type Profile } from "@/lib/supabase/server";
import { withFixedCovers } from "@/lib/steam-repair";
import type { Game, UserGame } from "@/lib/types";
import PlatinumGrid, { type Rarity } from "./PlatinumGrid";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Platines de @${decodeURIComponent(handle)}` };
}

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
  // Rareté de chaque platine sur le site (totaux seulement). Si la mise à jour 008 n'est pas faite, on fait sans.
  const { data: rar } = rows.length ? await supabase.rpc("platinum_rarity", { game_ids: rows.map((r) => r.game_id) }) : { data: [] };
  const rarity: Record<string, Rarity> = Object.fromEntries(((rar ?? []) as { game_id: string; players: number; platinum: number }[]).map((x) => [x.game_id, { players: Number(x.players), platinum: Number(x.platinum) }]));

  return (
    <div className="fade-up">
      <MiniProfileHeader p={p} title="🏆 Platines" subtitle={`${rows.length} jeu${rows.length > 1 ? "x" : ""} à 100 %${hours ? ` · ${Math.round(hours)} h` : ""}`} />
      {!canView ? (
        <p className="mt-6 rounded-3xl border border-line bg-card/70 p-8 text-center text-mute">Collection privée.</p>
      ) : rows.length ? (
        <PlatinumGrid rows={rows} rarity={rarity} isMe={isMe} owner={owner} />
      ) : (
        <p className="mt-6 rounded-3xl border border-dashed border-white/15 p-10 text-center text-mute">{isMe ? "Aucun platine pour l'instant. Mets un jeu en « Platine / 100 % » pour qu'il apparaisse ici." : `@${p.handle} n'a pas encore de platine.`}</p>
      )}
    </div>
  );
}
