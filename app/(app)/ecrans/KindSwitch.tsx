"use client";

import Link from "next/link";
import { LayoutGroup, motion } from "motion/react";
import { KINDS, KIND_PATH, type Kind } from "@/lib/media";

/** Films · Séries · Animés : un seul interrupteur, la pastille glisse d'un onglet à l'autre. */
export default function KindSwitch({ kind, base }: { kind: Kind; base?: string }) {
  const href = (k: Kind) => (base ? `${base}?kind=${k}` : KIND_PATH[k]);
  return (
    <LayoutGroup id={`kinds-${base ?? "nav"}`}>
      <nav className="flex w-full rounded-full border border-white/10 bg-card p-1 sm:w-auto" aria-label="Films, séries ou animés">
        {KINDS.map((k) => {
          const on = k.key === kind;
          return (
            <Link key={k.key} href={href(k.key)} scroll={false} aria-current={on ? "page" : undefined}
              className="relative flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-semibold sm:flex-none sm:px-6">
              {on && <motion.span layoutId="kind-pill" className="absolute inset-0 rounded-full bg-violet shadow-[0_8px_24px_-10px_#8b5cf6]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative" aria-hidden="true">{k.emoji}</span>
              <span className={`relative ${on ? "text-white" : "text-mute"}`}>{k.label}</span>
            </Link>
          );
        })}
      </nav>
    </LayoutGroup>
  );
}
