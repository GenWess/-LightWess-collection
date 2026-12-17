"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import Cover from "./Cover";
import { KIND, mediaHref, type CardMedia, type Kind } from "@/lib/media";

type Hit = { key: string; href: string; title: string; image: string | null; line: string; badge?: string };

/**
 * Recherche instantanée, toujours en haut de la page : on tape, les résultats tombent en dessous,
 * on touche un titre et on arrive sur sa fiche. Pas besoin de revenir en arrière.
 * - mode « games » : tout le catalogue de jeux ;
 * - mode « media » : films, séries et animés (ou une seule rubrique avec kind).
 */
export default function QuickSearch({ mode, kind, placeholder }: { mode: "games" | "media"; kind?: Kind; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setHits([]); setState("idle"); return; }
    const ctrl = new AbortController();
    setState("loading");
    const t = setTimeout(async () => {
      try {
        const url = mode === "games" ? `/api/games/search?q=${encodeURIComponent(text)}` : `/api/media/search?q=${encodeURIComponent(text)}${kind ? `&kind=${kind}` : ""}`;
        const r = await fetch(url, { signal: ctrl.signal });
        const j = await r.json();
        if (!r.ok) throw new Error();
        const list: Hit[] = mode === "games"
          ? (j.results as { igdb_id: number; name: string; cover_url: string | null; release_year: number | null; platforms?: string[] }[]).slice(0, 8).map((g) => ({
            key: `g${g.igdb_id}`, href: `/api/games/open/${g.igdb_id}`, title: g.name, image: g.cover_url,
            line: [g.release_year, (g.platforms ?? []).slice(0, 3).join(", ")].filter(Boolean).join(" · "),
          }))
          : (j.results as CardMedia[]).slice(0, 8).map((m) => ({
            key: `${m.type}${m.tmdb_id}`, href: mediaHref(m), title: m.title, image: m.poster_url,
            line: [m.year, ...m.genres.slice(0, 2)].filter(Boolean).join(" · "), badge: kind ? undefined : `${KIND[m.kind].emoji} ${KIND[m.kind].one}`,
          }));
        setHits(list); setSel(0); setState("done"); setOpen(true);
      } catch (e) { if ((e as Error).name !== "AbortError") setState("error"); }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, mode, kind]);

  useEffect(() => {
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", out);
    return () => removeEventListener("pointerdown", out);
  }, []);

  const go = (h: Hit) => { setOpen(false); location.href = h.href; };
  const show = open && q.trim().length >= 2;

  return (
    <div ref={box} className="relative">
      <label className="relative block">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (!hits.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            else if (e.key === "Enter") { e.preventDefault(); go(hits[sel]); }
            else if (e.key === "Escape") setOpen(false);
          }}
          placeholder={placeholder ?? (mode === "games" ? "Chercher un jeu…" : "Chercher un film, une série, un animé…")}
          aria-label={placeholder ?? "Rechercher"} role="combobox" aria-expanded={show} aria-controls="qs-list" autoComplete="off"
          className="min-h-14 w-full rounded-2xl border border-white/15 bg-card pl-12 pr-10 text-[17px] text-ink placeholder:text-faint transition focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/25" />
        {state === "loading" && <span aria-hidden="true" className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-white/20 border-t-violet-hi" />}
      </label>
      <AnimatePresence>
        {show && (
          <motion.ul id="qs-list" role="listbox" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
            className="absolute inset-x-0 top-full z-40 mt-2 max-h-[min(70vh,520px)] overflow-y-auto rounded-2xl border border-white/12 bg-night2/95 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,.9)] backdrop-blur-xl">
            {state === "error" ? <li className="p-4 text-center text-sm text-mute">La recherche ne répond pas. Réessaie.</li>
              : state === "loading" && !hits.length ? <li className="p-4 text-center text-sm text-mute">Recherche…</li>
              : hits.length ? hits.map((h, i) => (
                <li key={h.key} role="option" aria-selected={i === sel}>
                  <a href={h.href} onMouseEnter={() => setSel(i)} onClick={(e) => { e.preventDefault(); go(h); }}
                    className={`flex items-center gap-3 rounded-xl p-2 transition ${i === sel ? "bg-white/10" : ""}`}>
                    <span className={`relative shrink-0 overflow-hidden rounded-md ${mode === "games" ? "w-10" : "w-9"}`}>
                      <span className={`relative block ${mode === "games" ? "aspect-[3/4]" : "aspect-[2/3]"}`} style={{ "--cover-fs": "7px" } as React.CSSProperties}>
                        <Cover fill game={{ name: h.title, cover_url: h.image }} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{h.title}</b>
                      <span className="block truncate text-xs text-mute">{h.line}</span>
                    </span>
                    {h.badge && <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold capitalize text-ink2">{h.badge}</span>}
                  </a>
                </li>
              )) : <li className="p-4 text-center text-sm text-mute">Rien trouvé pour « {q.trim()} ».</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
