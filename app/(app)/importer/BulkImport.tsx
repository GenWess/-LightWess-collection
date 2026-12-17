"use client";

import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import Cover from "@/components/Cover";
import { StarInput } from "@/components/Stars";
import { btnGhost, btnPrimary } from "@/components/ui";
import { parseBulk, parseLetterboxd, type BulkEntry } from "@/lib/bulk-parse";
import { KIND, KINDS, MEDIA_STATUSES, type CardMedia, type Kind, type MediaStatus } from "@/lib/media";
import { toast } from "@/lib/toast";

type Row = BulkEntry & { id: number; cands: CardMedia[]; pick: number; on: boolean; state: "found" | "none"; status?: MediaStatus };
/** « En cours » et « À jour » n'existent que pour les séries et les animés en épisodes. */
const fitStatus = (s: MediaStatus, c?: CardMedia): MediaStatus => (c?.type === "movie" && (s === "en_cours" || s === "a_jour") ? "vu" : s);
const STATUS_HINT: Record<MediaStatus, string> = { a_voir: "pas encore vus", en_cours: "en train de regarder", a_jour: "séries à jour, j'attends la suite", vu: "finis", abandonne: "lâchés en route" };
type Source = "text" | "letterboxd" | "screen";

const EXAMPLE = `Your Name 2016 9/10
Akira (1988) 4,5
Le Voyage de Chihiro 5★
Perfect Blue 1997 ★★★★½
Frieren 10/10
Arcane`;

declare global { interface Window { Tesseract?: { recognize: (img: File, lang: string, opts?: { logger?: (m: { status: string; progress: number }) => void }) => Promise<{ data: { text: string } }> } } }

/** Lecture de texte dans une image, directement dans le navigateur (rien n'est envoyé ailleurs que chez le fournisseur du moteur). */
async function loadOcr() {
  if (window.Tesseract) return window.Tesseract;
  await new Promise<void>((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload = () => res(); s.onerror = () => rej(new Error("ocr"));
    document.head.appendChild(s);
  });
  return window.Tesseract!;
}

const chip = (on: boolean) => `min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${on ? "border-transparent bg-ink text-night" : "border-white/15 text-ink2 hover:bg-white/5"}`;

export default function BulkImport({ handle }: { handle: string }) {
  const [kind, setKind] = useState<Kind | "tout">("tout");
  const [status, setStatus] = useState<MediaStatus>("vu");
  const [source, setSource] = useState<Source>("text");
  const [text, setText] = useState("");
  const [lbEntries, setLbEntries] = useState<BulkEntry[]>([]);
  const [lbName, setLbName] = useState("");
  const [ocr, setOcr] = useState<{ busy: boolean; pct: number; msg: string }>({ busy: false, pct: 0, msg: "" });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [phase, setPhase] = useState<"edit" | "matching" | "review" | "importing" | "done">("edit");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ added: number; updated: number; failed: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => (source === "letterboxd" ? lbEntries : parseBulk(text)), [source, lbEntries, text]);

  async function readLetterboxd(files: FileList | null) {
    if (!files?.length) return;
    const all: BulkEntry[] = [];
    for (const f of [...files]) all.push(...parseLetterboxd(await f.text()));
    if (!all.length) return toast("Ce fichier ne ressemble pas à un export Letterboxd (ratings.csv, diary.csv ou watched.csv)", "error");
    setLbEntries(all); setLbName([...files].map((f) => f.name).join(", "));
    toast(`${all.length} films trouvés dans l'export`, "success");
  }

  async function readScreens(files: FileList | null) {
    if (!files?.length) return;
    setOcr({ busy: true, pct: 0, msg: "Chargement de la lecture d'image…" });
    try {
      const T = await loadOcr();
      let out = "";
      const list = [...files].slice(0, 10);
      for (let i = 0; i < list.length; i++) {
        const { data } = await T.recognize(list[i], "fra+eng", {
          logger: (m) => m.status === "recognizing text" && setOcr({ busy: true, pct: (i + m.progress) / list.length, msg: `Lecture de l'image ${i + 1}/${list.length}…` }),
        });
        out += data.text + "\n";
      }
      const clean = out.split("\n").map((l) => l.trim()).filter((l) => l.length > 1).join("\n");
      setText((t) => (t.trim() ? t.trim() + "\n" : "") + clean);
      setSource("text");
      toast("Texte lu ! Vérifie-le et corrige si besoin, puis continue.", "success");
    } catch {
      toast("Impossible de lire l'image. Essaie une capture plus nette, ou écris la liste.", "error");
    }
    setOcr({ busy: false, pct: 0, msg: "" });
  }

  async function match() {
    if (!entries.length) return;
    setPhase("matching"); setProgress(0);
    const found: Row[] = [];
    const step = 30;
    for (let i = 0; i < entries.length; i += step) {
      const chunk = entries.slice(i, i + step);
      const r = await fetch("/api/media/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: chunk.map((e) => ({ title: e.title, year: e.year })), kind: kind === "tout" ? undefined : kind }) }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (!j) { toast("Le catalogue ne répond pas. Réessaie dans un instant.", "error"); setPhase("edit"); return; }
      chunk.forEach((e, k) => {
        const cands = (j.results[k] ?? []) as CardMedia[];
        found.push({ ...e, id: i + k, cands, pick: 0, on: cands.length > 0, state: cands.length ? "found" : "none" });
      });
      setProgress(Math.min(1, (i + step) / entries.length));
    }
    setRows(found); setPhase("review");
  }

  async function retry(id: number, title: string) {
    const r = await fetch("/api/media/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [{ title, year: null }], kind: kind === "tout" ? undefined : kind }) }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    const cands = (j?.results?.[0] ?? []) as CardMedia[];
    setRows((rs) => rs!.map((x) => (x.id === id ? { ...x, title, cands, pick: 0, on: cands.length > 0, state: cands.length ? "found" : "none" } : x)));
    if (!cands.length) toast(`Toujours rien pour « ${title} »`, "error");
  }

  const chosen = rows?.filter((r) => r.on && r.cands[r.pick]) ?? [];

  async function doImport() {
    setPhase("importing"); setProgress(0);
    const total = { added: 0, updated: 0, failed: 0 };
    for (let i = 0; i < chosen.length; i += 20) {
      const items = chosen.slice(i, i + 20).map((r) => {
        const c = r.cands[r.pick];
        const st = fitStatus(r.status ?? status, c);
        return { type: c.type, tmdbId: c.tmdb_id, rating: st === "a_voir" ? null : r.rating, watched: st === "vu" ? r.watched ?? null : null, status: st };
      });
      const res = await fetch("/api/media/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) }).catch(() => null);
      const j = res?.ok ? await res.json().catch(() => null) : null;
      if (j) { total.added += j.added; total.updated += j.updated; total.failed += j.failed; } else total.failed += items.length;
      setProgress(Math.min(1, (i + 20) / chosen.length));
    }
    setResult(total); setPhase("done");
  }

  // ————— Fin —————
  if (phase === "done" && result) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[30px] border border-ok/30 bg-ok/[.06] p-8 text-center">
        <p className="text-5xl" aria-hidden="true">🎉</p>
        <h2 className="mt-3 text-2xl font-bold">{result.added} titre{result.added > 1 ? "s" : ""} ajouté{result.added > 1 ? "s" : ""}</h2>
        <p className="mt-1 text-mute">{[result.updated ? `${result.updated} déjà présent${result.updated > 1 ? "s" : ""}, complété${result.updated > 1 ? "s" : ""}` : "", result.failed ? `${result.failed} n'ont pas pu être ajoutés` : ""].filter(Boolean).join(" · ") || "Tout est passé."}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/u/${handle}/ecrans`} className={btnPrimary}>Voir ma vidéothèque</Link>
          <button onClick={() => { setRows(null); setText(""); setLbEntries([]); setPhase("edit"); setResult(null); }} className={btnGhost}>Importer autre chose</button>
        </div>
      </motion.div>
    );
  }

  // ————— Vérification —————
  if (rows && (phase === "review" || phase === "importing")) {
    const missing = rows.filter((r) => r.state === "none").length;
    return (
      <div className="pb-28">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Vérifie avant d&apos;importer</h2>
            <p className="text-sm text-mute">{rows.length - missing} retrouvé{rows.length - missing > 1 ? "s" : ""}{missing ? ` · ${missing} pas trouvé${missing > 1 ? "s" : ""} (corrige le titre pour réessayer)` : ""}. Pas le bon ? Choisis dans « Autre choix ».</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-mute">Tout mettre en
              <select value="" onChange={(e) => { const v = e.target.value as MediaStatus; if (!v) return; setStatus(v); setRows((rs) => rs!.map((x) => ({ ...x, status: undefined }))); }}
                className="min-h-9 rounded-full border border-white/15 bg-night2 px-3 text-sm font-semibold text-ink focus:border-violet focus:outline-none">
                <option value="">choisir…</option>
                {MEDIA_STATUSES.map((x) => <option key={x.key} value={x.key}>{x.short}</option>)}
              </select>
            </label>
            <button onClick={() => { setRows(null); setPhase("edit"); }} className="text-sm font-semibold text-mute hover:text-ink">← Modifier la liste</button>
          </div>
        </div>
        <ul className="flex flex-col gap-2">
          {rows.map((r) => <ReviewRow key={r.id} r={r} status={r.status ?? status}
            onChange={(p) => setRows((rs) => rs!.map((x) => (x.id === r.id ? { ...x, ...p } : x)))} onRetry={(t) => retry(r.id, t)} />)}
        </ul>
        {/* Barre d'action toujours visible (pouce sur téléphone) */}
        <div className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-2xl items-center gap-3 rounded-[22px] border border-white/12 bg-night2/95 p-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,.85)] backdrop-blur-xl lg:bottom-6 lg:left-[calc(16rem+12px)]">
          {phase === "importing" ? (
            <div className="flex-1">
              <p className="mb-1.5 text-sm font-semibold">Ajout en cours… {Math.round(progress * 100)} %</p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-violet" animate={{ width: `${progress * 100}%` }} /></div>
            </div>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-sm"><b>{chosen.length}</b> <span className="text-mute">titre{chosen.length > 1 ? "s" : ""} sélectionné{chosen.length > 1 ? "s" : ""}</span></p>
              <button onClick={doImport} disabled={!chosen.length} className={btnPrimary}>Importer</button>
            </>
          )}
        </div>
      </div>
    );
  }

  // ————— Saisie —————
  const busy = phase === "matching";
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[26px] border border-line bg-card/80 p-4 sm:p-5">
        <p className="mb-2 text-sm font-semibold text-ink2">Ce sont surtout des…</p>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          <button onClick={() => setKind("tout")} aria-pressed={kind === "tout"} className={chip(kind === "tout")}>Un peu de tout</button>
          {KINDS.map((k) => <button key={k.key} onClick={() => setKind(k.key)} aria-pressed={kind === k.key} className={chip(kind === k.key)}>{k.emoji} {k.label}</button>)}
        </div>
        <p className="mb-2 mt-4 text-sm font-semibold text-ink2">Où j&apos;en suis <span className="font-normal text-mute">(pour tout le lot, modifiable titre par titre ensuite)</span></p>
        <div className="flex flex-wrap gap-2">
          {MEDIA_STATUSES.map((x) => (
            <button key={x.key} onClick={() => setStatus(x.key)} aria-pressed={status === x.key} title={STATUS_HINT[x.key]} className={chip(status === x.key)}>
              {x.key === "vu" ? "✓ " : ""}{x.short}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-mute">{STATUS_HINT[status]}{status === "en_cours" || status === "a_jour" ? " · les films de la liste seront mis en « Vu »" : ""}</p>
      </section>

      <section className="rounded-[26px] border border-line bg-card/80 p-4 sm:p-5">
        <LayoutGroup id="bulk-src">
          <div className="mb-4 flex rounded-full border border-white/10 bg-night2 p-1" role="tablist" aria-label="Source">
            {([["text", "✍️ Texte"], ["letterboxd", "📄 Letterboxd"], ["screen", "📸 Image"]] as [Source, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={source === k} onClick={() => setSource(k)} className="relative min-h-10 flex-1 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold sm:text-sm">
                {source === k && <motion.span layoutId="src-pill" className="absolute inset-0 rounded-full bg-violet" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className={`relative ${source === k ? "text-white" : "text-mute"}`}>{l}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={source} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
            {source === "text" && (
              <>
                <p className="mb-2 text-sm text-mute">Un titre par ligne. L&apos;année et la note sont facultatives, écris-les comme tu veux : <b className="text-ink2">2016</b>, <b className="text-ink2">(1988)</b>, <b className="text-ink2">9/10</b>, <b className="text-ink2">4,5</b>, <b className="text-ink2">★★★★½</b>…</p>
                <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} spellCheck={false}
                  className="min-h-64 w-full rounded-2xl border border-white/15 bg-night2 p-4 text-base leading-relaxed text-ink placeholder:text-faint focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/25" />
              </>
            )}
            {source === "letterboxd" && (
              <div className="flex flex-col gap-3">
                <ol className="list-decimal space-y-1 pl-5 text-sm text-ink2">
                  <li>Sur letterboxd.com : <b>Settings → Import &amp; Export → Export your data</b>.</li>
                  <li>Ouvre le fichier .zip reçu.</li>
                  <li>Choisis ici <b>ratings.csv</b> (tes notes) ou <b>diary.csv</b> (avec les dates). Tu peux mettre les deux.</li>
                </ol>
                <button onClick={() => fileRef.current?.click()} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 p-6 text-center transition hover:border-violet/60 hover:bg-violet/5"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); readLetterboxd(e.dataTransfer.files); }}>
                  <span className="text-3xl" aria-hidden="true">📄</span>
                  <b>{lbName || "Choisir le fichier .csv"}</b>
                  <span className="text-sm text-mute">{lbEntries.length ? `${lbEntries.length} films prêts` : "ou glisse-le ici"}</span>
                </button>
                <input ref={fileRef} type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => readLetterboxd(e.target.files)} />
              </div>
            )}
            {source === "screen" && (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-mute">Une capture de ta liste (Letterboxd, Netflix, Crunchyroll, une note de ton téléphone…). Le site lit le texte, tu vérifies, et c&apos;est parti. Jusqu&apos;à 10 images.</p>
                <button onClick={() => imgRef.current?.click()} disabled={ocr.busy} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 p-6 text-center transition hover:border-violet/60 hover:bg-violet/5 disabled:opacity-60"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); readScreens(e.dataTransfer.files); }}>
                  {ocr.busy ? (
                    <>
                      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-white/15 border-t-violet-hi" aria-hidden="true" />
                      <b>{ocr.msg}</b>
                      <span className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-violet transition-all" style={{ width: `${ocr.pct * 100}%` }} /></span>
                    </>
                  ) : (
                    <><span className="text-3xl" aria-hidden="true">📸</span><b>Choisir des captures</b><span className="text-sm text-mute">ou glisse-les ici</span></>
                  )}
                </button>
                <input ref={imgRef} type="file" accept="image/*" multiple hidden onChange={(e) => readScreens(e.target.files)} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={match} disabled={!entries.length || busy || ocr.busy} className={btnPrimary}>
          {busy ? `Recherche… ${Math.round(progress * 100)} %` : `Retrouver ${entries.length || ""} titre${entries.length > 1 ? "s" : ""}`}
        </button>
        {entries.length > 0 && !busy && <span className="text-sm text-mute">{entries.filter((e) => e.rating != null).length} avec une note · {entries.filter((e) => e.year).length} avec l&apos;année</span>}
      </div>
    </div>
  );
}

function ReviewRow({ r, status: wanted, onChange, onRetry }: { r: Row; status: MediaStatus; onChange: (p: Partial<Row>) => void; onRetry: (t: string) => void }) {
  const c = r.cands[r.pick];
  const status = fitStatus(wanted, c);
  const [fix, setFix] = useState(r.title);
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`flex items-start gap-3 rounded-2xl border p-2.5 transition sm:items-center ${r.state === "none" ? "border-no/30 bg-no/[.05]" : r.on ? "border-line bg-card/80" : "border-line bg-card/30 opacity-55"}`}>
      {r.state === "found" && (
        <input type="checkbox" checked={r.on} onChange={(e) => onChange({ on: e.target.checked })} aria-label={`Importer ${c?.title}`} className="mt-5 h-5 w-5 shrink-0 accent-violet-500 sm:mt-0" />
      )}
      <span className="relative block aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg" style={{ "--cover-fs": "7px" } as React.CSSProperties}>
        <Cover fill game={{ name: c?.title ?? r.title, cover_url: c?.poster_url ?? null }} />
      </span>
      <div className="min-w-0 flex-1">
        {c ? (
          <>
            <p className="truncate font-semibold">{c.title} <span className="font-normal text-mute">{c.year ?? ""}</span></p>
            <p className="truncate text-xs text-faint">{KIND[c.kind].emoji} {KIND[c.kind].one} · écrit « {r.raw.trim().slice(0, 60)} »</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <select value={status} onChange={(e) => onChange({ status: e.target.value as MediaStatus })} aria-label={`Statut de ${c.title}`}
                className={`min-h-8 rounded-full border px-3 text-xs font-semibold focus:border-violet focus:outline-none ${status === "vu" ? "border-ok/40 bg-ok/10 text-ok" : status === "abandonne" ? "border-no/40 bg-no/10 text-no" : "border-white/15 bg-night2 text-ink2"}`}>
                {MEDIA_STATUSES.filter((x) => c.type === "tv" || !x.tvOnly).map((x) => <option key={x.key} value={x.key}>{x.short}</option>)}
              </select>
              {status !== "a_voir" && <StarInput value={r.rating} onChange={(v) => onChange({ rating: v })} size={17} label={`Note de ${c.title}`} compact />}
              {r.cands.length > 1 && (
                <select value={r.pick} onChange={(e) => onChange({ pick: Number(e.target.value), on: true })} aria-label="Autre choix"
                  className="min-h-8 max-w-[220px] rounded-full border border-white/15 bg-night2 px-3 text-xs text-ink2 focus:border-violet focus:outline-none">
                  {r.cands.map((x, i) => <option key={i} value={i}>{i === r.pick ? "Autre choix…" : `${x.title} (${x.year ?? "?"}) · ${KIND[x.kind].one}`}</option>)}
                </select>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-no">Pas trouvé : « {r.title} »</p>
            <form className="mt-1.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); onRetry(fix); }}>
              <input value={fix} onChange={(e) => setFix(e.target.value)} aria-label="Corriger le titre" className="min-h-9 min-w-0 flex-1 rounded-xl border border-white/15 bg-night2 px-3 text-base focus:border-violet focus:outline-none" />
              <button className="rounded-xl bg-white/10 px-3 text-sm font-semibold hover:bg-white/15">Réessayer</button>
            </form>
          </>
        )}
      </div>
    </motion.li>
  );
}
