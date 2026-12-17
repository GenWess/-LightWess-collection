"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dot, useNotifs } from "./Notifs";

const s = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const ICONS = {
  screen: <svg {...s}><rect x="3" y="5" width="18" height="13" rx="2.5" /><path d="M8 21h8M10.5 9.5v5l4-2.5z" /></svg>,
  game: <svg {...s}><path d="M7.5 7h9a5 5 0 0 1 4.8 6.4l-1 3.4a2.4 2.4 0 0 1-4 1L14 15.5h-4l-2.3 2.3a2.4 2.4 0 0 1-4-1l-1-3.4A5 5 0 0 1 7.5 7z" /><path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 12.5h.01" /></svg>,
  film: <svg {...s}><rect x="3" y="9" width="18" height="11" rx="2" /><path d="M3 9l1.5-4.5 16 3L21 9M8.5 5.5L10 9M14 6.5L15.5 9" /></svg>,
  tv: <svg {...s}><rect x="3" y="7" width="18" height="12" rx="2.5" /><path d="M8 3l4 4 4-4" /></svg>,
  anime: <svg {...s}><path d="M12 3c1.2 2.6 2.4 3.8 5 5-2.6 1.2-3.8 2.4-5 5-1.2-2.6-2.4-3.8-5-5 2.6-1.2 3.8-2.4 5-5z" /><path d="M18 14c.6 1.3 1.2 1.9 2.5 2.5-1.3.6-1.9 1.2-2.5 2.5-.6-1.3-1.2-1.9-2.5-2.5 1.3-.6 1.9-1.2 2.5-2.5zM6 15c.5 1 .9 1.5 2 2-1.1.5-1.5 1-2 2-.5-1-.9-1.5-2-2 1.1-.5 1.5-1 2-2z" /></svg>,
  feed: <svg {...s}><path d="M4 6h16M4 12h16M4 18h10" /></svg>,
  lib: <svg {...s}><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="9" rx="2" /><rect x="3" y="15" width="7" height="6" rx="2" /><rect x="14" y="15" width="7" height="6" rx="2" /></svg>,
  friends: <svg {...s}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.5 0 4 1.5 4.6 4" /></svg>,
  user: <svg {...s}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
  gear: <svg {...s}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>,
  groups: <svg {...s}><circle cx="12" cy="7.5" r="3" /><circle cx="5" cy="10" r="2.2" /><circle cx="19" cy="10" r="2.2" /><path d="M7 20c.6-3.4 2.6-5.5 5-5.5s4.4 2.1 5 5.5M1.5 18c.4-2.2 1.6-3.6 3.4-3.8M22.5 18c-.4-2.2-1.6-3.6-3.4-3.8" /></svg>,
  home: <svg {...s}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h5v-6h4v6h5V10" /></svg>,
  search: <svg {...s}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>,
  list: <svg {...s}><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth={3} /></svg>,
  trophy: <svg {...s}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5" /></svg>,
  podium: <svg {...s}><path d="M9 21V9h6v12M3 21v-7h6M15 21v-5h6v5M2 21h20" /><path d="M12 3.5l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 5.6l2-.3z" /></svg>,
  shield: <svg {...s}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>,
};

export type NavLink = {
  href: string; label: string; short?: string; icon: keyof typeof ICONS; badge?: number; tab?: boolean;
  /** Autres pages qui allument ce lien (ex. /tops pour « Listes & Top 10 »). */
  match?: string[];
  /** Titre de rubrique affiché au-dessus de ce lien dans le menu. */
  section?: string;
  /** Point rouge de notification. */
  dot?: "groups";
};

/** Pages principales préchargées en entier : y aller est instantané. */
const WARM = ["/accueil", "/jeux", "/films", "/series", "/animes", "/collection", "/u/"];

export default function NavLinks({ links, variant }: { links: NavLink[]; variant: "side" | "tab" }) {
  const path = usePathname();
  const { groups } = useNotifs();
  const shown = variant === "tab" ? links.filter((l) => l.tab) : links;
  const at = (h: string) => path === h || path.startsWith(h + "/");
  // Un seul lien allumé : celui qui correspond le mieux (« Mes films » plutôt que « Mon profil » sur /u/moi/ecrans).
  const score = (l: NavLink) => Math.max(-1, ...[l.href, ...(l.match ?? [])].filter(at).map((h) => h.length));
  const best = Math.max(-1, ...links.map(score));
  return (
    <>
      {shown.map((l) => {
        const on = best >= 0 && score(l) === best;
        const dot = l.dot === "groups" && groups.size > 0;
        const badge = l.badge ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-no px-1.5 text-[11px] font-bold text-white">{l.badge}</span> : dot ? <Dot className="mr-1" /> : null;
        return variant === "side" ? (
          <div key={l.href} className="contents">
          {l.section && <p className="mb-1 mt-4 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-faint first:mt-0">{l.section}</p>}
          <Link href={l.href} prefetch={WARM.some((w) => l.href.startsWith(w)) ? true : undefined} aria-current={on ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 font-semibold transition ${on ? "bg-card2 text-ink [&_svg]:text-violet-hi" : "text-mute hover:bg-card hover:text-ink"}`}>
            {ICONS[l.icon]}<span className="flex-1">{l.label}</span>{badge}
          </Link>
          </div>
        ) : (
          <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
            className={`relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${on ? "text-ink [&_svg]:text-violet-hi" : "text-faint"}`}>
            {ICONS[l.icon]}{l.short || l.label}
            {l.badge || dot ? <span className="absolute right-2 top-0.5 h-2.5 w-2.5 rounded-full bg-no" /> : null}
          </Link>
        );
      })}
    </>
  );
}
