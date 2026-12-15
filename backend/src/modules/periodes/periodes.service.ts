import { AppDataSource } from "../../data-source";
import { Periode } from "../../entities/Periode";

/**
 * Le système scolaire ivoirien compte 3 trimestres par an : ils sont
 * prédéfinis et créés automatiquement (aucune saisie par l'enseignant).
 * Les dates suivent le calendrier officiel et servent à présélectionner
 * le trimestre en cours.
 */
export const NOMS_TRIMESTRES = [
  "Trimestre 1",
  "Trimestre 2",
  "Trimestre 3",
] as const;

/** Année scolaire (ex. "2026-2027") : la rentrée a lieu en septembre. */
export function anneeScolaireCourante(date: Date = new Date()): string {
  const annee = date.getUTCFullYear();
  const debut = date.getUTCMonth() >= 7 ? annee : annee - 1; // août → décembre
  return `${debut}-${debut + 1}`;
}

/** Calendrier officiel par année scolaire (à compléter chaque année). */
const CALENDRIER_OFFICIEL: Record<
  string,
  { nom: string; date_debut: string; date_fin: string }[]
> = {
  "2026-2027": [
    { nom: NOMS_TRIMESTRES[0], date_debut: "2026-09-14", date_fin: "2026-12-04" },
    { nom: NOMS_TRIMESTRES[1], date_debut: "2026-12-07", date_fin: "2027-03-12" },
    // Les examens suivent jusqu'à la fin de l'année scolaire (30/07/2027).
    { nom: NOMS_TRIMESTRES[2], date_debut: "2027-03-15", date_fin: "2027-06-11" },
  ],
};

/** Dates officielles si connues, sinon dates approximatives. */
function trimestresDeLAnnee(anneeScolaire: string) {
  if (CALENDRIER_OFFICIEL[anneeScolaire]) return CALENDRIER_OFFICIEL[anneeScolaire];
  const debut = Number(anneeScolaire.slice(0, 4));
  const fin = debut + 1;
  return [
    { nom: NOMS_TRIMESTRES[0], date_debut: `${debut}-09-14`, date_fin: `${debut}-12-04` },
    { nom: NOMS_TRIMESTRES[1], date_debut: `${debut}-12-07`, date_fin: `${fin}-03-12` },
    { nom: NOMS_TRIMESTRES[2], date_debut: `${fin}-03-15`, date_fin: `${fin}-06-11` },
  ];
}

/**
 * Crée les 3 trimestres de l'année scolaire donnée s'ils n'existent pas
 * encore. Idempotent. Les appels concurrents sont sérialisés pour éviter
 * les doublons.
 */
let verrou: Promise<void> = Promise.resolve();

export function garantirTrimestres(
  anneeScolaire: string = anneeScolaireCourante()
): Promise<void> {
  const tache = verrou.then(async () => {
    const repo = AppDataSource.getRepository(Periode);
    const existantes = await repo.find({
      where: { annee_scolaire: anneeScolaire },
    });
    const attendus = trimestresDeLAnnee(anneeScolaire);
    const parNom = new Map(existantes.map((p) => [p.nom, p]));
    const aSauver: Periode[] = [];
    for (const t of attendus) {
      const p = parNom.get(t.nom);
      if (!p) {
        aSauver.push(repo.create({ ...t, annee_scolaire: anneeScolaire }));
      } else if (p.date_debut !== t.date_debut || p.date_fin !== t.date_fin) {
        // Trimestres prédéfinis : les dates officielles font foi
        p.date_debut = t.date_debut;
        p.date_fin = t.date_fin;
        aSauver.push(p);
      }
    }
    if (aSauver.length > 0) await repo.save(aSauver);
  });
  verrou = tache.catch(() => undefined);
  return tache;
}

/**
 * Liste les trimestres de l'année scolaire demandée (année courante par
 * défaut), du premier au dernier.
 */
export async function listerPeriodes(anneeScolaire?: string): Promise<Periode[]> {
  const annee = anneeScolaire || anneeScolaireCourante();
  await garantirTrimestres(annee);
  const repo = AppDataSource.getRepository(Periode);
  return repo.find({
    where: { annee_scolaire: annee },
    order: { date_debut: "ASC" },
  });
}

export async function obtenirPeriode(id: string): Promise<Periode> {
  const repo = AppDataSource.getRepository(Periode);
  const periode = await repo.findOne({ where: { id } });
  if (!periode) {
    throw new Error("Période introuvable.");
  }
  return periode;
}

/** Trimestre en cours selon la date du jour (à défaut, le plus récent commencé). */
export async function obtenirPeriodeCourante(): Promise<Periode | null> {
  const periodes = await listerPeriodes();
  if (periodes.length === 0) return null;
  const aujourdhui = new Date().toISOString().slice(0, 10);
  return (
    periodes.find((p) => p.date_debut <= aujourdhui && aujourdhui <= p.date_fin) ||
    [...periodes].reverse().find((p) => p.date_debut <= aujourdhui) ||
    periodes[0]
  );
}
