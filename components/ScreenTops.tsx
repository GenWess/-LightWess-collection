"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Poster } from "./MediaCard";
import MediaPeek, { type MediaEntry, type PeekMedia } from "./MediaPeek";
import type { MiniProfile } from "@/lib/types";
import Sheet from "./Sheet";
import { Stars } from "./Stars";
import { input } from "./ui";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { KIND, KINDS, KIND_PATH, MEDIA_STATUS_LABEL, type Kind, type Media, type MediaStatus } from "@/lib/media";

export type TopItem = Media & { rating: number | null; entry?: MediaEntry };
export type Candidate = { media: Media; rating: number | null; status: MediaStatus };
type Show = Record<Kind, boolean>;
const COL: Record<Kind, string> = { film: "show_top_film", serie: "show_top_serie", anime: "show_top_anime" };

/**
 * Les tops Films / Séries / Animés du profil, en widgets.
 * Sur son propre profil : l'œil ouvert = tout le monde le voit, l'œil barré = caché aux autres.
 */
export default function ScreenTops({ mine, handle, show: initialShow, tops: initialTops, candidates, link = true, owner }: {
  /** Sur le profil de quelqu'un d'autre : toucher un titre ouvre son avis sans quitter la page. */
  owner?: MiniProfile;
  link?: boolean; mine: boolean; handle: string; show: Show; tops: Record<Kind, (TopItem | null)[]>; candidates?: Record<Kind, Candidate[]>;
}) {
  const router = useRouter();
  const [show, setShow] = useState(initialShow);
  const [tops, setTops] = useState(initialTops);
  const [editing, setEditing] = useState<Kind | null>(null);
  const [peek, setPeek] = useState<PeekMedia | null>(null);
  const onPeek = !mine && owner ? (m: TopItem) => m.entry && setPeek({ media: m, entry: m.entry }) : undefined;
  useEffect(() => setTops(initialTops), [initialTops]);
  useEffect(() => setShow(initialShow), [initialShow]);

  const kinds = KINDS.map((k) => k.key).filter((k) => mine || (show[k] && tops[k].some(Boolean)));
  if (!kinds.length) return null;

  async function toggle(k: Kind) {
    const next = !show[k];
    setShow((s) => ({ ...s, [k]: next }));
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = user ? await supabase.from("profiles").update({ [COL[k]]: next }).eq("id", user.id) : { error: true };
    if (error) { setShow((s) => ({ ...s, [k]: !next })); return toast("Impossible de changer la visibilité", "error"); }
    toast(next ? `${KIND[k].top} visible sur ton profil` : `${KIND[k].top} masqué pour les autres`, next ? "success" : "info");
  }

  async function assign(k: Kind, rank: number, media: Media | null) {
    const before = tops;
    const item = media ? { ...media, rating: candidates?.[k].find((c) => c.media.id === media.id)?.rating ?? null } : null;
    setTops((t) => ({ ...t, [k]: t[k].map((x, i) => (i === rank - 1 ? item : x && media && x.id === media.id ? null : x)) }));
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const r1 = await supabase.from("user_media").update({ top_rank: null }).eq("user_id", user.id).eq("kind", k).eq("top_rank", rank);
    let err = r1.error;
    if (media && !err) {
      const r2 = await supabase.from("user_media").update({ top_rank: null }).eq("user_id", user.id).eq("media_id", media.id);
      const r3 = await supabase.from("user_media").update({ top_rank: rank }).eq("user_id", user.id).eq("media_id", media.id);
      err = r2.error || r3.error;
    }
    if (err) { setTops(before); return toast("Impossible d'enregistrer ton top", "error"); }
    router.refresh();
  }

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Films, séries &amp; animés</h2>
          <p className="text-sm text-mute">{mine ? "Tes tops. L'œil choisit ce que les autres voient." : "Ses tops préférés."}</p>
        </div>
        {link && <Link href={`/u/${handle}/ecrans`} className="shrink-0 text-sm font-semibold text-violet-hi hover:underline">Tout voir →</Link>}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
        {kinds.map((k, i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 300, damping: 28 }}
            className="w-[86%] shrink-0 snap-start sm:w-[400px] lg:w-auto">
            <Widget kind={k} items={tops[k]} mine={mine} visible={show[k]} handle={handle} onToggle={() => toggle(k)} onEdit={() => setEditing(k)} onPeek={onPeek} />
          </motion.div>
        ))}
      </div>
      {owner && !mine && <MediaPeek item={peek} owner={owner} onClose={() => setPeek(null)} />}
      {mine && candidates && editing && (
        <Picker kind={editing} items={tops[editing]} candidates={candidates[editing]} onClose={() => setEditing(null)} onAssign={(rank, m) => assign(editing, rank, m)} />
      )}
    </section>
  );
}

function Eye({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
      {!open && <path d="M3 3l18 18" />}
    </svg>
  );
}

function Widget({ kind, items, mine, visible, handle, onToggle, onEdit, onPeek }: {
  kind: Kind; items: (TopItem | null)[]; mine: boolean; visible: boolean; handle: string; onToggle: () => void; onEdit: () => void; onPeek?: (m: TopItem) => void;
}) {
  // Lien vers la fiche (son propre profil) ou ouverture de l'avis sur place (profil d'un autre).
  const Open = ({ m, className, children }: { m: TopItem; className: string; children: React.ReactNode }) =>
    onPeek && m.entry
      ? <button type="button" onClick={() => onPeek(m)} className={`${className} w-full text-left`} aria-label={`Voir l'avis sur ${m.title}`}>{children}</button>
      : <Link href={href(m)} className={className}>{children}</Link>;
  const k = KIND[kind];
  const first = items[0] ?? items.find(Boolean) ?? null;
  const rest = items.slice(1);
  const href = (m: TopItem) => `/ecran/${m.id}${mine ? "" : `?de=${encodeURIComponent(handle)}`}`;
  const filled = items.filter(Boolean).length;

  return (
    <article className={`relative isolate flex h-full min-h-[300px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-card p-4 shadow-[0_24px_50px_-28px_rgba(0,0,0,.9)] transition-opacity ${visible ? "" : "opacity-60"}`}>
      {first?.backdrop_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={first.backdrop_url} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-night/40 via-night/75 to-night/95" />

      <header className="flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-lg" aria-hidden="true">{k.emoji}</span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[17px] font-bold leading-tight">{k.top}</h3>
          <p className="text-xs text-mute">{mine && !visible ? "Masqué pour les autres" : `${filled}/5`}</p>
        </div>
        {mine && (
          <>
            <button onClick={onEdit} aria-label={`Modifier mon ${k.top.toLowerCase()}`} title="Modifier"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-black/30 text-ink2 backdrop-blur transition hover:bg-white/10 active:scale-90">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
            </button>
            <button onClick={onToggle} aria-pressed={visible} aria-label={visible ? `${k.top} visible par les autres : cliquer pour le masquer` : `${k.top} masqué : cliquer pour l'afficher`}
              title={visible ? "Visible sur ton profil" : "Masqué pour les autres"}
              className={`grid h-10 w-10 place-items-center rounded-full border backdrop-blur transition active:scale-90 ${visible ? "border-violet/60 bg-violet/25 text-white" : "border-white/15 bg-black/30 text-mute"}`}>
              <Eye open={visible} />
            </button>
          </>
        )}
      </header>

      {filled === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-mute">{mine ? `Choisis tes 5 ${k.label.toLowerCase()} ${kind === "serie" ? "préférées" : "préférés"}.` : "Rien pour l'instant."}</p>
          {mine && <button onClick={onEdit} className="rounded-full bg-violet px-4 py-2 text-sm font-semibold text-white">Composer mon top</button>}
        </div>
      ) : (
        <div className="mt-4 grid flex-1 grid-cols-[42%_1fr] gap-3">
          {items[0] ? (
            <Open m={items[0]} className="group relative block self-start">
              <Poster m={items[0]} fs={22} className="shadow-[0_16px_30px_-14px_rgba(0,0,0,.9)] ring-2 ring-[#FFD45C]/70 transition group-hover:-translate-y-1">
                <span className="absolute left-1.5 top-1.5 z-[2] grid h-7 w-7 place-items-center rounded-full bg-[#FFD45C] font-display text-sm font-bold text-night">1</span>
              </Poster>
              <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-tight">{items[0].title}</p>
              {items[0].rating != null && <Stars value={Number(items[0].rating)} size={11} />}
            </Open>
          ) : <EmptySlot n={1} mine={mine} onEdit={onEdit} tall />}
          <ol className="flex min-w-0 flex-col gap-1.5">
            {rest.map((m, i) => (
              <li key={i}>
                {m ? (
                  <Open m={m} className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-white/10 active:scale-[.98]">
                    <span className="w-4 shrink-0 text-center font-display text-sm font-bold text-mute">{i + 2}</span>
                    <Poster m={m} fs={6} className="w-9 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold leading-tight">{m.title}</span>
                      {m.rating != null ? <Stars value={Number(m.rating)} size={10} /> : <span className="text-[11px] text-faint">{m.release_year}</span>}
                    </span>
                  </Open>
                ) : <EmptySlot n={i + 2} mine={mine} onEdit={onEdit} />}
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}

function EmptySlot({ n, mine, onEdit, tall }: { n: number; mine: boolean; onEdit: () => void; tall?: boolean }) {
  const cls = `flex items-center gap-2 rounded-xl border border-dashed border-white/15 text-xs text-faint ${tall ? "aspect-[2/3] justify-center" : "h-[58px] px-2"}`;
  return mine
    ? <button onClick={onEdit} className={`${cls} w-full transition hover:border-violet/60 hover:text-ink2`}><span className="font-display font-bold">{n}</span> + Ajouter</button>
    : <div className={cls}><span className="font-display font-bold">{n}</span></div>;
}

/** Fenêtre pour composer son top : on choisit une place, puis on touche un titre. */
function Picker({ kind, items, candidates, onClose, onAssign }: {
  kind: Kind; items: (TopItem | null)[]; candidates: Candidate[]; onClose: () => void; onAssign: (rank: number, m: Media | null) => void;
}) {
  const k = KIND[kind];
  const [slot, setSlot] = useState(() => Math.max(1, items.findIndex((x) => !x) + 1 || 1));
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return candidates.filter((c) => !n || c.media.title.toLowerCase().includes(n))
      .sort((a, b) => Number(b.rating ?? -1) - Number(a.rating ?? -1) || a.media.title.localeCompare(b.media.title, "fr"));
  }, [candidates, q]);
  const rankOf = (id: string) => items.findIndex((x) => x?.id === id) + 1;

  function pick(m: Media) {
    onAssign(slot, m);
    toast(`${m.title} : n°${slot}`, "success");
    const nextEmpty = items.findIndex((x, i) => !x && i + 1 !== slot);
    if (nextEmpty >= 0) setSlot(nextEmpty + 1);
  }

  return (
    <Sheet open onClose={onClose} label={`Composer mon ${k.top.toLowerCase()}`} className="max-w-xl"
      handleArea={
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-2 sm:pt-5">
          <h2 className="text-lg font-bold">{k.emoji} Mon {k.top.toLowerCase()}</h2>
          <button onClick={onClose} className="rounded-full bg-violet px-4 py-2 text-sm font-semibold text-white">Terminé</button>
        </div>
      }>
      <div className="px-5">
        <p className="text-sm text-mute">1. Choisis une place · 2. Touche un titre</p>
        <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label="Place dans le top">
          {items.map((m, i) => (
            <div key={i} className="relative">
              <button role="radio" aria-checked={slot === i + 1} onClick={() => setSlot(i + 1)} aria-label={`Place ${i + 1}${m ? ` : ${m.title}` : " (vide)"}`}
                className={`block w-full rounded-xl transition ${slot === i + 1 ? "ring-[3px] ring-violet-hi ring-offset-2 ring-offset-night2" : "opacity-80 hover:opacity-100"}`}>
                {m ? <Poster m={m} fs={8} className="rounded-xl" /> : <span className="grid aspect-[2/3] place-items-center rounded-xl border border-dashed border-white/20 text-faint">+</span>}
                <span className="absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-xs font-bold">{i + 1}</span>
              </button>
              {m && <button onClick={() => onAssign(i + 1, null)} aria-label={`Retirer ${m.title} du top`} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-no text-[11px] font-bold text-white">✕</button>}
            </div>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Chercher dans mes ${k.label.toLowerCase()}`} aria-label={`Chercher dans mes ${k.label.toLowerCase()}`} className={`${input} mt-4 min-h-11`} />
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {list.length ? (
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {list.map((c) => {
                const r = rankOf(c.media.id);
                return (
                  <motion.li key={c.media.id} layout>
                    <button onClick={() => pick(c.media)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-white/5 active:scale-[.99]">
                      <Poster m={c.media} fs={7} className="w-11 shrink-0 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <b className="block truncate">{c.media.title}</b>
                        <span className="text-xs text-mute">{[c.media.release_year, MEDIA_STATUS_LABEL[c.status]].filter(Boolean).join(" · ")}</span>
                      </span>
                      {c.rating != null && <Stars value={Number(c.rating)} size={12} />}
                      {r > 0 && <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet text-xs font-bold text-white">{r}</span>}
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="p-6 text-center text-sm text-mute">
            {candidates.length ? "Aucun titre ne correspond." : <>Ajoute d&apos;abord des {k.label.toLowerCase()} que tu as vus. <Link href={KIND_PATH[kind]} className="font-semibold text-violet-hi hover:underline">Aller aux {k.label.toLowerCase()} →</Link></>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
