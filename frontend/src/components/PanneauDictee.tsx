import { useRef, useState } from "react";
import { LigneSaisie } from "../lib/api";
import { interpreterDictee, CommandeDictee } from "../lib/dictee";
import { useDictee } from "../lib/useDictee";

interface Props {
  lignes: LigneSaisie[];
  baremeMax: number;
  nomDevoir: string;
  /** Enregistre la note d'un élève (valeur null + absent=false = effacer la note). */
  onNote: (eleveId: string, valeur: number | null, absent: boolean) => void;
  onFermer: () => void;
}

interface Retour {
  genre: "ok" | "erreur" | "info";
  texte: string;
}

const fmt = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/**
 * Dictée guidée : l'application affiche l'élève à noter, l'enseignant dit sa
 * note à voix haute, la note est enregistrée et on passe à l'élève suivant.
 */
export default function PanneauDictee({ lignes, baremeMax, nomDevoir, onNote, onFermer }: Props) {
  const premierSansNote = lignes.findIndex((l) => l.valeur === null && !l.absent);
  const [index, setIndexEtat] = useState(premierSansNote >= 0 ? premierSansNote : 0);
  const indexRef = useRef(index);
  const [retour, setRetour] = useState<Retour | null>(null);
  const historique = useRef<
    { index: number; eleveId: string; valeur: number | null; absent: boolean }[]
  >([]);

  const aller = (i: number) => {
    const borne = Math.max(0, Math.min(i, lignes.length));
    indexRef.current = borne;
    setIndexEtat(borne);
  };

  function traiter(alternatives: string[]) {
    const lectures = alternatives.map((a) => interpreterDictee(a, baremeMax));
    const choisie: CommandeDictee =
      lectures.find((c) => !["inconnu", "hors_bareme", "plusieurs"].includes(c.type)) ??
      lectures.find((c) => c.type === "plusieurs") ??
      lectures.find((c) => c.type === "hors_bareme") ??
      lectures[0];
    const i = indexRef.current;
    const ligne = lignes[i];
    const nom = ligne ? `${ligne.nom} ${ligne.prenom}` : "";

    switch (choisie.type) {
      case "note":
      case "absent": {
        if (!ligne) return;
        historique.current.push({ index: i, eleveId: ligne.eleveId, valeur: ligne.valeur, absent: ligne.absent });
        if (choisie.type === "note") {
          onNote(ligne.eleveId, choisie.valeur, false);
          setRetour({ genre: "ok", texte: `${nom} : ${fmt(choisie.valeur)}/${baremeMax} ✓` });
        } else {
          onNote(ligne.eleveId, null, true);
          setRetour({ genre: "ok", texte: `${nom} : absent ✓` });
        }
        aller(i + 1);
        return;
      }
      case "hors_bareme":
        setRetour({
          genre: "erreur",
          texte: `${fmt(choisie.valeur)} dépasse ${baremeMax}. Redis la note de ${nom}.`,
        });
        return;
      case "plusieurs":
        setRetour({
          genre: "erreur",
          texte: `J'ai entendu plusieurs nombres (« ${alternatives[0]} »). Dis une seule note à la fois.`,
        });
        return;
      case "suivant":
        setRetour({ genre: "info", texte: `${nom} passé, sans note.` });
        aller(i + 1);
        return;
      case "retour":
        aller(i - 1);
        setRetour({ genre: "info", texte: "Retour à l'élève précédent." });
        return;
      case "annuler": {
        const derniere = historique.current.pop();
        if (!derniere) {
          setRetour({ genre: "info", texte: "Rien à annuler." });
          return;
        }
        onNote(derniere.eleveId, derniere.valeur, derniere.absent);
        aller(derniere.index);
        setRetour({ genre: "info", texte: "Dernière note annulée. Redis-la." });
        return;
      }
      case "effacer":
        if (ligne) {
          onNote(ligne.eleveId, null, false);
          setRetour({ genre: "info", texte: `Note de ${nom} effacée.` });
        }
        return;
      case "stop":
        onFermer();
        return;
      default:
        setRetour({
          genre: "erreur",
          texte: `Je n'ai pas compris « ${alternatives[0]} ». Redis la note.`,
        });
    }
  }

  const { ecoute, erreur } = useDictee(true, traiter);

  const termine = index >= lignes.length;
  const courant = lignes[index];
  const progression = lignes.length > 0 ? Math.round((Math.min(index, lignes.length) / lignes.length) * 100) : 0;
  const couleurRetour =
    retour?.genre === "ok" ? "text-emeraude" : retour?.genre === "erreur" ? "text-red-600" : "text-encre/82";

  return (
    <div
      role="dialog"
      aria-label="Dictée des notes"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-emeraude bg-carte p-5 shadow-2xl">
        <div className="flex items-center gap-3 mb-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 items-center justify-center rounded-full text-xl ${
              ecoute ? "bg-emeraude text-craie animate-pulse" : "bg-encre/10"
            }`}
          >
            🎤
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-extrabold leading-tight">Dictée des notes</p>
            <p className="text-xs text-encre/74">
              {erreur ? "Micro indisponible" : ecoute ? "Je t'écoute…" : "Démarrage du micro…"}
            </p>
          </div>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Arrêter la dictée"
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-encre/20 text-lg"
          >
            ✕
          </button>
        </div>

        {erreur && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{erreur}</p>}

        <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-craie">
          <div className="h-full rounded-full bg-emeraude transition-all" style={{ width: `${progression}%` }} />
        </div>

        {termine ? (
          <div className="py-3 text-center">
            <p className="text-xl font-extrabold text-emeraude">Terminé ✓</p>
            <p className="text-sm text-encre/74">Tous les élèves de la liste sont passés.</p>
          </div>
        ) : (
          <div className="mb-2">
            <p className="text-xs font-bold uppercase tracking-wide text-encre/74">
              Élève {index + 1} sur {lignes.length} · {nomDevoir} (sur {baremeMax})
            </p>
            <p className="mt-1 text-2xl font-extrabold leading-tight break-words">
              {courant.nom} {courant.prenom}
            </p>
          </div>
        )}

        <p className={`min-h-[2.5rem] text-sm font-bold ${couleurRetour}`}>
          {retour?.texte ?? "Dis la note : « quatorze », « douze virgule cinq » ou « absent »."}
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => aller(index - 1)}
            disabled={index === 0}
            className="rounded-xl border-2 border-emeraude/40 py-3 text-sm font-bold text-emeraude disabled:opacity-40"
          >
            ‹ Retour
          </button>
          <button
            type="button"
            onClick={() => traiter(["suivant"])}
            disabled={termine}
            className="rounded-xl border-2 border-emeraude/40 py-3 text-sm font-bold text-emeraude disabled:opacity-40"
          >
            Suivant ›
          </button>
          <button
            type="button"
            onClick={() => traiter(["annule"])}
            className="rounded-xl border-2 border-orange/60 py-3 text-sm font-bold"
          >
            Annuler
          </button>
        </div>
        <button
          type="button"
          onClick={onFermer}
          className="mt-3 w-full rounded-xl bg-emeraude py-3.5 text-base font-extrabold text-craie"
        >
          Terminer la dictée
        </button>
        <p className="mt-2 text-center text-xs text-encre/74">
          Commandes vocales : « suivant », « retour », « annule », « efface », « stop ».
        </p>
      </div>
    </div>
  );
}
