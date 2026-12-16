/**
 * Calendrier scolaire (fonctions pures, sans accès à la base — testables).
 * Le système ivoirien compte 3 trimestres par année scolaire.
 */
export const NOMS_TRIMESTRES = [
  "Trimestre 1",
  "Trimestre 2",
  "Trimestre 3",
] as const;

export interface TrimestreCalendrier {
  nom: string;
  date_debut: string; // AAAA-MM-JJ
  date_fin: string;
}

/** Année scolaire (ex. "2026-2027") : la rentrée a lieu en septembre. */
export function anneeScolaireCourante(date: Date = new Date()): string {
  const annee = date.getUTCFullYear();
  const debut = date.getUTCMonth() >= 7 ? annee : annee - 1; // août → décembre
  return `${debut}-${debut + 1}`;
}

/** Calendrier officiel par année scolaire (à compléter chaque année). */
const CALENDRIER_OFFICIEL: Record<string, TrimestreCalendrier[]> = {
  "2026-2027": [
    { nom: NOMS_TRIMESTRES[0], date_debut: "2026-09-14", date_fin: "2026-12-04" },
    { nom: NOMS_TRIMESTRES[1], date_debut: "2026-12-07", date_fin: "2027-03-12" },
    // Les examens suivent jusqu'à la fin de l'année scolaire (30/07/2027).
    { nom: NOMS_TRIMESTRES[2], date_debut: "2027-03-15", date_fin: "2027-06-11" },
  ],
};

/** Dates officielles si connues, sinon dates approximatives. */
export function trimestresDeLAnnee(anneeScolaire: string): TrimestreCalendrier[] {
  if (CALENDRIER_OFFICIEL[anneeScolaire]) return CALENDRIER_OFFICIEL[anneeScolaire];
  const debut = Number(anneeScolaire.slice(0, 4));
  const fin = debut + 1;
  return [
    { nom: NOMS_TRIMESTRES[0], date_debut: `${debut}-09-14`, date_fin: `${debut}-12-04` },
    { nom: NOMS_TRIMESTRES[1], date_debut: `${debut}-12-07`, date_fin: `${fin}-03-12` },
    { nom: NOMS_TRIMESTRES[2], date_debut: `${fin}-03-15`, date_fin: `${fin}-06-11` },
  ];
}
