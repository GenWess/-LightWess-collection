"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "@/lib/toast";

/** Résumé lisible : « Hades ajouté · Elden Ring en cours ». */
export function syncMessage(r: { added?: string[]; started?: string[]; hours?: number; dates?: number }) {
  const parts: string[] = [];
  const list = (xs: string[]) => (xs.length <= 2 ? xs.join(" et ") : `${xs.slice(0, 2).join(", ")} +${xs.length - 2}`);
  if (r.added?.length) parts.push(`${list(r.added)} ajouté${r.added.length > 1 ? "s" : ""}`);
  if (r.started?.length) parts.push(`${list(r.started)} en cours`);
  if (r.dates) parts.push(`dates remplies pour ${r.dates} jeu${r.dates > 1 ? "x" : ""}`);
  if (!parts.length && r.hours) parts.push(`heures de jeu à jour (${r.hours} jeu${r.hours > 1 ? "x" : ""})`);
  return parts.length ? `Steam : ${parts.join(" · ")}` : null;
}

/**
 * À l'ouverture du site : on demande discrètement à Steam ce qui a changé
 * (jeux achetés, jeux lancés, heures). Une seule fois par visite, et le serveur limite à une fois par demi-heure.
 */
export default function SteamAutoSync() {
  const router = useRouter();
  useEffect(() => {
    try { if (sessionStorage.getItem("lw-steam-sync")) return; sessionStorage.setItem("lw-steam-sync", "1"); } catch {}
    const t = setTimeout(async () => {
      const r = await fetch("/api/steam/sync", { method: "POST" }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (!j || j.skipped) return;
      const msg = syncMessage(j);
      if (msg) { toast(msg, "success"); router.refresh(); }
    }, 1500);
    return () => clearTimeout(t);
  }, [router]);
  return null;
}
