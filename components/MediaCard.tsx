"use client";

import { motion } from "motion/react";
import { useState } from "react";
import Cover from "./Cover";
import { toast } from "@/lib/toast";
import { MEDIA_STATUS_LABEL, mediaHref, type CardMedia, type MediaStatus } from "@/lib/media";

const fmtDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** Affiche d'un film / d'une série / d'un animé, au format 2:3 (comme au cinéma). */
export function Poster({ m, className = "", children, priority, fs = 34 }: { m: Pick<CardMedia, "title" | "poster_url" | "backdrop_url">; className?: string; children?: React.ReactNode; priority?: boolean; fs?: number }) {
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-2xl ${className}`} style={{ "--cover-fs": `${fs}px` } as React.CSSProperties}>
      <Cover fill priority={priority} game={{ name: m.title, cover_url: m.poster_url, banner_url: m.backdrop_url }}>{children}</Cover>
    </div>
  );
}

/** Pastille « dans 12 j » sur ce qui n'est pas encore sorti. */
export function SoonBadge({ date }: { date: string }) {
  const days = Math.ceil((new Date(date + "T00:00:00").getTime() - Date.now()) / 86400000);
  if (days < 0) return null;
  const txt = days === 0 ? "Aujourd'hui" : days === 1 ? "Demain" : days < 60 ? `Dans ${days} j` : `Dans ${Math.round(days / 30)} mois`;
  return <span className="absolute left-2 top-2 z-[2] rounded-lg bg-violet/90 px-2 py-0.5 text-[11px] font-bold text-white shadow-lg backdrop-blur">{txt}</span>;
}

/**
 * Carte d'un titre du catalogue. Clic = sa fiche. Petit « + » = l'ajouter à « À voir » sans quitter la page.
 * sub : ce qu'on écrit sous le titre (date de sortie, note TMDB, ou un texte libre).
 */
export default function MediaCard({ m, status, sub = "rating", badge, line }: { m: CardMedia; status?: MediaStatus | null; sub?: "date" | "rating" | "year"; badge?: React.ReactNode; line?: React.ReactNode }) {
  const [mine, setMine] = useState<MediaStatus | null>(status ?? null);
  const [busy, setBusy] = useState(false);

  async function add(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (mine || busy) return;
    setBusy(true);
    const r = await fetch("/api/media/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: m.type, tmdbId: m.tmdb_id, status: "a_voir" }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast("Impossible d'ajouter ce titre", "error");
    setMine("a_voir");
    toast(`${m.title} ajouté à « À voir »`, "success");
  }

  const text = line ?? (sub === "date" && m.date ? fmtDay(m.date) : sub === "rating" && m.rating ? `★ ${m.rating.toFixed(1)} · ${m.year ?? ""}` : m.year ? String(m.year) : "");

  return (
    <a href={mediaHref(m)} className="group block min-w-0" title={m.title}>
      <motion.div whileHover={{ y: -5 }} whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 340, damping: 24 }}>
        <Poster m={m} className="shadow-[0_18px_30px_-18px_rgba(0,0,0,.85)] transition-shadow duration-300 group-hover:shadow-[0_26px_44px_-18px_rgba(139,92,246,.6)]">
          {badge}
          {mine ? (
            <span className="absolute bottom-2 left-2 z-[2] rounded-lg bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">{MEDIA_STATUS_LABEL[mine]}</span>
          ) : (
            <button onClick={add} disabled={busy} aria-label={`Ajouter ${m.title} à « À voir »`} title="Ajouter à « À voir »"
              className="absolute bottom-2 right-2 z-[2] grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-black/55 text-white opacity-80 backdrop-blur transition hover:scale-110 hover:bg-violet focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          )}
        </Poster>
      </motion.div>
      <p className="mt-2 truncate text-sm font-semibold">{m.title}</p>
      {text && <p className="truncate text-xs text-mute">{text}</p>}
    </a>
  );
}
