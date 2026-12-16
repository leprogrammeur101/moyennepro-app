import { AppDataSource } from "../../data-source";
import { Appreciation } from "../../entities/Appreciation";
import { Eleve } from "../../entities/Eleve";
import { obtenirClasse } from "./classes.service";
import { obtenirPeriode } from "../periodes/periodes.service";

export const APPRECIATION_MAX = 300;

/**
 * Enregistre (ou supprime, si le texte est vide) l'appréciation d'un élève
 * pour une période. Vérifie que l'élève appartient à une classe de l'enseignant.
 */
export async function enregistrerAppreciation(
  enseignantId: string,
  classeId: string,
  eleveId: string,
  periodeId: string,
  texte: string
): Promise<string | null> {
  await obtenirClasse(enseignantId, classeId);
  const eleve = await AppDataSource.getRepository(Eleve).findOne({
    where: { id: eleveId, classe: { id: classeId } },
  });
  if (!eleve) throw new Error("Élève introuvable dans cette classe.");
  await obtenirPeriode(periodeId);

  const repo = AppDataSource.getRepository(Appreciation);
  const existante = await repo.findOne({
    where: { eleve: { id: eleveId }, periode: { id: periodeId } },
  });
  const propre = texte.trim().slice(0, APPRECIATION_MAX);

  if (propre === "") {
    if (existante) await repo.remove(existante);
    return null;
  }
  if (existante) {
    existante.texte = propre;
    await repo.save(existante);
  } else {
    await repo.save(
      repo.create({
        texte: propre,
        eleve: { id: eleveId } as any,
        periode: { id: periodeId } as any,
      })
    );
  }
  return propre;
}

export async function obtenirAppreciation(
  eleveId: string,
  periodeId: string
): Promise<string | null> {
  const a = await AppDataSource.getRepository(Appreciation).findOne({
    where: { eleve: { id: eleveId }, periode: { id: periodeId } },
  });
  return a?.texte ?? null;
}

/** Appréciations de toute une classe pour une période : eleveId → texte. */
export async function listerAppreciationsClasse(
  classeId: string,
  periodeId: string
): Promise<Map<string, string>> {
  const liste = await AppDataSource.getRepository(Appreciation).find({
    where: { eleve: { classe: { id: classeId } }, periode: { id: periodeId } },
    relations: { eleve: true },
  });
  return new Map(liste.map((a) => [a.eleve.id, a.texte]));
}
