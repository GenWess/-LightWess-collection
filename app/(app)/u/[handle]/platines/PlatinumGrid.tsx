"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useMemo, useState } from "react";
import GameTile from "@/components/GameTile";
import PeekTile from "@/components/GamePeek";
import { input } from "@/components/ui";
import type { Game, MiniProfile, UserGame } from "@/lib/types";

type Row = UserGame & { game: Game };
export type Rarity = { players: number; platinum: number };

/** Rareté d'un platine sur Lightwess : la part des joueurs du jeu qui l'ont platiné. */
const pct = (r?: Rarity) => (r && r.players ? (r.platinum / r.players) * 100 : 100);
function tier(r?: Rarity) {
  if (!r) return null;
  const p = pct(r);
  if (r.platinum <= 1) return { label: "Unique", cls: "bg-gradient-to-r from-[#ffe08a] to-[#f5b400] text-night" };
  if (p <= 10) return { label: "Légendaire", cls: "bg-[#f5b400] text-night" };
  if (p <= 25) return { label: "Épique", cls: "bg-violet text-white" };
  if (p <= 50) return { label: "Rare", cls: "bg-[#2EB6E8] text-night" };
  return { label: "Commun", cls: "bg-white/80 text-night" };
}

const date = (r: Row) => r.finished_on ?? r.updated_at.slice(0, 10);
const rareFn = (rar: Record<string, Rarity>) => (a: Row, b: Row) =>
  (rar[a.game_id]?.platinum ?? 1) - (rar[b.game_id]?.platinum ?? 1) || pct(rar[a.game_id]) - pct(rar[b.game_id]) ||
  Number(b.difficulty ?? 0) - Number(a.difficulty ?? 0) || Number(b.playtime_hours ?? 0) - Number(a.playtime_hours ?? 0);

const SORTS = {
  recent: { label: "Plus récents", fn: (a: Row, b: Row) => date(b).localeCompare(date(a)) },
  rare: { label: "Plus rares", fn: null },
  ancien: { label: "Plus anciens", fn: (a: Row, b: Row) => date(a).localeCompare(date(b)) },
  dur: { label: "Plus durs", fn: (a: Row, b: Row) => Number(b.difficulty ?? -1) - Number(a.difficulty ?? -1) },
  long: { label: "Plus longs", fn: (a: Row, b: Row) => Number(b.playtime_hours ?? -1) - Number(a.playtime_hours ?? -1) },
  note: { label: "Mieux notés", fn: (a: Row, b: Row) => Number(b.rating ?? -1) - Number(a.rating ?? -1) },
  nom: { label: "A → Z", fn: (a: Row, b: Row) => a.game.name.localeCompare(b.game.name, "fr") },
} as const;
type SortKey = keyof typeof SORTS;

const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : undefined);

export default function PlatinumGrid({ rows, rarity, isMe, owner }: { rows: Row[]; rarity: Record<string, Rarity>; isMe: boolean; owner: MiniProfile }) {
  const [sort, setSort] = useState<SortKey>("recent");
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const fn = sort === "rare" ? rareFn(rarity) : SORTS[sort].fn!;
    return rows.filter((r) => !n || r.game.name.toLowerCase().includes(n)).sort(fn);
  }, [rows, rarity, sort, q]);

  // Le petit texte sous la jaquette s'adapte au tri choisi.
  const sub = (r: Row) => {
    const rr = rarity[r.game_id];
    if (sort === "rare" && !rr) return fmtDate(r.finished_on);
    if (sort === "rare") return rr.platinum <= 1 ? "Seul platine du site" : `${Math.round(pct(rr))} % l'ont platiné`;
    if (sort === "dur") return r.difficulty != null ? `Difficulté ${String(Number(r.difficulty)).replace(".", ",")}/5` : "Difficulté ?";
    if (sort === "long") return r.playtime_hours != null ? `${r.playtime_hours} h` : "Durée ?";
    if (sort === "note") return r.rating != null ? `★ ${String(Number(r.rating)).replace(".", ",")}` : "Pas noté";
    return fmtDate(r.finished_on);
  };

  return (
    <div className="mt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <LayoutGroup id="plat-sort">
          <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:rounded-full sm:border sm:border-white/10 sm:bg-card sm:p-1 sm:px-1" role="tablist" aria-label="Trier les platines">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <button key={k} role="tab" aria-selected={sort === k} onClick={() => setSort(k)}
                className={`relative min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold max-sm:border ${sort === k ? "max-sm:border-transparent" : "max-sm:border-white/15"}`}>
                {sort === k && <motion.span layoutId="plat-pill" className="absolute inset-0 rounded-full bg-gradient-to-r from-[#ffe08a] to-[#f5b400]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className={`relative ${sort === k ? "text-night" : "text-mute"}`}>{k === "rare" ? "💎 " : ""}{SORTS[k].label}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
        {rows.length > 8 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un platine" aria-label="Chercher un platine" className={`${input} min-h-11 sm:ml-auto sm:max-w-60`} />}
      </div>
      {sort === "rare" && <p className="mt-2 text-xs text-mute">Rareté = la part des joueurs de Lightwess qui ont joué au jeu et l&apos;ont platiné.</p>}

      <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((r, i) => {
            const t = tier(rarity[r.game_id]);
            return (
              <motion.div key={r.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 380, damping: 32, delay: Math.min(i, 18) * 0.012 }}
                className="relative rounded-[18px] p-[3px] shadow-[0_0_28px_-10px_#f5b400]" style={{ background: "linear-gradient(135deg,#ffe08a,#f5b400 45%,#8a5a00)" }}>
                {t && <span className={`absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-lg ${t.cls}`}>{t.label}</span>}
                <div className="rounded-[15px] bg-night2 px-1 pb-1.5 pt-1">
                  {isMe ? <GameTile game={r.game} entry={r} sub={sub(r)} /> : <PeekTile row={r} owner={owner} sub={sub(r)} />}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {!list.length && <p className="mt-6 text-center text-mute">Aucun platine ne correspond.</p>}
    </div>
  );
}
