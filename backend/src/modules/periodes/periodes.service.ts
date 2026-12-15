import { AppDataSource } from "../../data-source";
import { Periode } from "../../entities/Periode";
import { Devoir } from "../../entities/Devoir";

export interface DonneesPeriode {
  nom: string; // ex: "Trimestre 1"
  annee_scolaire: string;
  date_debut: string;
  date_fin: string;
}

export async function creerPeriode(donnees: DonneesPeriode): Promise<Periode> {
  const repo = AppDataSource.getRepository(Periode);
  const periode = repo.create(donnees);
  return repo.save(periode);
}

export async function listerPeriodes(anneeScolaire?: string): Promise<Periode[]> {
  const repo = AppDataSource.getRepository(Periode);
  return repo.find({
    where: anneeScolaire ? { annee_scolaire: anneeScolaire } : {},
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

export async function modifierPeriode(
  id: string,
  donnees: Partial<DonneesPeriode>
): Promise<Periode> {
  const repo = AppDataSource.getRepository(Periode);
  const periode = await obtenirPeriode(id);

  if (donnees.nom !== undefined) periode.nom = donnees.nom;
  if (donnees.annee_scolaire !== undefined)
    periode.annee_scolaire = donnees.annee_scolaire;
  if (donnees.date_debut !== undefined) periode.date_debut = donnees.date_debut;
  if (donnees.date_fin !== undefined) periode.date_fin = donnees.date_fin;

  return repo.save(periode);
}

/**
 * Supprime une période uniquement si aucun devoir n'y est rattaché.
 * Les devoirs (et leurs notes) restent liés à la période ; on force
 * l'enseignant à les supprimer ou les déplacer avant.
 */
export async function supprimerPeriode(id: string): Promise<void> {
  const repo = AppDataSource.getRepository(Periode);
  const periode = await obtenirPeriode(id);

  const nbDevoirs = await AppDataSource.getRepository(Devoir).count({
    where: { periode: { id } },
  });

  if (nbDevoirs > 0) {
    throw new Error(
      `Impossible de supprimer cette période : ${nbDevoirs} devoir(s) y sont encore rattachés. Supprimez ou déplacez-les d'abord.`
    );
  }

  await repo.remove(periode);
}
