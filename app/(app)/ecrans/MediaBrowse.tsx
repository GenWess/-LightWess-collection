"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import MediaCard, { SoonBadge } from "@/components/MediaCard";
import { btnGhost } from "@/components/ui";
import { GENRES_FOR, KIND, mediaKey, type CardMedia, type Kind, type MediaStatus } from "@/lib/media";

const SORTS = [
  { key: "popular", label: "Populaires" },
  { key: "rating", label: "Mieux notés" },
  { key: "recent", label: "Récents" },
  { key: "upcoming", label: "À venir" },
] as const;

/** Recherche + parcours d'une rubrique (genres, tri), comme l'Explorer des jeux. */
export default function MediaBrowse({ kind, owned }: { kind: Kind; owned: Record<string, MediaStatus> }) {
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState(0);
  const [sort, setSort] = useState<string>("popular");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<CardMedia[]>([]);
  const [state, setState] = useState<"loading" | "idle" | "error">("loading");
  const [err, setErr] = useState("");
  const reqId = useRef(0);
  const searching = q.trim().length >= 2;

  useEffect(() => { setGenre(0); setQ(""); }, [kind]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ kind });
    if (searching) p.set("q", q.trim());
    else { p.set("sort", sort); if (genre) p.set("genre", String(genre)); }
    return p.toString();
  }, [kind, q, searching, sort, genre]);

  useEffect(() => {
    const id = ++reqId.current;
    setState("loading"); setPage(0);
    const t = setTimeout(async () => {
      const r = await fetch(`/api/media/search?${params}&page=0`).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : { error: "Pas de connexion internet ?" };
      if (id !== reqId.current) return;
      if (!r?.ok) { setState("error"); setErr(j.error || "Le catalogue ne répond pas."); return; }
      setItems(j.results); setState("idle");
    }, 280);
    return () => clearTimeout(t);
  }, [params]);

  async function loadMore() {
    const next = page + 1;
    setState("loading");
    const r = await fetch(`/api/media/search?${params}&page=${next}`).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState("idle"); return; }
    const seen = new Set(items.map((x) => mediaKey(x.type, x.tmdb_id)));
    setItems((xs) => [...xs, ...(j.results as CardMedia[]).filter((x) => !seen.has(mediaKey(x.type, x.tmdb_id)))]);
    setPage(next); setState("idle");
  }

  const k = KIND[kind];
  return (
    <section className="mt-12" id="parcourir">
      <h2 className="text-[22px] font-bold">Parcourir les {k.label.toLowerCase()}</h2>
      <p className="mb-3 text-sm text-mute">Cherche un titre ou fouille par genre.</p>

      <div className="sticky top-[var(--mh,0px)] z-10 -mx-4 bg-night/80 px-4 pb-3 pt-2 backdrop-blur-xl transition-[top] duration-300 sm:mx-0 sm:px-0 lg:top-0">
        <label className="relative block">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Chercher un ${k.one}`}
            placeholder={kind === "film" ? "Dune, Interstellar, Le Parrain…" : kind === "serie" ? "Breaking Bad, Arcane, The Bear…" : "Frieren, One Piece, Jujutsu Kaisen…"}
            className="min-h-14 w-full rounded-2xl border border-white/15 bg-card pl-12 pr-4 text-[17px] text-ink placeholder:text-faint transition focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/25" />
        </label>
      </div>

      {!searching && (
        <>
          <div className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Genre">
            {[{ id: 0, fr: "Tous les genres" }, ...GENRES_FOR[kind]].map((g) => (
              <button key={g.id} onClick={() => setGenre(g.id)} aria-pressed={genre === g.id}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${genre === g.id ? "border-transparent bg-ink text-night" : "border-white/15 text-ink2 hover:bg-white/5"}`}>
                {g.fr}
              </button>
            ))}
          </div>
          <LayoutGroup id="msort">
            <div className="no-scrollbar mt-2 flex w-full overflow-x-auto rounded-full border border-white/10 bg-card p-1 sm:w-auto sm:max-w-md" role="tablist" aria-label="Trier">
              {SORTS.map((s) => (
                <button key={s.key} role="tab" aria-selected={sort === s.key} onClick={() => setSort(s.key)} className="relative min-h-9 flex-1 shrink-0 rounded-full px-3 text-sm font-semibold">
                  {sort === s.key && <motion.span layoutId="msort-pill" className="absolute inset-0 rounded-full bg-violet" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span className={`relative ${sort === s.key ? "text-white" : "text-mute"}`}>{s.label}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
        </>
      )}

      <div className="mt-6">
        {state === "error" ? (
          <p className="rounded-3xl border border-line bg-card/70 p-6 text-center text-mute">{err}</p>
        ) : state === "loading" && !items.length ? (
          <Grid>{Array.from({ length: 12 }, (_, i) => <div key={i}><div className="skeleton aspect-[2/3] rounded-2xl" style={{ animationDelay: `${i * 60}ms` }} /><div className="skeleton mt-2 h-4 w-3/4 rounded" /></div>)}</Grid>
        ) : items.length ? (
          <>
            <Grid dim={state === "loading" && page === 0}>
              <AnimatePresence initial={false}>
                {items.map((m, i) => (
                  <motion.div key={mediaKey(m.type, m.tmdb_id)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i % 40, 20) * 0.015 }}>
                    <MediaCard m={m} status={owned[mediaKey(m.type, m.tmdb_id)]} sub={sort === "upcoming" || sort === "recent" ? "date" : "rating"}
                      badge={sort === "upcoming" && !searching && m.date ? <SoonBadge date={m.date} /> : null} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </Grid>
            {!searching && (
              <div className="mt-8 flex justify-center">
                <button onClick={loadMore} disabled={state === "loading"} className={btnGhost}>{state === "loading" ? "Chargement…" : `Voir plus de ${k.label.toLowerCase()}`}</button>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-3xl border border-line bg-card/70 p-10 text-center">
            <p className="text-xl font-bold">Rien trouvé</p>
            <p className="mt-2 text-mute">{searching ? `Essaie un autre titre (ou regarde dans une autre rubrique : un animé n'est pas rangé dans « Séries »).` : "Essaie un autre genre."}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Grid({ children, dim }: { children: React.ReactNode; dim?: boolean }) {
  return <div className={`grid grid-cols-3 gap-3 transition-opacity sm:grid-cols-4 sm:gap-5 lg:grid-cols-5 xl:grid-cols-6 ${dim ? "opacity-50" : ""}`}>{children}</div>;
}
