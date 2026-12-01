import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MiniProfileHeader from "@/components/MiniProfileHeader";
import TopCard from "@/components/TopCard";
import { btnPrimary } from "@/components/ui";
import { loadTops } from "@/lib/tops";
import { createClient, type Profile } from "@/lib/supabase/server";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Top 10 de @${decodeURIComponent(handle)}` };
}

export default async function Page({ params }: Props) {
  const { handle } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("profiles").select("*").eq("handle", decodeURIComponent(handle).toLowerCase()).maybeSingle();
  if (!data) notFound();
  const p = data as Profile;
  const isMe = user?.id === p.id;
  const tops = await loadTops(supabase, { userId: p.id, publicOnly: !isMe });

  return (
    <div className="fade-up">
      <MiniProfileHeader p={p} title="Top 10 de tout" subtitle={`${tops.length} top${tops.length > 1 ? "s" : ""}`} />
      {isMe && <div className="mt-5"><Link href="/tops" className={btnPrimary}>＋ Nouveau top 10</Link></div>}
      {tops.length ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{tops.map((t) => <TopCard key={t.id} t={t} showAuthor={false} />)}</div>
      ) : (
        <p className="mt-6 rounded-3xl border border-dashed border-white/15 p-10 text-center text-mute">{isMe ? "Pas encore de top 10. Animaux, repas, voitures… lance-toi !" : `@${p.handle} n'a pas encore de top 10 public.`}</p>
      )}
    </div>
  );
}
