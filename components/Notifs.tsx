"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Ctx = { groups: Set<string> };
const NotifCtx = createContext<Ctx>({ groups: new Set() });
export const useNotifs = () => useContext(NotifCtx);

/**
 * Notifications du menu (point rouge).
 * - Groupes : un message d'un autre membre arrive → point rouge sur « Groupes » (en direct) ;
 *   ouvrir le groupe le marque comme lu.
 */
export default function Notifs({ meId, initialGroups, children }: { meId: string; initialGroups: string[]; children: React.ReactNode }) {
  const [groups, setGroups] = useState(() => new Set(initialGroups));
  const path = usePathname();
  const openGroup = path.match(/^\/groupes\/([0-9a-f-]{36})/i)?.[1] ?? null;
  const openRef = useRef(openGroup);
  openRef.current = openGroup;
  const supabase = useRef(createClient()).current;

  // Ouvrir un groupe = il est lu.
  useEffect(() => {
    if (!openGroup) return;
    setGroups((g) => { if (!g.has(openGroup)) return g; const n = new Set(g); n.delete(openGroup); return n; });
    supabase.rpc("mark_group_read", { gid: openGroup }).then(() => null, () => null);
  }, [openGroup, supabase]);

  // Nouveaux messages en direct.
  useEffect(() => {
    const ch = supabase.channel(`notifs-${meId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages" }, (p) => {
        const m = p.new as { group_id: string; user_id: string };
        if (m.user_id === meId) return;
        if (openRef.current === m.group_id) { supabase.rpc("mark_group_read", { gid: m.group_id }).then(() => null, () => null); return; }
        setGroups((g) => new Set(g).add(m.group_id));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [meId, supabase]);

  return <NotifCtx.Provider value={{ groups }}>{children}</NotifCtx.Provider>;
}

/** Petit point rouge. */
export function Dot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative flex h-2.5 w-2.5 ${className}`} aria-hidden="true">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-no opacity-60" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-no" />
    </span>
  );
}
