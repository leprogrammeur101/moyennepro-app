import { usePeriode } from "../lib/periode";

/**
 * Sélecteur de trimestre global (barre de navigation). Le choix s'applique à
 * toutes les pages : tableau de bord, devoirs, moyennes et rangs, fiches élèves.
 */
export default function SelecteurPeriode() {
  const { periodes, periodeId, periode, choisirPeriode } = usePeriode();

  if (periodes.length === 0) return null;

  return (
    <label
      className="relative flex items-center gap-2 rounded-lg border border-champagne/50 bg-champagne/10 pl-2.5 pr-7 py-1.5 hover:bg-champagne/15 focus-within:border-champagne transition-colors cursor-pointer"
      title={
        periode
          ? `${periode.nom} · ${periode.annee_scolaire} (${periode.date_debut} → ${periode.date_fin})`
          : "Période"
      }
    >
      <span className="hidden md:inline text-[11px] uppercase tracking-wider text-champagne">
        Période
      </span>
      <select
        aria-label="Période (trimestre)"
        value={periodeId}
        onChange={(e) => choisirPeriode(e.target.value)}
        className="appearance-none bg-transparent text-sm font-semibold text-ivoire focus:outline-none cursor-pointer"
      >
        {periodes.map((p) => (
          <option key={p.id} value={p.id} className="bg-obsidienne text-ivoire">
            {p.nom}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-2 text-champagne"
        width="10"
        height="6"
        viewBox="0 0 10 6"
        fill="none"
        aria-hidden="true"
      >
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
