"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ImportCenter from "@/components/ImportCenter";
import { syncMessage } from "@/components/SteamAutoSync";
import { btnGhost, btnPrimary, panel } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";

const NOTICE: Record<string, { text: string; ok: boolean }> = {
  ok: { text: "Compte Steam relié ✓ Tu peux maintenant choisir les jeux à importer.", ok: true },
  erreur: { text: "La connexion Steam n'a pas abouti. Réessaie, ou colle le lien de ton profil Steam dans la fenêtre d'import.", ok: false },
  "deja-lie": { text: "Ce compte Steam est déjà relié à un autre joueur.", ok: false },
};

const ago = (d: string) => {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `le ${new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
};

export default function SteamImport({ steamId, notice, autoSync, syncedAt }: { steamId: string | null; notice?: string; autoSync: boolean; syncedAt: string | null }) {
  const n = notice ? NOTICE[notice] : undefined;
  const router = useRouter();
  const [auto, setAuto] = useState(autoSync);
  const [busy, setBusy] = useState(false);

  async function toggle(v: boolean) {
    setAuto(v);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = user ? await supabase.from("profiles").update({ steam_auto_sync: v }).eq("id", user.id) : { error: true };
    if (error) { setAuto(!v); toast("Impossible d'enregistrer (as-tu lancé la mise à jour 009 dans Supabase ?)", "error"); }
  }
  async function syncNow() {
    setBusy(true);
    const r = await fetch("/api/steam/sync?force=1", { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Pas de connexion internet ?" };
    setBusy(false);
    if (!r?.ok) return toast(j.error || "Steam ne répond pas", "error");
    if (j.skipped === "migration") return toast("Lance d'abord la mise à jour 009 dans Supabase", "error");
    toast(syncMessage(j) ?? (j.baseline ? "Bibliothèque Steam mémorisée : les prochains achats seront ajoutés tout seuls" : "Tout est déjà à jour"), "success");
    router.refresh();
  }
  return (
    <section id="steam" className={`${panel} flex flex-col gap-3`}>
      <h2 className="text-xl font-bold">Importer mes jeux</h2>
      <p className="text-sm text-mute">Steam : connexion automatique, puis tu coches les jeux à garder. PlayStation, Xbox, Epic, Nintendo : colle ta liste, on retrouve les jaquettes, tu choisis.</p>
      {n && <p className={`rounded-2xl px-3 py-2 text-sm ${n.ok ? "bg-ok/10 text-ok" : "bg-no/10 text-no"}`}>{n.text}</p>}
      {steamId ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="rounded-2xl bg-ok/10 px-3 py-2 text-sm text-ok">Compte Steam relié ({steamId})</p>
          <a href="/api/steam/login" className="text-sm text-mute underline-offset-2 hover:underline">Changer de compte</a>
        </div>
      ) : null}
      {steamId ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white/[.03] p-3">
          <label className="flex items-center justify-between gap-3">
            <span>
              <b>Synchro automatique</b>
              <span className="block text-sm text-mute">À chaque visite : les jeux achetés sont ajoutés en « À faire », les jeux lancés passent « En cours », les heures se mettent à jour. Tes notes et avis ne sont jamais touchés.</span>
            </span>
            <input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} className="h-6 w-6 shrink-0 accent-violet-500" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={syncNow} disabled={busy} className={btnGhost}>{busy ? "Synchronisation…" : "Synchroniser maintenant"}</button>
            <span className="text-xs text-mute">{syncedAt ? `Dernière synchro ${ago(syncedAt)}` : "Pas encore synchronisé"}</span>
          </div>
        </div>
      ) : (
        <a href="/api/steam/login" className={`${btnGhost} self-start`}>Se connecter avec Steam</a>
      )}
      <ImportCenter steamId={steamId} className={`${btnPrimary} self-start`} label="Choisir les jeux à importer" />
    </section>
  );
}
