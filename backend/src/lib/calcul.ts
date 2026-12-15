import { TypeDevoir, COEFFICIENT_PAR_TYPE } from "../entities/Devoir";

/** Note réduite à ce qui sert au calcul de la moyenne. */
export interface NoteCalcul {
  devoirId: string;
  type: TypeDevoir;
  valeur: number;
  absent: boolean;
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
    sommeNotes += note.absent ? 0 : Number(note.valeur);
    sommeCoefficients += COEFFICIENT_PAR_TYPE[note.type];
  }

  if (sommeCoefficients === 0) return null;
  return Math.round((sommeNotes / sommeCoefficients) * 100) / 100;
}
