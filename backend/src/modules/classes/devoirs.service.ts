import { randomUUID } from "crypto";
import { In } from "typeorm";
import { AppDataSource } from "../../data-source";
import { Devoir, TypeDevoir } from "../../entities/Devoir";
import { obtenirClasse } from "./classes.service";
import { obtenirPeriode } from "../periodes/periodes.service";
import { planifierCopie } from "../../lib/copie-devoirs";

export interface DonneesDevoir {
  nom: string; // ex: "Interrogation 1", "Devoir 1"
  type: TypeDevoir; // détermine automatiquement le barème et le coefficient
  periodeId: string;
  date: string;
}

/**
 * obtenirClasse() vérifie déjà que la classe appartient bien à
 * l'enseignant connecté — on s'appuie dessus avant toute opération.
 */

export async function creerDevoir(
  enseignantId: string,
  classeId: string,
  donnees: DonneesDevoir
): Promise<Devoir> {
  const classe = await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Devoir);
  const devoir = repo.create({
    nom: donnees.nom,
    type: donnees.type,
    date: donnees.date,
    classe,
    periode: { id: donnees.periodeId } as any,
  });
  return repo.save(devoir);
}

export async function listerDevoirs(
  enseignantId: string,
  classeId: string,
  periodeId?: string
): Promise<Devoir[]> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Devoir);
  return repo.find({
    where: periodeId
      ? { classe: { id: classeId }, periode: { id: periodeId } }
      : { classe: { id: classeId } },
    relations: { periode: true },
    order: { date: "ASC" },
  });
}

export async function obtenirDevoir(
  enseignantId: string,
  classeId: string,
  devoirId: string
): Promise<Devoir> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Devoir);
  const devoir = await repo.findOne({ where: { id: devoirId, classe: { id: classeId } } });
  if (!devoir) {
    throw new Error("Devoir introuvable dans cette classe.");
  }
  return devoir;
}

export async function supprimerDevoir(
  enseignantId: string,
  classeId: string,
  devoirId: string
): Promise<void> {
  const devoir = await obtenirDevoir(enseignantId, classeId, devoirId);
  const repo = AppDataSource.getRepository(Devoir);
  await repo.remove(devoir);
}

/** Modifie le nom et/ou la date d'un devoir (le type ne change jamais : il fixe barème et coefficient). */
export async function modifierDevoir(
  enseignantId: string,
  classeId: string,
  devoirId: string,
  donnees: { nom?: string; date?: string }
): Promise<Devoir> {
  const devoir = await obtenirDevoir(enseignantId, classeId, devoirId);
  if (donnees.nom !== undefined) devoir.nom = donnees.nom;
  if (donnees.date !== undefined) devoir.date = donnees.date;
  return AppDataSource.getRepository(Devoir).save(devoir);
}

export interface ResultatCopie {
  crees: number;
  ignores: string[];
}

/**
 * Copie la structure (nom, type, groupes « meilleure note ») de devoirs d'un
 * trimestre vers un autre, avec une date commune. Les notes ne sont jamais
 * copiées ; un devoir déjà présent dans la cible est ignoré.
 */
export async function copierDevoirs(
  enseignantId: string,
  classeId: string,
  donnees: {
    periodeSourceId: string;
    periodeCibleId: string;
    devoirIds: string[];
    date: string;
  }
): Promise<ResultatCopie> {
  await obtenirClasse(enseignantId, classeId);
  if (donnees.periodeSourceId === donnees.periodeCibleId) {
    throw new Error("Choisis un trimestre source différent du trimestre actif.");
  }
  await obtenirPeriode(donnees.periodeSourceId);
  await obtenirPeriode(donnees.periodeCibleId);

  const repo = AppDataSource.getRepository(Devoir);
  const ids = [...new Set(donnees.devoirIds)];
  const sources = await repo.find({
    where: {
      id: In(ids),
      classe: { id: classeId },
      periode: { id: donnees.periodeSourceId },
    },
    order: { date: "ASC", nom: "ASC" },
  });
  if (sources.length !== ids.length) {
    throw new Error("Devoir introuvable dans le trimestre source.");
  }

  const existants = await repo.find({
    where: { classe: { id: classeId }, periode: { id: donnees.periodeCibleId } },
  });

  const plan = planifierCopie(
    sources.map((d) => ({
      id: d.id,
      nom: d.nom,
      type: d.type,
      groupeMeilleure: d.groupeMeilleure,
    })),
    existants.map((d) => ({ nom: d.nom, type: d.type }))
  );

  const nouveauxGroupes = new Map<string, string>();
  const aSauvegarder = plan.aCreer.map((d) => {
    let groupeMeilleure: string | null = null;
    if (d.groupeCle) {
      if (!nouveauxGroupes.has(d.groupeCle)) nouveauxGroupes.set(d.groupeCle, randomUUID());
      groupeMeilleure = nouveauxGroupes.get(d.groupeCle)!;
    }
    return repo.create({
      nom: d.nom,
      type: d.type,
      date: donnees.date,
      groupeMeilleure,
      classe: { id: classeId } as any,
      periode: { id: donnees.periodeCibleId } as any,
    });
  });
  if (aSauvegarder.length > 0) await repo.save(aSauvegarder);

  return { crees: aSauvegarder.length, ignores: plan.ignores };
}
