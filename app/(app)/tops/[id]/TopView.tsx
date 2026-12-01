"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Sheet from "@/components/Sheet";
import { btnDanger, btnGhost, btnPrimary, input, label } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { copy } from "@/lib/social";
import { toast } from "@/lib/toast";
import { searchWiki, themeOf, type Top, type TopItem, type WikiHit } from "@/lib/tops";
import type { MiniProfile } from "@/lib/types";
import { Toggle } from "../../listes/NewList";

const POSITIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const GOLD = "#f5b400", SILVER = "#c9ced8", BRONZE = "#d08a4a";
const medal = (p: number) => (p === 1 ? GOLD : p === 2 ? SILVER : p === 3 ? BRONZE : null);

/** Image carrée d'un élément (ou ses initiales si pas d'image). */
function Pic({ it, className = "", color }: { it: TopItem | undefined; className?: string; color?: string }) {
  return (
    <div className={`overflow-hidden bg-night2 ${className}`} style={color ? { borderColor: color } : undefined}>
      {it?.image_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={it.image_url} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
        : <span className="grid h-full w-full place-items-center bg-gradient-to-br from-violet/30 to-transparent font-display text-xl font-bold text-ink2">{it ? it.name.slice(0, 2).toUpperCase() : "+"}</span>}
    </div>
  );
}

export default function TopView({ top, author, items: initial, isOwner, startEditing }: {
  top: Top; author: MiniProfile; items: TopItem[]; isOwner: boolean; startEditing: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [meta, setMeta] = useState(top);
  const [items, setItems] = useState<Record<number, TopItem>>(() => Object.fromEntries(initial.map((i) => [i.position, i])));
  const [editing, setEditing] = useState(startEditing && isOwner);
  const [slot, setSlot] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const theme = themeOf(meta.theme);
  const count = Object.keys(items).length;

  async function saveMeta(patch: Partial<Top>) {
    setMeta((m) => ({ ...m, ...patch }));
    const { error } = await supabase.from("tops").update(patch).eq("id", meta.id);
    if (error) toast("Impossible d'enregistrer", "error");
  }
  async function saveItem(it: TopItem) {
    setItems((s) => ({ ...s, [it.position]: it }));
    const { error } = await supabase.from("top_items").upsert({ top_id: meta.id, ...it }, { onConflict: "top_id,position" });
    if (error) return toast("Impossible d'enregistrer", "error");
    void supabase.from("tops").update({ title: meta.title }).eq("id", meta.id); // met à jour « modifié le »
  }
  async function removeItem(p: number) {
    setItems((s) => { const n = { ...s }; delete n[p]; return n; });
    await supabase.from("top_items").delete().eq("top_id", meta.id).eq("position", p);
  }
  /** Échange la place p avec la place voisine (p + d). */
  async function move(p: number, d: number) {
    const q = p + d;
    if (q < 1 || q > 10) return;
    const a = items[p], b = items[q];
    setItems((s) => {
      const n = { ...s };
      if (b) n[p] = { ...b, position: p }; else delete n[p];
      if (a) n[q] = { ...a, position: q }; else delete n[q];
      return n;
    });
    const up = [a && { top_id: meta.id, ...a, position: q }, b && { top_id: meta.id, ...b, position: p }].filter(Boolean);
    const { error } = await supabase.from("top_items").upsert(up as object[], { onConflict: "top_id,position" });
    if (!error && (!a || !b)) await supabase.from("top_items").delete().eq("top_id", meta.id).eq("position", a ? p : q);
    if (error) toast("Impossible de déplacer", "error");
  }
  async function del() {
    const { error } = await supabase.from("tops").delete().eq("id", meta.id);
    if (error) return toast("Impossible de supprimer", "error");
    toast("Top supprimé"); router.push("/tops"); router.refresh();
  }
  async function share() {
    if (await copy(`${location.origin}/tops/${meta.id}`)) toast(meta.is_public ? "Lien du top copié" : "Lien copié (le top est privé : seul toi peux l'ouvrir)", "success");
  }

  const open = (p: number) => isOwner && (editing || !items[p]) && setSlot(p);

  return (
    <div className="fade-up">
      {/* En-tête */}
      <section className="relative isolate overflow-hidden rounded-[30px] border border-white/10 p-5 sm:p-8"
        style={{ background: `radial-gradient(80% 120% at 90% 0%, ${GOLD}33, transparent 60%), linear-gradient(135deg, #8b5cf633, #15121d)` }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <span aria-hidden="true" className="grid h-20 w-20 shrink-0 place-items-center rounded-3xl bg-white/[.07] text-5xl">{meta.emoji || theme.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink2">
              <Link href={`/u/${author.handle}`} className="flex items-center gap-2 font-semibold hover:underline"><Avatar profile={author} size={22} />{author.display_name || `@${author.handle}`}</Link>
              <span className="text-faint">·</span><span>{count}/10</span>
              {!meta.is_public && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold">🔒 Privé</span>}
            </p>
            {editing ? (
              <input className={`${input} mt-2 font-display text-2xl font-bold`} defaultValue={meta.title} maxLength={80} aria-label="Titre du top"
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== meta.title && saveMeta({ title: e.target.value.trim() })} />
            ) : (
              <h1 className="mt-1 text-balance font-display text-[clamp(28px,4.4vw,46px)] font-bold leading-[1.05]">{meta.title}</h1>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={share} className={`${btnGhost} backdrop-blur`}>Partager</button>
            {isOwner && <button onClick={() => { setEditing((e) => !e); if (editing) router.refresh(); }} className={editing ? btnPrimary : `${btnGhost} backdrop-blur`}>{editing ? "Terminé" : "Modifier"}</button>}
          </div>
        </div>
      </section>

      {isOwner && editing && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1"><Toggle on={meta.is_public} set={(v) => saveMeta({ is_public: v })} title="Public" desc={meta.is_public ? "Visible par tous les membres, sur ton profil" : "Visible seulement par toi"} /></div>
          {confirmDel ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-no/40 bg-no/10 p-3">
              <span className="text-sm font-semibold">Supprimer ce top ?</span>
              <button className={`${btnDanger} min-h-10`} onClick={del}>Oui</button>
              <button className={`${btnGhost} min-h-10`} onClick={() => setConfirmDel(false)}>Non</button>
            </div>
          ) : <button className={btnDanger} onClick={() => setConfirmDel(true)}>Supprimer le top</button>}
        </div>
      )}

      {isOwner && editing && <p className="mt-4 text-sm text-mute">Touche une place pour la remplir ou la changer. Les flèches font monter ou descendre.</p>}

      {/* Podium 2 · 1 · 3 */}
      <div className="mt-6 grid grid-cols-3 items-end gap-3 sm:gap-5">
        {[2, 1, 3].map((p) => {
          const it = items[p];
          return (
            <motion.div key={p} layout className={`flex flex-col items-center ${p === 1 ? "" : "pt-8"}`}>
              <button type="button" onClick={() => open(p)} disabled={!isOwner || (!editing && !!it)}
                className="group relative w-full max-w-[220px] text-left disabled:cursor-default">
                <Pic it={it} color={medal(p)!} className={`aspect-square w-full rounded-3xl border-[3px] shadow-[0_20px_40px_-16px_rgba(0,0,0,.9)] transition ${isOwner ? "group-enabled:group-hover:-translate-y-1" : ""}`} />
                <span className="absolute -top-3 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border-2 border-night font-display text-base font-bold text-night shadow-lg" style={{ background: medal(p)! }}>{p}</span>
              </button>
              <p className="mt-2 line-clamp-2 text-center text-sm font-bold sm:text-base">{it?.name ?? (isOwner ? "À remplir" : "—")}</p>
              {it?.note && <p className="line-clamp-2 text-center text-xs text-mute">{it.note}</p>}
              {isOwner && editing && <Arrows p={p} move={move} />}
            </motion.div>
          );
        })}
      </div>

      {/* Places 4 à 10 */}
      <ol className="mt-6 flex flex-col gap-2">
        {POSITIONS.slice(3).map((p) => {
          const it = items[p];
          if (!it && !isOwner) return null;
          return (
            <motion.li key={p} layout className="flex items-center gap-3 rounded-2xl border border-line bg-card/70 p-2 pr-3">
              <span className="w-8 shrink-0 text-center font-display text-xl font-bold text-mute">{p}</span>
              <button type="button" onClick={() => open(p)} disabled={!isOwner || (!editing && !!it)} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
                <Pic it={it} className="h-14 w-14 shrink-0 rounded-xl" />
                <span className="min-w-0">
                  <b className={`block truncate ${it ? "" : "font-semibold text-mute"}`}>{it?.name ?? "Ajouter…"}</b>
                  {it?.note && <span className="block truncate text-sm text-mute">{it.note}</span>}
                </span>
              </button>
              {isOwner && editing && <Arrows p={p} move={move} />}
            </motion.li>
          );
        })}
      </ol>
      {!count && !isOwner && <p className="mt-6 rounded-3xl border border-dashed border-white/15 p-10 text-center text-mute">Ce top est encore vide.</p>}

      <SlotEditor
        open={slot != null} position={slot ?? 1} item={slot != null ? items[slot] : undefined} hint={theme.hint}
        onClose={() => setSlot(null)}
        onSave={async (it) => { await saveItem(it); setSlot(null); }}
        onRemove={async (p) => { await removeItem(p); setSlot(null); }}
      />
    </div>
  );
}

function Arrows({ p, move }: { p: number; move: (p: number, d: number) => void }) {
  const b = "grid h-9 w-9 place-items-center rounded-full border border-white/12 text-ink2 transition hover:bg-white/10 disabled:opacity-30";
  return (
    <span className="mt-1 flex shrink-0 gap-1">
      <button type="button" className={b} disabled={p === 1} onClick={() => move(p, -1)} aria-label={`Monter la place ${p}`}>↑</button>
      <button type="button" className={b} disabled={p === 10} onClick={() => move(p, 1)} aria-label={`Descendre la place ${p}`}>↓</button>
    </span>
  );
}

/** Réduit une image en carré avant l'envoi. */
async function square(file: File, size = 480): Promise<Blob> {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const s = Math.max(size / img.width, size / img.height);
  c.getContext("2d")!.drawImage(img, (size - img.width * s) / 2, (size - img.height * s) / 2, img.width * s, img.height * s);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Image illisible"))), "image/webp", 0.86));
}

/** Fenêtre pour remplir une place : nom (avec recherche d'image), image perso, petit mot. */
function SlotEditor({ open, position, item, hint, onClose, onSave, onRemove }: {
  open: boolean; position: number; item?: TopItem; hint: string;
  onClose: () => void; onSave: (it: TopItem) => Promise<void>; onRemove: (p: number) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [hits, setHits] = useState<WikiHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const picked = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? ""); setImage(item?.image_url ?? null); setNote(item?.note ?? ""); setUrl(""); setHits([]);
    picked.current = !!item;
  }, [open, item]);

  // Recherche d'images pendant qu'on tape (Wikipédia, photos libres de droits).
  useEffect(() => {
    if (!open || picked.current) return;
    const q = name.trim();
    if (q.length < 2) { setHits([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try { setHits(await searchWiki(q, ctl.signal)); } catch { /* coupé */ }
      setSearching(false);
    }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [name, open]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const path = `${user!.id}/top-${Date.now()}.webp`;
      const { error } = await supabase.storage.from("media").upload(path, await square(file), { contentType: "image/webp" });
      if (error) throw error;
      setImage(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
    } catch (e) { toast("Envoi impossible : " + (e as Error).message, "error"); }
    setBusy(false);
  }

  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    await onSave({ position, name: name.trim().slice(0, 80), image_url: image, note: note.trim().slice(0, 200) || null });
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} label={`Place n°${position}`} className="max-w-lg">
      <div className="flex flex-col gap-4 overflow-y-auto p-5 pt-2 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Pic it={name ? { position, name, image_url: image, note: null } : undefined} className="h-24 w-24 rounded-2xl border-2 border-white/15" />
            <span className="absolute -left-2 -top-2 grid h-8 w-8 place-items-center rounded-full border-2 border-night font-display text-sm font-bold text-night" style={{ background: medal(position) ?? "#c7a4ff" }}>{position}</span>
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">Place n°{position}</h2>
            <p className="text-sm text-mute">Tape un nom : choisis une photo dans les résultats, ou mets la tienne.</p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tn" className={label}>Nom</label>
          <input id="tn" className={input} maxLength={80} value={name} autoFocus placeholder={hint}
            onChange={(e) => { picked.current = false; setName(e.target.value); }} />
          <AnimatePresence>
            {!picked.current && (hits.length > 0 || searching) && (
              <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1 flex max-h-72 flex-col gap-1 overflow-y-auto rounded-2xl border border-white/10 bg-night2 p-1.5">
                {searching && !hits.length && <li className="p-3 text-sm text-mute">Recherche…</li>}
                {hits.map((h) => (
                  <li key={h.title}>
                    <button type="button" className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-white/5"
                      onClick={() => { picked.current = true; setName(h.title.replace(/\s*\(.*\)$/, "")); if (h.image) setImage(h.image); setHits([]); }}>
                      {h.image
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={h.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" referrerPolicy="no-referrer" />
                        : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/5 text-xs text-faint">—</span>}
                      <span className="min-w-0"><b className="block truncate text-sm">{h.title}</b>{h.description && <span className="block truncate text-xs text-mute">{h.description}</span>}</span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={label}>Image</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btnGhost} min-h-10`} onClick={() => fileRef.current?.click()} disabled={busy}>📷 Mettre ma photo</button>
            {image && <button type="button" className={`${btnGhost} min-h-10`} onClick={() => setImage(null)}>Enlever l&apos;image</button>}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </div>
          <div className="flex gap-2">
            <input className={`${input} min-h-10 text-sm`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…ou colle le lien d'une image (https://…)" />
            <button type="button" className={`${btnGhost} min-h-10`} disabled={!/^https:\/\/\S+$/.test(url.trim())} onClick={() => { setImage(url.trim()); setUrl(""); }}>OK</button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tno" className={label}>Petit mot (facultatif)</label>
          <input id="tno" className={input} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pourquoi à cette place ?" />
        </div>

        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} onClick={save} disabled={busy || !name.trim()}>{busy ? "…" : "Enregistrer"}</button>
          {item && <button className={btnDanger} onClick={() => onRemove(position)} disabled={busy}>Vider la place</button>}
          <button className={btnGhost} onClick={onClose}>Annuler</button>
        </div>
      </div>
    </Sheet>
  );
}
