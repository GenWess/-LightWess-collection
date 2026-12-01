import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Top, TopItem } from "@/lib/tops";
import type { MiniProfile } from "@/lib/types";
import TopView from "./TopView";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nouveau?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { supabase } = await getSessionProfile();
  const { data } = /^[0-9a-f-]{36}$/i.test(id) ? await supabase.from("tops").select("title").eq("id", id).maybeSingle() : { data: null };
  return { title: data?.title ?? "Top 10" };
}

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { nouveau } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await getSessionProfile();

  const { data } = await supabase.from("tops").select("*, profile:profiles(id,handle,display_name,avatar_url,accent_color), items:top_items(position,name,image_url,note)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const { items, profile, ...top } = data as Top & { profile: MiniProfile; items: TopItem[] };

  return <TopView top={top} author={profile} items={items} isOwner={top.user_id === user!.id} startEditing={!!nouveau} />;
}
