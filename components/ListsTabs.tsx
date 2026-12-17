"use client";

import Link from "next/link";
import { LayoutGroup, motion } from "motion/react";
import { usePathname } from "next/navigation";

/** Listes de jeux et Top 10 de tout : une seule rubrique, deux onglets. */
export default function ListsTabs() {
  const path = usePathname();
  const tabs = [
    { href: "/listes", label: "🎮 Listes de jeux", hint: "Top 10, jeux solo, pépites indé…" },
    { href: "/tops", label: "🏆 Top 10 de tout", hint: "Animaux, plats, voitures, célébrités…" },
  ];
  return (
    <div className="mb-6">
      <p className="text-sm font-semibold text-mute">Tes classements, ceux de tes amis</p>
      <h1 className="mb-4 text-[clamp(28px,4vw,40px)] font-bold">Listes &amp; Top 10</h1>
      <LayoutGroup id="lists-tabs">
        <nav className="flex w-full rounded-full border border-white/10 bg-card p-1 sm:w-auto sm:max-w-lg" aria-label="Listes ou Top 10">
          {tabs.map((t) => {
            const on = path === t.href || path.startsWith(t.href + "/");
            return (
              <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} title={t.hint}
                className="relative flex min-h-11 flex-1 items-center justify-center rounded-full px-4 text-[15px] font-semibold">
                {on && <motion.span layoutId="lists-pill" className="absolute inset-0 rounded-full bg-violet shadow-[0_8px_24px_-10px_#8b5cf6]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className={`relative ${on ? "text-white" : "text-mute"}`}>{t.label}</span>
              </Link>
            );
          })}
        </nav>
      </LayoutGroup>
    </div>
  );
}
