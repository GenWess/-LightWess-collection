"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { KIND, type Kind, type TmdbType } from "@/lib/media";

/**
 * « Rangé dans : Films ▾ » — si un titre est mal classé (un film d'animation japonais rangé en Films…),
 * n'importe quel membre peut le déplacer. Tout le site suit.
 */
export default function KindChanger({ mediaId, kind, type }: { mediaId: string; kind: Kind; type: TmdbType }) {
  const router = useRouter();
  const [value, setValue] = useState<Kind>(kind);
  const [busy, setBusy] = useState(false);
  const options: Kind[] = type === "movie" ? ["film", "anime"] : ["serie", "anime"];

  async function change(next: Kind) {
    if (next === value) return;
    const before = value;
    setValue(next); setBusy(true);
    const { error } = await createClient().from("media").update({ kind: next }).eq("id", mediaId);
    setBusy(false);
    if (error) { setValue(before); return toast("Impossible de changer la catégorie", "error"); }
    toast(`Rangé dans ${KIND[next].label}`, "success");
    router.refresh();
  }

  return (
    <label className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/35 py-1 pl-3 pr-1 text-sm backdrop-blur">
      <span className="text-mute">Rangé dans</span>
      <select value={value} disabled={busy} onChange={(e) => change(e.target.value as Kind)} aria-label="Changer la catégorie de ce titre"
        className="min-h-8 cursor-pointer rounded-full border-0 bg-white/10 px-3 font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-violet">
        {options.map((k) => <option key={k} value={k}>{KIND[k].emoji} {KIND[k].label}</option>)}
      </select>
    </label>
  );
}
