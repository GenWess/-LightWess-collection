"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { fmtNote, ratingWord as word } from "@/lib/rating";

const PATH = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z";
const GOLD = "#FFD45C";

function Star({ fill, size, preview }: { fill: 0 | 0.5 | 1; size: number; preview?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="block">
      <path d={PATH} fill="currentColor" className="text-white/15" />
      {fill > 0 && (
        <path d={PATH} fill={GOLD} opacity={preview ? 0.55 : 1} style={fill === 0.5 ? { clipPath: "inset(0 50% 0 0)" } : undefined} />
      )}
      {fill === 0.5 && <path d="M12 3.2V17" stroke={GOLD} strokeWidth="1" strokeOpacity={0.6} />}
    </svg>
  );
}

const fillOf = (v: number | null, i: number): 0 | 0.5 | 1 => (v == null ? 0 : v >= i ? 1 : v >= i - 0.5 ? 0.5 : 0);

/** Affichage d'une note (lecture seule). */
export function Stars({ value, size = 15 }: { value: number | null; size?: number }) {
  if (value == null) return null;
  const v = Math.round(value * 2) / 2;
  return (
    <span className="inline-flex gap-0.5 align-middle" role="img" aria-label={`${fmtNote(v)} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} fill={fillOf(v, i)} />)}
    </span>
  );
}

/**
 * Saisie d'une note sur 5, par demi-étoiles.
 * - Moitié gauche d'une étoile = demi-étoile (ex. 3,5), moitié droite = étoile pleine.
 * - On peut aussi glisser le doigt (ou la souris) le long des étoiles.
 * - Au survol, l'aperçu s'affiche avant de cliquer, avec la note en chiffres et en mots.
 * - Clavier : flèches = ±0,5, Suppr = effacer.
 */
export function StarInput({ value, onChange, label, size = 28, hint = false, compact = false }: {
  value: number | null; onChange: (v: number | null) => void; label: string; size?: number;
  /** Affiche l'astuce « moitié d'étoile » sous les étoiles. */
  hint?: boolean;
  /** Version courte (catégories) : juste le chiffre à droite. */
  compact?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [bump, setBump] = useState(0);
  const dragging = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const cell = size + 6;
  const shown = hover ?? value;

  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - r.left, 0), cell * 5 - 0.01);
    const i = Math.floor(x / cell);
    return i + ((x - i * cell) < cell / 2 ? 0.5 : 1);
  };
  const commit = (v: number | null) => { if (v !== value) { onChange(v); setBump((b) => b + 1); } };
  const step = (d: number) => commit(Math.min(5, Math.max(0.5, (value ?? (d > 0 ? 0 : 1)) + d)));

  return (
    <div className={`inline-flex flex-col ${compact ? "" : "gap-1"}`}>
      <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <div
          ref={box}
          role="slider" tabIndex={0} aria-label={label} aria-valuemin={0.5} aria-valuemax={5} aria-valuenow={value ?? undefined}
          aria-valuetext={value == null ? "Pas de note" : `${fmtNote(value)} sur 5, ${word(value)}`}
          className="relative flex cursor-pointer select-none rounded-xl [touch-action:pan-y]"
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || dragging.current) setHover(at(e.clientX));
            if (dragging.current) commit(at(e.clientX));
          }}
          onPointerLeave={() => { if (!dragging.current) setHover(null); }}
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); commit(at(e.clientX)); setHover(at(e.clientX)); }}
          onPointerUp={(e) => { dragging.current = false; e.currentTarget.releasePointerCapture(e.pointerId); if (e.pointerType !== "mouse") setHover(null); }}
          onPointerCancel={() => { dragging.current = false; setHover(null); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); step(0.5); }
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); step(-0.5); }
            else if (e.key === "Home") { e.preventDefault(); commit(0.5); }
            else if (e.key === "End") { e.preventDefault(); commit(5); }
            else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); commit(null); }
          }}
        >
          {[1, 2, 3, 4, 5].map((i) => {
            const f = fillOf(shown, i);
            const pop = bump > 0 && value != null && value >= i - 0.5;
            return (
              <motion.span key={pop ? `${i}-${bump}` : i} className="grid place-items-center" style={{ width: cell, height: Math.max(40, size + 10) }}
                initial={pop ? { scale: 1.3 } : false} animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 14, delay: (i - 1) * 0.025 }}>
                <Star fill={f} size={size} preview={hover != null && hover !== value} />
              </motion.span>
            );
          })}
        </div>

        {/* La note en clair : chiffre + mot */}
        <div className="flex items-center gap-1">
          <div className={`flex flex-col leading-none ${compact ? "min-w-[30px]" : "min-w-[66px]"}`} aria-hidden="true">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.b key={shown ?? "x"} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.14 }}
                className={`font-display tabular-nums ${compact ? "text-[15px]" : "text-[26px]"} ${shown == null ? "text-faint" : hover != null && hover !== value ? "text-[#FFD45C]/70" : "text-[#FFD45C]"}`}>
                {shown == null ? "–" : fmtNote(shown)}{!compact && shown != null && <span className="text-sm text-mute">/5</span>}
              </motion.b>
            </AnimatePresence>
            {!compact && <span className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-ink2">{shown == null ? "Pas noté" : word(shown)}</span>}
          </div>
          {value != null && (
            <button type="button" onClick={() => commit(null)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs text-faint transition hover:bg-white/10 hover:text-ink" aria-label={`Effacer la note ${label}`} title="Effacer">✕</button>
          )}
        </div>
      </div>
      {hint && (
        <p className="text-xs leading-relaxed text-mute">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="mr-1 inline-block -translate-y-px align-middle"><path d={PATH} fill="currentColor" opacity=".25" /><path d={PATH} fill={GOLD} style={{ clipPath: "inset(0 50% 0 0)" }} /></svg>
          Demi-étoiles possibles : touche la <b className="font-semibold text-ink2">moitié gauche</b> d&apos;une étoile, ou glisse le doigt dessus.
        </p>
      )}
    </div>
  );
}
