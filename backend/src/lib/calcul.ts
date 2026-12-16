import { TypeDevoir, BAREME_MAX, COEFFICIENT_PAR_TYPE } from "./devoir.constantes";

/** Note réduite à ce qui sert au calcul de la moyenne. */
export interface NoteCalcul {
  devoirId: string;
  type: TypeDevoir;
  valeur: number;
  absent: boolean;
  /** Bonus (+) ou malus (−) en points ; 0 par défaut. */
  ajustement?: number;
  /** Groupe « garder la meilleure note » du devoir (null = aucun). */
  groupe?: string | null;
  /** Note écartée du calcul pour cet élève. */
  ecartee?: boolean;
}

/**
 * - normale      : compte normalement
 * - retenue      : meilleure note de son groupe (compte)
 * - non_retenue  : battue par une autre note de son groupe (ne compte pas)
 * - ecartee      : écartée par l'enseignant (ne compte pas)
 */
export type EtatNote = "normale" | "retenue" | "non_retenue" | "ecartee";

/**
 * Note retenue pour la moyenne : valeur + bonus/malus, bornée entre 0 et le
 * barème du devoir. Un absent vaut 0 (le bonus/malus est ignoré).
 */
export function valeurRetenue(note: NoteCalcul): number {
  if (note.absent) return 0;
  const brute = Number(note.valeur) + Number(note.ajustement ?? 0);
  const bornee = Math.min(Math.max(brute, 0), BAREME_MAX[note.type]);
  return Math.round(bornee * 100) / 100;
}

export interface EvaluationNotes {
  moyenne: number | null;
  /** État de chaque note, par devoirId. */
  etats: Map<string, EtatNote>;
}

/**
 * Moyenne = somme des notes retenues ÷ somme des coefficients (interro /10
 * coeff 0,5, devoir /20 coeff 1). Règles :
 * - une note « absent » vaut 0 mais son coefficient compte ;
 * - une note écartée ne compte pas du tout ;
 * - dans un groupe « meilleure note », seule la meilleure note de l'élève
 *   compte (une seule fois, avec le coefficient du type) ; à égalité, on
 *   préfère la note réellement obtenue à une absence.
 * Retourne moyenne = null s'il ne reste aucune note à compter.
 */
export function evaluerNotes(notes: NoteCalcul[]): EvaluationNotes {
  const etats = new Map<string, EtatNote>();
  const comptees: NoteCalcul[] = [];
  const groupes = new Map<string, NoteCalcul[]>();

  for (const note of notes) {
    if (note.ecartee) {
      etats.set(note.devoirId, "ecartee");
    } else if (note.groupe) {
      const liste = groupes.get(note.groupe) ?? [];
      liste.push(note);
      groupes.set(note.groupe, liste);
    } else {
      etats.set(note.devoirId, "normale");
      comptees.push(note);
    }
  }

  for (const liste of groupes.values()) {
    const [meilleure, ...autres] = [...liste].sort((a, b) => {
      const ecart = valeurRetenue(b) - valeurRetenue(a);
      if (ecart !== 0) return ecart;
      return Number(a.absent) - Number(b.absent); // la vraie note avant l'absence
    });
    etats.set(meilleure.devoirId, liste.length > 1 ? "retenue" : "normale");
    comptees.push(meilleure);
    for (const autre of autres) etats.set(autre.devoirId, "non_retenue");
  }

  if (comptees.length === 0) return { moyenne: null, etats };

  let sommeNotes = 0;
  let sommeCoefficients = 0;
  for (const note of comptees) {
    sommeNotes += valeurRetenue(note);
    sommeCoefficients += COEFFICIENT_PAR_TYPE[note.type];
  }

  const moyenne =
    sommeCoefficients === 0
      ? null
      : Math.round((sommeNotes / sommeCoefficients) * 100) / 100;
  return { moyenne, etats };
}

export function calculerMoyenne(notes: NoteCalcul[]): number | null {
  return evaluerNotes(notes).moyenne;
}

export interface RangEleve {
  rang: number;
  exaequo: boolean;
}

/**
 * Attribue les rangs (1 = meilleure moyenne). Ex æquo : même moyenne = même
 * rang, le suivant saute (1, 2, 2, 4). Les moyennes null sont ignorées.
 */
export function attribuerRangs(
  eleves: { id: string; moyenne: number | null }[]
): Map<string, RangEleve> {
  const classes = eleves
    .filter((e): e is { id: string; moyenne: number } => e.moyenne !== null)
    .sort((a, b) => b.moyenne - a.moyenne);

  const effectif = new Map<number, number>();
  for (const e of classes) effectif.set(e.moyenne, (effectif.get(e.moyenne) ?? 0) + 1);

  const rangs = new Map<string, RangEleve>();
  let rang = 0;
  classes.forEach((e, index) => {
    if (index === 0 || e.moyenne !== classes[index - 1].moyenne) rang = index + 1;
    rangs.set(e.id, { rang, exaequo: (effectif.get(e.moyenne) ?? 1) > 1 });
  });
  return rangs;
}
