"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useRef } from "react";
import Avatar from "./Avatar";
import { Poster } from "./MediaCard";
import ReviewText from "./ReviewText";
import Sheet from "./Sheet";
import { Stars } from "./Stars";
import { btnGhost, btnPrimary } from "./ui";
import { KIND, MEDIA_CATEGORIES, MEDIA_STATUS_LABEL, fmtRuntime, type Media, type UserMedia } from "@/lib/media";
import { fmtNote } from "@/lib/rating";
import type { MiniProfile } from "@/lib/types";

/** Ce qu'il faut de l'avis d'un membre pour l'afficher sans quitter son profil. */
export type MediaEntry = Pick<UserMedia, "status" | "rating" | "scores" | "review" | "spoiler_text" | "has_spoilers" | "watched_on" | "started_on" | "platform" | "top_rank">;
export type PeekMedia = { media: Media; entry: MediaEntry };

const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const STATUS_COLOR: Record<string, string> = { vu: "#8B5CF6", a_jour: "#22C3E6", en_cours: "#3DDC97", a_voir: "#5B8CFF", abandonne: "#FF5C6C" };

/**
 * L'avis d'un membre sur un film / une série / un animé, ouvert directement sur son profil
 * (même fenêtre que pour les jeux) : note, catégories, dates, avis avec spoilers floutés.
 */
export default function MediaPeek({ item: current, owner, onClose }: { item: PeekMedia | null; owner: MiniProfile; onClose: () => void }) {
  // On garde la dernière fiche affichée pendant l'animation de fermeture.
  const last = useRef<PeekMedia | null>(current);
  if (current) last.current = current;
  const it = current ?? last.current;
  const m = it?.media, e = it?.entry;
  const k = m ? KIND[m.kind] : null;
  const cats = m ? MEDIA_CATEGORIES[m.kind] : [];

  return (
    <Sheet open={!!current} onClose={onClose} label={m ? `Avis de ${owner.handle} sur ${m.title}` : "Avis"}
      handleArea={m && e && k && (
        <div className="relative isolate overflow-hidden px-5 pb-4 pt-2 sm:pt-5">
          {m.backdrop_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.backdrop_url} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 -z-20 h-full w-full object-cover opacity-50" />
          )}
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-night2 via-night2/80 to-night2/30" />
          <button onClick={onClose} className="absolute right-4 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/40 text-ink2 backdrop-blur hover:text-ink sm:top-4" aria-label="Fermer">✕</button>
          <div className="flex items-end gap-4">
            <Poster m={m} fs={20} className="w-24 shrink-0 shadow-2xl sm:w-28" />
            <div className="min-w-0 pb-1">
              <p className="text-xs font-semibold text-ink2">{[`${k.emoji} ${k.one.charAt(0).toUpperCase()}${k.one.slice(1)}`, m.release_year, m.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</p>
              <h2 className="text-balance text-[clamp(22px,4vw,30px)] font-bold leading-tight">{m.title}</h2>
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold" style={{ borderColor: STATUS_COLOR[e.status] + "88", color: STATUS_COLOR[e.status], background: STATUS_COLOR[e.status] + "1a" }}>
                {MEDIA_STATUS_LABEL[e.status]}{e.top_rank ? ` · n°${e.top_rank} de son ${k.top.toLowerCase()}` : ""}
              </span>
            </div>
          </div>
        </div>
      )}>
      {m && e && (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <Avatar profile={owner} size={36} />
            <span className="min-w-0 flex-1"><span className="block text-xs text-mute">L&apos;avis de</span><b className="block truncate">{owner.display_name || `@${owner.handle}`}</b></span>
            {e.rating != null ? (
              <span className="flex items-center gap-2"><Stars value={Number(e.rating)} size={20} /><b className="font-display text-3xl">{fmtNote(Number(e.rating))}</b></span>
            ) : <span className="text-sm text-mute">Pas encore noté</span>}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {e.started_on && <Fact t="Commencé le" v={fmt(e.started_on)} />}
            {e.watched_on && <Fact t={m.tmdb_type === "tv" ? "Fini le" : "Vu le"} v={fmt(e.watched_on)} />}
            {e.platform && <Fact t="Vu sur" v={e.platform} />}
            {m.tmdb_type === "movie" && m.runtime ? <Fact t="Durée" v={fmtRuntime(m.runtime)!} /> : null}
            {m.tmdb_type === "tv" && m.seasons ? <Fact t="Saisons" v={`${m.seasons}${m.episodes ? ` · ${m.episodes} ép.` : ""}`} /> : null}
          </dl>

          {Object.keys(e.scores ?? {}).length > 0 && (
            <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-line bg-card/60 p-4">
              {cats.filter((c) => typeof e.scores?.[c.key] === "number").map((c, i) => (
                <div key={c.key} className="grid grid-cols-[130px_1fr_32px] items-center gap-3 text-sm">
                  <span className="text-mute">{c.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/8">
                    <motion.span className="block h-full rounded-full" style={{ background: owner.accent_color || "#8b5cf6" }} initial={{ width: 0 }} animate={{ width: `${(e.scores[c.key] / 5) * 100}%` }} transition={{ type: "spring", stiffness: 90, damping: 18, delay: 0.1 + i * 0.05 }} />
                  </span>
                  <b className="text-right">{fmtNote(e.scores[c.key])}</b>
                </div>
              ))}
            </div>
          )}

          <ReviewText r={e} className="mt-4 text-[15px]" />
          {!e.review && !e.spoiler_text && <p className="mt-4 text-sm text-mute">Pas d&apos;avis écrit pour ce {k?.one}.</p>}

          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/ecran/${m.id}?de=${encodeURIComponent(owner.handle ?? "")}`} className={btnPrimary}>Voir la fiche</Link>
            <button onClick={onClose} className={btnGhost}>Fermer</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Fact({ t, v }: { t: string; v: string }) {
  return <div className="rounded-2xl bg-white/[.04] px-3 py-2"><dt className="text-[11px] text-mute">{t}</dt><dd className="truncate font-semibold">{v}</dd></div>;
}
