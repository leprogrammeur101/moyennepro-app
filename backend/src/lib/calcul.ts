import { TypeDevoir, BAREME_MAX, COEFFICIENT_PAR_TYPE } from "../entities/Devoir";

/** Note réduite à ce qui sert au calcul de la moyenne. */
export interface NoteCalcul {
  devoirId: string;
  type: TypeDevoir;
  valeur: number;
  absent: boolean;
  /** Bonus (+) ou malus (−) en points ; 0 par défaut. */
  ajustement?: number;
}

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

/**
 * Moyenne = somme des notes ÷ somme des coefficients (interro /10 coeff 0,5,
 * devoir /20 coeff 1). Une note « absent » vaut 0 mais son coefficient compte.
 * Retourne null s'il n'y a aucune note.
 */
export function calculerMoyenne(notes: NoteCalcul[]): number | null {
  if (notes.length === 0) return null;

  let sommeNotes = 0;
  let sommeCoefficients = 0;

  for (const note of notes) {
    sommeNotes += valeurRetenue(note);
    sommeCoefficients += COEFFICIENT_PAR_TYPE[note.type];
  }

  if (sommeCoefficients === 0) return null;
  return Math.round((sommeNotes / sommeCoefficients) * 100) / 100;
}
