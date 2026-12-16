import { useState } from "react";
import { modifierDevoir, Devoir } from "../lib/api";

interface Props {
  classeId: string;
  devoir: Devoir;
  onFermer: () => void;
  onModifie: () => void;
}

/** Modification du nom et de la date d'un devoir (le type reste figé : il fixe barème et coefficient). */
export default function ModaleModifierDevoir({ classeId, devoir, onFermer, onModifie }: Props) {
  const [nom, setNom] = useState(devoir.nom);
  const [date, setDate] = useState(devoir.date.slice(0, 10));
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    try {
      await modifierDevoir(classeId, devoir.id, { nom: nom.trim(), date });
      onModifie();
    } catch (err: any) {
      setErreur(err?.response?.data?.message || "Impossible de modifier le devoir.");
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
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={enregistrer}
        className="w-full max-w-sm rounded-2xl border border-champagne/20 bg-obsidienne-light p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-landing italic text-lg mb-1">Modifier le devoir</h2>
        <p className="text-xs text-ivoire/50 mb-4">
          {devoir.type === "INTERROGATION" ? "Interrogation /10" : "Devoir /20"} — le type ne se
          modifie pas.
        </p>

        <label className="block text-xs text-ivoire/50 mb-1">Nom</label>
        <input value={nom} onChange={(e) => setNom(e.target.value)} required maxLength={150} className={`${champ} mb-3`} />

        <label className="block text-xs text-ivoire/50 mb-1">Date</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={`${champ} mb-4`} />

        {erreur && <p className="text-sm text-red-400 mb-3">{erreur}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onFermer} className="rounded-xl border border-champagne/20 px-4 py-2 text-sm hover:border-champagne/40">
            Annuler
          </button>
          <button
            type="submit"
            disabled={enCours || !nom.trim() || !date}
            className="rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2 text-sm disabled:opacity-50"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
