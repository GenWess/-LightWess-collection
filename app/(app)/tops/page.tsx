import type { Metadata } from "next";
import TopCard from "@/components/TopCard";
import { loadTops } from "@/lib/tops";
import { getSessionProfile } from "@/lib/supabase/server";
import ThemePicker from "./ThemePicker";

export const metadata: Metadata = { title: "Top 10" };

export default async function Page() {
  const { supabase, user } = await getSessionProfile();
  const { data: friends } = await supabase.rpc("my_friends");
  const ids = ((friends ?? []) as { friend_id: string }[]).map((f) => f.friend_id);
  const [{ error }, mine, theirs, everyone] = await Promise.all([
    supabase.from("tops").select("id", { head: true, count: "exact" }).limit(1),
    loadTops(supabase, { userId: user!.id }),
    loadTops(supabase, { userIds: ids, publicOnly: true, limit: 24 }),
    loadTops(supabase, { publicOnly: true, limit: 24 }),
  ]);
  const others = everyone.filter((t) => t.user_id !== user!.id && !ids.includes(t.user_id) && t.count > 0);
  const mineByTheme = Object.fromEntries(mine.filter((t) => t.theme !== "libre").map((t) => [t.theme, t.id]));

  return (
    <div className="fade-up">
      <div className="mb-6">
        <p className="text-sm font-semibold text-mute">Animaux, plats, voitures, célébrités… tout sauf les jeux</p>
        <h1 className="text-[clamp(28px,4vw,40px)] font-bold">Top 10 de tout</h1>
      </div>

      {error ? (
        <p className="rounded-3xl border border-line bg-card/70 p-8 text-center text-mute">Les top 10 ne sont pas encore activés : colle le fichier <b className="text-ink">005_top10.sql</b> dans Supabase → SQL Editor → Run.</p>
      ) : (
        <>
          {mine.length > 0 && <Section title="Mes top 10">{mine.map((t) => <TopCard key={t.id} t={t} showAuthor={false} />)}</Section>}
          {theirs.length > 0 && <Section title="Top 10 de tes amis">{theirs.map((t) => <TopCard key={t.id} t={t} />)}</Section>}
          {others.length > 0 && <Section title="Sur Lightwess">{others.map((t) => <TopCard key={t.id} t={t} />)}</Section>}
          <section className="mb-10">
            <h2 className="mb-1 text-xl font-bold">Créer un top 10</h2>
            <p className="mb-4 text-sm text-mute">Choisis un thème. Pour chaque place, tape un nom : la photo se trouve toute seule, ou tu mets la tienne.</p>
            <ThemePicker mineByTheme={mineByTheme} />
          </section>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode[] }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}
