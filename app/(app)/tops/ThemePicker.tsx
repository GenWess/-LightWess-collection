"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Sheet from "@/components/Sheet";
import { btnGhost, btnPrimary, input, label } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { FREE_THEME, THEMES, type Theme } from "@/lib/tops";
import { toast } from "@/lib/toast";

const GROUPS = [...new Set(THEMES.map((t) => t.group))];

/** Catalogue des thèmes : un clic crée le top et ouvre l'éditeur. */
export default function ThemePicker({ mineByTheme }: { mineByTheme: Record<string, string> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [free, setFree] = useState(false);
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("✨");

  async function create(theme: Theme, customTitle?: string, customEmoji?: string) {
    // Déjà un top sur ce thème ? On l'ouvre plutôt que d'en refaire un.
    if (theme.key !== "libre" && mineByTheme[theme.key]) return router.push(`/tops/${mineByTheme[theme.key]}`);
    setBusy(theme.key);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("tops")
      .insert({ user_id: user!.id, theme: theme.key, title: (customTitle || theme.title).slice(0, 80), emoji: customEmoji || theme.emoji, is_public: true })
      .select("id").single();
    setBusy(null);
    if (error) return toast(/relation|tops/.test(error.message) ? "Colle d'abord 005_top10.sql dans Supabase" : "Impossible de créer le top", "error");
    router.push(`/tops/${data.id}?nouveau=1`);
  }

  return (
    <div className="flex flex-col gap-6">
      {GROUPS.map((g) => (
        <div key={g}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{g}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {THEMES.filter((t) => t.group === g).map((t) => (
              <button key={t.key} onClick={() => create(t)} disabled={!!busy}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-card/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-card disabled:opacity-60">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/[.06] text-2xl transition group-hover:scale-110">{t.emoji}</span>
                <span className="min-w-0">
                  <b className="block truncate text-[15px]">{((s) => s.charAt(0).toUpperCase() + s.slice(1))(t.title.replace("Top 10 ", ""))}</b>
                  <span className="block truncate text-xs text-mute">{busy === t.key ? "Création…" : mineByTheme[t.key] ? "✓ Déjà fait · ouvrir" : t.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <button onClick={() => setFree(true)} className="flex items-center gap-3 rounded-2xl border border-dashed border-violet/50 bg-violet/10 p-4 text-left transition hover:bg-violet/15">
        <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-violet/25 text-2xl">✨</span>
        <span><b className="block">Thème libre</b><span className="text-sm text-mute">Invente ton propre top 10 : n'importe quel sujet.</span></span>
      </button>

      <Sheet open={free} onClose={() => setFree(false)} label="Thème libre" className="max-w-lg">
        <form className="flex flex-col gap-4 p-5 pt-2 sm:p-6" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void create(FREE_THEME, title.trim(), emoji.trim() || "✨"); }}>
          <h2 className="text-2xl font-bold">Ton propre top 10</h2>
          <div className="flex gap-2">
            <div className="flex w-20 flex-col gap-1.5">
              <label htmlFor="te" className={label}>Emoji</label>
              <input id="te" className={`${input} text-center text-2xl`} maxLength={4} value={emoji} onChange={(e) => setEmoji(e.target.value)} />
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="tt" className={label}>Titre</label>
              <input id="tt" className={input} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Top 10 des meilleurs goûts de glace" autoFocus />
            </div>
          </div>
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={!title.trim() || !!busy}>{busy ? "Création…" : "Créer"}</button>
            <button type="button" className={btnGhost} onClick={() => setFree(false)}>Annuler</button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
