import { AppDataSource } from "../../data-source";
import { Periode } from "../../entities/Periode";
import {
  NOMS_TRIMESTRES,
  anneeScolaireCourante,
  trimestresDeLAnnee,
} from "./calendrier";

export { NOMS_TRIMESTRES, anneeScolaireCourante, trimestresDeLAnnee };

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
