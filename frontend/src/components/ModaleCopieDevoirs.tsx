import { useEffect, useState } from "react";
import {
  copierDevoirs,
  listerDevoirs,
  Devoir,
  Periode,
  ResultatCopieDevoirs,
} from "../lib/api";

interface Props {
  classeId: string;
  periodes: Periode[];
  periodeCible: Periode;
  onFermer: () => void;
  onTermine: (resultat: ResultatCopieDevoirs) => void;
}

/** Copie la structure des devoirs d'un autre trimestre vers le trimestre actif. */
export default function ModaleCopieDevoirs({
  classeId,
  periodes,
  periodeCible,
  onFermer,
  onTermine,
}: Props) {
  const sources = periodes.filter((p) => p.id !== periodeCible.id);
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "");
  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [choix, setChoix] = useState<string[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [chargement, setChargement] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceId) return;
    let annule = false;
    setChargement(true);
    setErreur(null);
    listerDevoirs(classeId, sourceId)
      .then((liste) => {
        if (annule) return;
        setDevoirs(liste);
        setChoix(liste.map((d) => d.id));
      })
      .catch(() => {
        if (!annule) setErreur("Impossible de charger les devoirs de ce trimestre.");
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [classeId, sourceId]);

  function basculer(id: string) {
    setChoix((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function copier() {
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await copierDevoirs(classeId, {
        periodeSourceId: sourceId,
        periodeCibleId: periodeCible.id,
        devoirIds: choix,
        date,
      });
      onTermine(resultat);
    } catch (err: any) {
      setErreur(err?.response?.data?.message || "Impossible de copier les devoirs.");
    } finally {
      setEnCours(false);
    }
  }

  const champ =
    "w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/50";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4"
      onClick={onFermer}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm max-h-[88vh] overflow-y-auto rounded-2xl border border-champagne/20 bg-obsidienne-light p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-landing italic text-lg mb-1">Copier des devoirs</h2>
        <p className="text-sm text-ivoire/60 mb-4 leading-relaxed">
          Reprend les noms et types d&apos;un autre trimestre dans{" "}
          <strong>{periodeCible.nom}</strong>. Les notes ne sont pas copiées.
        </p>

        {sources.length === 0 ? (
          <p className="text-sm text-ivoire/50 mb-4">Aucun autre trimestre disponible.</p>
        ) : (
          <>
            <label className="block text-xs text-ivoire/50 mb-1">Copier depuis</label>
            <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className={`${champ} mb-4`}>
              {sources.map((p) => (
                <option key={p.id} value={p.id} className="bg-obsidienne">
                  {p.nom} · {p.annee_scolaire}
                </option>
              ))}
            </select>

            {chargement ? (
              <p className="text-sm text-ivoire/50 mb-4">Chargement…</p>
            ) : devoirs.length === 0 ? (
              <p className="text-sm text-ivoire/50 mb-4">Aucun devoir dans ce trimestre.</p>
            ) : (
              <>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs text-ivoire/50">
                    {choix.length} / {devoirs.length} sélectionné{choix.length > 1 ? "s" : ""}
                  </span>
                  <button
                    type="button"
                    className="text-xs text-champagne"
                    onClick={() => setChoix(choix.length === devoirs.length ? [] : devoirs.map((d) => d.id))}
                  >
                    {choix.length === devoirs.length ? "Tout décocher" : "Tout cocher"}
                  </button>
                </div>
                <ul className="space-y-1.5 mb-4">
                  {devoirs.map((d) => (
                    <li key={d.id}>
                      <label className="flex items-center gap-2 rounded-xl border border-champagne/15 px-3 py-2 text-sm cursor-pointer hover:border-champagne/40">
                        <input
                          type="checkbox"
                          checked={choix.includes(d.id)}
                          onChange={() => basculer(d.id)}
                          className="accent-[#d4af37]"
                        />
                        <span className="min-w-0 flex-1 truncate">{d.nom}</span>
                        <span className="text-xs text-ivoire/40 shrink-0">
                          {d.type === "INTERROGATION" ? "/10" : "/20"}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>

                <label className="block text-xs text-ivoire/50 mb-1">
                  Date des nouveaux devoirs (modifiable ensuite)
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${champ} mb-4`}
                />
              </>
            )}
          </>
        )}

        {erreur && <p className="text-sm text-red-400 mb-3">{erreur}</p>}

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onFermer}
            className="rounded-xl border border-champagne/20 px-4 py-2 text-sm hover:border-champagne/40"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={choix.length === 0 || !date || enCours || chargement}
            onClick={copier}
            className="rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2 text-sm disabled:opacity-50"
          >
            {enCours ? "Copie…" : "Copier"}
          </button>
        </div>
      </div>
    </div>
  );
}
