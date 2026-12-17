"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { Poster } from "@/components/MediaCard";
import MediaPeek, { type PeekMedia } from "@/components/MediaPeek";
import type { MiniProfile } from "@/lib/types";
import { btnGhost, input } from "@/components/ui";
import { KINDS, MEDIA_STATUSES, MEDIA_STATUS_LABEL, type Kind, type Media, type MediaStatus, type UserMedia } from "@/lib/media";

export type ShelfRow = Pick<UserMedia, "id" | "status" | "rating" | "watched_on" | "started_on" | "updated_at" | "platform" | "top_rank" | "scores" | "review" | "spoiler_text" | "has_spoilers"> & { media: Media };

const SORTS: Record<string, { label: string; fn: (a: ShelfRow, b: ShelfRow) => number }> = {
  recent: { label: "Modifiés récemment", fn: (a, b) => b.updated_at.localeCompare(a.updated_at) },
  vu: { label: "Date de visionnage", fn: (a, b) => (b.watched_on ?? "").localeCompare(a.watched_on ?? "") },
  note: { label: "Mieux notés", fn: (a, b) => Number(b.rating ?? -1) - Number(a.rating ?? -1) },
  noteBas: { label: "Moins bien notés", fn: (a, b) => Number(a.rating ?? 99) - Number(b.rating ?? 99) },
  sortie: { label: "Date de sortie", fn: (a, b) => (b.media.release_year ?? 0) - (a.media.release_year ?? 0) },
  nom: { label: "Titre (A → Z)", fn: (a, b) => a.media.title.localeCompare(b.media.title, "fr") },
};
const chip = (on: boolean) => `min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${on ? "border-transparent bg-ink text-night" : "border-white/15 text-ink2 hover:bg-white/5"}`;
const PAGE = 48;

/** Toute la vidéothèque d'un membre, avec filtres. */
export default function MediaShelf({ rows, initialKind, owner }: { rows: ShelfRow[]; initialKind: Kind | "tous"; owner?: MiniProfile }) {
  // Sur le profil de quelqu'un d'autre, toucher une affiche ouvre son avis sur place.
  const [peek, setPeek] = useState<PeekMedia | null>(null);
  const [kind, setKind] = useState<Kind | "tous">(initialKind);
  const [status, setStatus] = useState<MediaStatus | "tous">("tous");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [limit, setLimit] = useState(PAGE);

  const ofKind = useMemo(() => rows.filter((r) => kind === "tous" || r.media.kind === kind), [rows, kind]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return ofKind.filter((r) => (status === "tous" || r.status === status) && (!n || r.media.title.toLowerCase().includes(n))).sort(SORTS[sort].fn);
  }, [ofKind, status, q, sort]);
  const count = (s: MediaStatus | "tous") => ofKind.filter((r) => s === "tous" || r.status === s).length;

  return (
    <div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Type">
        {[{ key: "tous" as const, label: "Tout", emoji: "" }, ...KINDS].map((k) => (
          <button key={k.key} aria-pressed={kind === k.key} onClick={() => { setKind(k.key); setLimit(PAGE); }} className={chip(kind === k.key)}>
            {k.emoji && <span aria-hidden="true">{k.emoji} </span>}{k.label} <span className="opacity-60">{rows.filter((r) => k.key === "tous" || r.media.kind === k.key).length}</span>
          </button>
        ))}
      </div>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Statut">
        {[{ key: "tous" as const, short: "Tous" }, ...MEDIA_STATUSES].map((s) => (
          <button key={s.key} aria-pressed={status === s.key} onClick={() => { setStatus(s.key); setLimit(PAGE); }} className={`${chip(status === s.key)} min-h-9 text-[13px]`}>
            {s.short} <span className="opacity-60">{count(s.key)}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un titre" aria-label="Chercher un titre" className={`${input} min-h-11 flex-1 basis-60`} />
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier"
          className="min-h-11 rounded-2xl border border-white/15 bg-night2 px-3 text-sm text-ink focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/25">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {owner && <MediaPeek item={peek} owner={owner} onClose={() => setPeek(null)} />}
      {list.length ? (
        <>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-5 lg:grid-cols-5 xl:grid-cols-6">
            <AnimatePresence initial={false} mode="popLayout">
              {list.slice(0, limit).map((r, i) => (
                <motion.div key={r.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
                  transition={{ type: "spring", stiffness: 380, damping: 32, delay: Math.min(i, 18) * 0.01 }}>
                  <Link href={`/ecran/${r.media.id}${owner ? `?de=${encodeURIComponent(owner.handle ?? "")}` : ""}`} className="group block min-w-0"
                    onClick={(e) => { if (!owner) return; e.preventDefault(); setPeek({ media: r.media, entry: { ...r, scores: r.scores ?? {} } }); }}>
                    <Poster m={r.media} className="shadow-[0_18px_30px_-18px_rgba(0,0,0,.85)] transition group-hover:-translate-y-1">
                      <span className="absolute left-1.5 top-1.5 z-[2] rounded-lg bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur sm:text-[11px]">{MEDIA_STATUS_LABEL[r.status]}</span>
                      {r.rating != null && <span className="absolute bottom-1.5 right-1.5 z-[2] rounded-lg bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-[#FFD45C] backdrop-blur sm:text-[11px]">★ {Number(r.rating).toFixed(1).replace(".", ",")}</span>}
                    </Poster>
                    <p className="mt-2 truncate text-sm font-semibold">{r.media.title}</p>
                    <p className="truncate text-xs text-mute">{r.watched_on ? `Vu le ${new Date(r.watched_on + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}` : r.media.release_year ?? ""}</p>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          {list.length > limit && <div className="mt-6 flex justify-center"><button onClick={() => setLimit((l) => l + PAGE)} className={btnGhost}>Voir plus ({list.length - limit} restants)</button></div>}
        </>
      ) : (
        <div className="rounded-3xl border border-line bg-card/70 p-10 text-center">
          <p className="text-xl font-bold">{rows.length ? "Rien ne correspond" : "Vidéothèque vide"}</p>
          <p className="mx-auto mt-2 max-w-md text-mute">{rows.length ? "Change de filtre ou de recherche." : "Les films, séries et animés ajoutés apparaîtront ici."}</p>
        </div>
      )}
    </div>
  );
}
