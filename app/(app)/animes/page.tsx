import type { Metadata } from "next";
import Hub from "../ecrans/Hub";

export const metadata: Metadata = { title: "Animés" };

export default async function Page({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return <Hub kind="anime" erreur={erreur} />;
}
