"use client";

import Link from "next/link";
import { LayoutGroup, motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import Cover from "@/components/Cover";
import { StarInput } from "@/components/Stars";
import { btnGhost, btnPrimary } from "@/components/ui";
import { parseGames, type GameEntry, type GameStatus } from "@/lib/bulk-parse";
import { loadOcr } from "@/lib/ocr";
import { toast } from "@/lib/toast";
import { PLATFORMS, STATUSES } from "@/lib/types";

type Cand = { igdb_id: number; name: string; cover_url: string | null; release_year: number | null; platforms: string[] };
type Row = GameEntry & { id: number; cands: Cand[]; pick: number; on: boolean };

const EXAMPLE = `Final Fantasy X PS2 fini 18/20 60h
Zelda Ocarina of Time (N64) platiné ★★★★★
Pokémon Rubis GBA 4,5 120h
Shadow of the Colossus PS2 abandonné
Metal Gear Solid 3 PS2 2004 4/5
Halo 3 Xbox 360 en cours`;

const chip = (on: boolean) => `min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${on ? "border-transparent bg-ink text-night" : "border-white/15 text-ink2 hover:bg-white/5"}`;
const sel = "min-h-8 rounded-full border border-white/15 bg-night2 px-3 text-xs font-semibold text-ink2 focus:border-violet focus:outline-none";

/**
 * Import en vrac de jeux : pour ceux qui ne jouent pas sur Steam ou qui ont plein de souvenirs sur PS2, GameCube, GBA…
 * Une ligne = un jeu ; la console, le statut, la note et les heures écrits sur la ligne sont compris.
 */
export default function GameBulkImport({ handle }: { handle: string }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<GameStatus>("termine");
  const [platform, setPlatform] = useState("");
  const [source, setSource] = useState<"text" | "screen">("text");
  const [ocr, setOcr] = useState({ busy: false, pct: 0, msg: "" });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [phase, setPhase] = useState<"edit" | "matching" | "review" | "importing" | "done">("edit");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ added: number; updated: number; failed: number } | null>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const entries = useMemo(() => parseGames(text), [text]);

  async function readScreens(files: FileList | null) {
    if (!files?.length) return;
    setOcr({ busy: true, pct: 0, msg: "Chargement de la lecture d'image…" });
    try {
      const T = await loadOcr();
      let out = "";
      const list = [...files].slice(0, 10);
      for (let i = 0; i < list.length; i++) {
        const { data } = await T.recognize(list[i], "fra+eng", { logger: (m) => m.status === "recognizing text" && setOcr({ busy: true, pct: (i + m.progress) / list.length, msg: `Lecture de l'image ${i + 1}/${list.length}…` }) });
        out += data.text + "\n";
      }
      setText((t) => (t.trim() ? t.trim() + "\n" : "") + out.split("\n").map((l) => l.trim()).filter((l) => l.length > 1).join("\n"));
      setSource("text");
      toast("Texte lu ! Vérifie-le puis continue.", "success");
    } catch { toast("Impossible de lire l'image. Essaie une capture plus nette, ou écris la liste.", "error"); }
    setOcr({ busy: false, pct: 0, msg: "" });
  }

  async function match() {
    if (!entries.length) return;
    setPhase("matching"); setProgress(0);
    const found: Row[] = [];
    for (let i = 0; i < entries.length; i += 30) {
      const chunk = entries.slice(i, i + 30);
      const r = await fetch("/api/games/match-many", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: chunk.map((e) => ({ title: e.title, year: e.year })) }) }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (!j) { toast("Le catalogue de jeux ne répond pas. Réessaie dans un instant.", "error"); setPhase("edit"); return; }
      chunk.forEach((e, k) => { const cands = (j.results[k] ?? []) as Cand[]; found.push({ ...e, id: i + k, cands, pick: 0, on: cands.length > 0 }); });
      setProgress(Math.min(1, (i + 30) / entries.length));
    }
    setRows(found); setPhase("review");
  }

  async function retry(id: number, title: string) {
    const r = await fetch("/api/games/match-many", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [{ title, year: null }] }) }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    const cands = (j?.results?.[0] ?? []) as Cand[];
    setRows((rs) => rs!.map((x) => (x.id === id ? { ...x, title, cands, pick: 0, on: cands.length > 0 } : x)));
    if (!cands.length) toast(`Toujours rien pour « ${title} »`, "error");
  }

  const chosen = rows?.filter((r) => r.on && r.cands[r.pick]) ?? [];

  async function doImport() {
    setPhase("importing"); setProgress(0);
    const total = { added: 0, updated: 0, failed: 0 };
    for (let i = 0; i < chosen.length; i += 15) {
      const items = chosen.slice(i, i + 15).map((r) => ({ igdbId: r.cands[r.pick].igdb_id, status: r.status ?? status, rating: r.rating, platform: r.platform ?? (platform || null), hours: r.hours }));
      const res = await fetch("/api/games/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) }).catch(() => null);
      const j = res?.ok ? await res.json().catch(() => null) : null;
      if (j) { total.added += j.added; total.updated += j.updated; total.failed += j.failed; } else total.failed += items.length;
      setProgress(Math.min(1, (i + 15) / chosen.length));
    }
    setResult(total); setPhase("done");
  }

  if (phase === "done" && result) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[30px] border border-ok/30 bg-ok/[.06] p-8 text-center">
        <p className="text-5xl" aria-hidden="true">🎮</p>
        <h2 className="mt-3 text-2xl font-bold">{result.added} jeu{result.added > 1 ? "x" : ""} ajouté{result.added > 1 ? "s" : ""}</h2>
        <p className="mt-1 text-mute">{[result.updated ? `${result.updated} déjà présent${result.updated > 1 ? "s" : ""}, complété${result.updated > 1 ? "s" : ""}` : "", result.failed ? `${result.failed} n'ont pas pu être ajoutés` : ""].filter(Boolean).join(" · ") || "Tout est passé."}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/u/${handle}`} className={btnPrimary}>Voir mon profil</Link>
          <button onClick={() => { setRows(null); setText(""); setPhase("edit"); setResult(null); }} className={btnGhost}>Importer autre chose</button>
        </div>
      </motion.div>
    );
  }

  if (rows && (phase === "review" || phase === "importing")) {
    const missing = rows.filter((r) => !r.cands.length).length;
    return (
      <div className="pb-28">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Vérifie avant d&apos;importer</h2>
            <p className="text-sm text-mute">{rows.length - missing} retrouvé{rows.length - missing > 1 ? "s" : ""}{missing ? ` · ${missing} pas trouvé${missing > 1 ? "s" : ""}` : ""}. Change le statut, la console ou la note de chaque jeu si besoin.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-mute">Tout mettre en
              <select value="" onChange={(e) => { const v = e.target.value as GameStatus; if (!v) return; setStatus(v); setRows((rs) => rs!.map((x) => ({ ...x, status: null }))); }} className={`${sel} min-h-9 text-sm text-ink`}>
                <option value="">choisir…</option>
                {STATUSES.map((x) => <option key={x.key} value={x.key}>{x.short}</option>)}
              </select>
            </label>
            <button onClick={() => { setRows(null); setPhase("edit"); }} className="text-sm font-semibold text-mute hover:text-ink">← Modifier la liste</button>
          </div>
        </div>
        <ul className="flex flex-col gap-2">
          {rows.map((r) => <GameRow key={r.id} r={r} status={r.status ?? status} platform={r.platform ?? platform}
            onChange={(p) => setRows((rs) => rs!.map((x) => (x.id === r.id ? { ...x, ...p } : x)))} onRetry={(t) => retry(r.id, t)} />)}
        </ul>
        <div className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-2xl items-center gap-3 rounded-[22px] border border-white/12 bg-night2/95 p-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,.85)] backdrop-blur-xl lg:bottom-6 lg:left-[calc(16rem+12px)]">
          {phase === "importing" ? (
            <div className="flex-1">
              <p className="mb-1.5 text-sm font-semibold">Ajout en cours… {Math.round(progress * 100)} %</p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-violet" animate={{ width: `${progress * 100}%` }} /></div>
            </div>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-sm"><b>{chosen.length}</b> <span className="text-mute">jeu{chosen.length > 1 ? "x" : ""} sélectionné{chosen.length > 1 ? "s" : ""}</span></p>
              <button onClick={doImport} disabled={!chosen.length} className={btnPrimary}>Importer</button>
            </>
          )}
        </div>
      </div>
    );
  }

  const busy = phase === "matching";
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[26px] border border-line bg-card/80 p-4 sm:p-5">
        <p className="mb-2 text-sm font-semibold text-ink2">Où j&apos;en suis <span className="font-normal text-mute">(si ce n&apos;est pas écrit sur la ligne)</span></p>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((x) => <button key={x.key} onClick={() => setStatus(x.key)} aria-pressed={status === x.key} className={chip(status === x.key)}>{x.short}</button>)}
        </div>
        <label className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink2">Console par défaut
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="min-h-10 rounded-full border border-white/15 bg-night2 px-3 text-sm text-ink focus:border-violet focus:outline-none">
            <option value="">— aucune —</option>
            {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </section>

      <section className="rounded-[26px] border border-line bg-card/80 p-4 sm:p-5">
        <LayoutGroup id="gbulk-src">
          <div className="mb-4 flex rounded-full border border-white/10 bg-night2 p-1" role="tablist" aria-label="Source">
            {([["text", "✍️ Texte"], ["screen", "📸 Image"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={source === k} onClick={() => setSource(k)} className="relative min-h-10 flex-1 whitespace-nowrap rounded-full px-2 text-sm font-semibold">
                {source === k && <motion.span layoutId="gsrc-pill" className="absolute inset-0 rounded-full bg-violet" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className={`relative ${source === k ? "text-white" : "text-mute"}`}>{l}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
        {source === "text" ? (
          <>
            <p className="mb-2 text-sm text-mute">Un jeu par ligne, écrit comme tu veux. Tout est facultatif sauf le titre : la <b className="text-ink2">console</b> (PS2, GameCube, GBA, N64…), le <b className="text-ink2">statut</b> (fini, platiné, abandonné, en cours), la <b className="text-ink2">note</b> (4,5 · 18/20 · ★★★★) et les <b className="text-ink2">heures</b> (60h).</p>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} spellCheck={false}
              className="min-h-64 w-full rounded-2xl border border-white/15 bg-night2 p-4 text-base leading-relaxed text-ink placeholder:text-faint focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/25" />
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-mute">Une capture de ta liste PlayStation, Xbox, Nintendo, d&apos;une note de téléphone… Le site lit le texte, tu vérifies. Jusqu&apos;à 10 images.</p>
            <button onClick={() => imgRef.current?.click()} disabled={ocr.busy} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 p-6 text-center transition hover:border-violet/60 hover:bg-violet/5 disabled:opacity-60"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); readScreens(e.dataTransfer.files); }}>
              {ocr.busy ? (
                <><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-white/15 border-t-violet-hi" aria-hidden="true" /><b>{ocr.msg}</b>
                  <span className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-violet transition-all" style={{ width: `${ocr.pct * 100}%` }} /></span></>
              ) : <><span className="text-3xl" aria-hidden="true">📸</span><b>Choisir des captures</b><span className="text-sm text-mute">ou glisse-les ici</span></>}
            </button>
            <input ref={imgRef} type="file" accept="image/*" multiple hidden onChange={(e) => readScreens(e.target.files)} />
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={match} disabled={!entries.length || busy || ocr.busy} className={btnPrimary}>
          {busy ? `Recherche… ${Math.round(progress * 100)} %` : `Retrouver ${entries.length || ""} jeu${entries.length > 1 ? "x" : ""}`}
        </button>
        {entries.length > 0 && !busy && <span className="text-sm text-mute">{entries.filter((e) => e.platform).length} avec la console · {entries.filter((e) => e.rating != null).length} notés · {entries.filter((e) => e.hours != null).length} avec les heures</span>}
      </div>
    </div>
  );
}

function GameRow({ r, status, platform, onChange, onRetry }: { r: Row; status: GameStatus; platform: string; onChange: (p: Partial<Row>) => void; onRetry: (t: string) => void }) {
  const c = r.cands[r.pick];
  const [fix, setFix] = useState(r.title);
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`flex items-start gap-3 rounded-2xl border p-2.5 transition sm:items-center ${!c ? "border-no/30 bg-no/[.05]" : r.on ? "border-line bg-card/80" : "border-line bg-card/30 opacity-55"}`}>
      {c && <input type="checkbox" checked={r.on} onChange={(e) => onChange({ on: e.target.checked })} aria-label={`Importer ${c.name}`} className="mt-5 h-5 w-5 shrink-0 accent-violet-500 sm:mt-0" />}
      <span className="block w-12 shrink-0"><Cover game={{ name: c?.name ?? r.title, cover_url: c?.cover_url ?? null }} className="rounded-lg [--cover-fs:7px]" /></span>
      <div className="min-w-0 flex-1">
        {c ? (
          <>
            <p className="truncate font-semibold">{c.name} <span className="font-normal text-mute">{c.release_year ?? ""}</span></p>
            <p className="truncate text-xs text-faint">écrit « {r.raw.trim().slice(0, 60)} »{r.hours != null ? ` · ${r.hours} h` : ""}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <select value={status} onChange={(e) => onChange({ status: e.target.value as GameStatus })} aria-label={`Statut de ${c.name}`}
                className={`${sel} ${status === "termine" || status === "platine" ? "border-ok/40 bg-ok/10 text-ok" : status === "abandonne" ? "border-no/40 bg-no/10 text-no" : ""}`}>
                {STATUSES.map((x) => <option key={x.key} value={x.key}>{x.short}</option>)}
              </select>
              <select value={platform} onChange={(e) => onChange({ platform: e.target.value || null })} aria-label={`Console de ${c.name}`} className={sel}>
                <option value="">Console ?</option>
                {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
              </select>
              {status !== "a_faire" && <StarInput value={r.rating} onChange={(v) => onChange({ rating: v })} size={17} label={`Note de ${c.name}`} compact />}
              {r.cands.length > 1 && (
                <select value={r.pick} onChange={(e) => onChange({ pick: Number(e.target.value), on: true })} aria-label="Autre choix" className={`${sel} max-w-[220px] font-normal`}>
                  {r.cands.map((x, i) => <option key={x.igdb_id} value={i}>{i === r.pick ? "Autre choix…" : `${x.name} (${x.release_year ?? "?"})${x.platforms.length ? ` · ${x.platforms.slice(0, 2).join(", ")}` : ""}`}</option>)}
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
