import { AppDataSource } from "../../data-source";
import { Periode } from "../../entities/Periode";

/**
 * Le système scolaire ivoirien compte 3 trimestres par an : ils sont
 * prédéfinis et créés automatiquement (aucune saisie par l'enseignant).
 * Les dates sont indicatives : elles servent surtout à présélectionner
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

function trimestresDeLAnnee(anneeScolaire: string) {
  const debut = Number(anneeScolaire.slice(0, 4));
  const fin = debut + 1;
  return [
    { nom: NOMS_TRIMESTRES[0], date_debut: `${debut}-09-01`, date_fin: `${debut}-12-15` },
    { nom: NOMS_TRIMESTRES[1], date_debut: `${debut}-12-16`, date_fin: `${fin}-03-31` },
    { nom: NOMS_TRIMESTRES[2], date_debut: `${fin}-04-01`, date_fin: `${fin}-07-15` },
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
    const noms = new Set(existantes.map((p) => p.nom));
    const manquantes = trimestresDeLAnnee(anneeScolaire).filter(
      (t) => !noms.has(t.nom)
    );
    if (manquantes.length === 0) return;
    await repo.save(
      manquantes.map((t) => repo.create({ ...t, annee_scolaire: anneeScolaire }))
    );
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
