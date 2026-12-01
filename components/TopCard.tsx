import Link from "next/link";
import Avatar from "./Avatar";
import { themeOf, type TopSummary } from "@/lib/tops";

/** Carte d'un top 10 : le podium (1, 2, 3) en images, le titre et l'auteur. */
export default function TopCard({ t, showAuthor = true }: { t: TopSummary; showAuthor?: boolean }) {
  const emoji = t.emoji || themeOf(t.theme).emoji;
  // Ordre podium : 2 · 1 · 3
  const byPos = Object.fromEntries(t.preview.map((i) => [i.position, i]));
  const podium = [byPos[2], byPos[1], byPos[3]];
  return (
    <Link href={`/tops/${t.id}`} className="group block rounded-3xl border border-line bg-card/80 p-4 transition hover:-translate-y-1 hover:border-white/20 hover:bg-card">
      <div className="relative h-36 overflow-hidden rounded-2xl bg-gradient-to-br from-[#f5b400]/20 via-violet/15 to-transparent sm:h-40">
        <span aria-hidden="true" className="absolute left-3 top-2 text-3xl drop-shadow">{emoji}</span>
        {t.count ? (
          <div className="absolute inset-x-0 bottom-3 flex items-end justify-center gap-2">
            {podium.map((it, i) => {
              const rank = [2, 1, 3][i];
              const size = rank === 1 ? "h-[88px] w-[88px]" : "h-16 w-16";
              return (
                <div key={rank} className="flex flex-col items-center gap-1 transition-transform duration-300 group-hover:-translate-y-1">
                  <div className={`${size} overflow-hidden rounded-2xl border-2 bg-night2 shadow-[0_12px_24px_-10px_rgba(0,0,0,.9)] ${rank === 1 ? "border-[#f5b400]" : "border-white/15"}`}>
                    {it?.image_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={it.image_url} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
                      : <span className="grid h-full w-full place-items-center px-1 text-center text-[11px] font-semibold leading-tight text-ink2">{it?.name ?? "—"}</span>}
                  </div>
                  <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${rank === 1 ? "bg-[#f5b400] text-night" : "bg-white/15 text-ink"}`}>{rank}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid h-full place-items-center text-sm text-mute">Top vide</div>
        )}
        {!t.is_public && <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-ink2 backdrop-blur">🔒 Privé</span>}
      </div>
      <h3 className="mt-3 truncate text-lg font-bold">{t.title}</h3>
      <p className="flex items-center gap-2 text-sm text-mute">
        {showAuthor && <><Avatar profile={t.profile} size={18} /><span className="truncate">{t.profile.display_name || `@${t.profile.handle}`}</span><span aria-hidden="true">·</span></>}
        <span className="shrink-0">{t.count}/10</span>
      </p>
    </Link>
  );
}
