import { redirect } from "next/navigation";
import { KIND_PATH, isKind } from "@/lib/media";

/** Ancienne adresse : chaque rubrique a maintenant sa page (/films, /series, /animes). */
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; erreur?: string }> }) {
  const sp = await searchParams;
  redirect(`${KIND_PATH[isKind(sp.kind) ? sp.kind : "film"]}${sp.erreur ? "?erreur=1" : ""}`);
}
