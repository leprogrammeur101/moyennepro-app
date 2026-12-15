import { randomUUID } from "crypto";
import { In } from "typeorm";
import { AppDataSource } from "../../data-source";
import { Devoir, BAREME_MAX } from "../../entities/Devoir";
import { Eleve } from "../../entities/Eleve";
import { Note } from "../../entities/Note";
import { obtenirClasse } from "../classes/classes.service";

export interface CelluleSaisie {
  devoirId: string;
  eleveId: string;
  /**
   * undefined = ne pas toucher à la note ; null = supprimer la note (case
   * vidée) ; nombre = nouvelle note.
   */
  valeur?: number | null;
  absent?: boolean;
  /** Bonus (+) / malus (−) en points sur cette note. undefined = inchangé. */
  ajustement?: number;
  /** Motif du bonus/malus. undefined = inchangé. */
  motif?: string | null;
  /** Écarter la note du calcul de la moyenne (cet élève seulement). undefined = inchangé. */
  ecartee?: boolean;
}

/**
 * Enregistre en lot des cellules de la feuille de notes. Tous les devoirs et
 * élèves doivent appartenir à la classe de l'enseignant connecté.
 */
export async function enregistrerCellules(
  enseignantId: string,
  classeId: string,
  cellules: CelluleSaisie[]
): Promise<void> {
  await obtenirClasse(enseignantId, classeId);

  const devoirIds = [...new Set(cellules.map((c) => c.devoirId))];
  const devoirs = await AppDataSource.getRepository(Devoir).find({
    where: { id: In(devoirIds), classe: { id: classeId } },
  });
  const devoirParId = new Map(devoirs.map((d) => [d.id, d]));

  const eleves = await AppDataSource.getRepository(Eleve).find({
    where: { classe: { id: classeId } },
    select: { id: true },
  });
  const elevesDeLaClasse = new Set(eleves.map((e) => e.id));

  const noteRepo = AppDataSource.getRepository(Note);
  const existantes = await noteRepo.find({
    where: { devoir: { id: In(devoirIds) } },
    relations: { devoir: true, eleve: true },
  });
  const parCle = new Map(
    existantes.map((n) => [`${n.devoir.id}:${n.eleve.id}`, n])
  );

  const aSauvegarder: Note[] = [];
  const aSupprimer: Note[] = [];

  for (const cellule of cellules) {
    const devoir = devoirParId.get(cellule.devoirId);
    if (!devoir) throw new Error("Devoir introuvable dans cette classe.");
    if (!elevesDeLaClasse.has(cellule.eleveId)) {
      throw new Error("Élève introuvable dans cette classe.");
    }

    const baremeMax = BAREME_MAX[devoir.type];
    const existante = parCle.get(`${cellule.devoirId}:${cellule.eleveId}`);
    const modifieNote = cellule.valeur !== undefined || cellule.absent !== undefined;

    let absent: boolean;
    let valeur: number;
    if (modifieNote) {
      absent = cellule.absent ?? false;
      // Case vidée et élève non absent → suppression de la note (bonus/malus inclus)
      if (!absent && (cellule.valeur === null || cellule.valeur === undefined)) {
        if (existante) aSupprimer.push(existante);
        continue;
      }
      valeur = absent ? 0 : Number(cellule.valeur);
      if (!absent && (Number.isNaN(valeur) || valeur < 0 || valeur > baremeMax)) {
        throw new Error(
          `Note invalide (${cellule.valeur}) pour « ${devoir.nom} » noté sur ${baremeMax}.`
        );
      }
    } else {
      if (!existante) {
        throw new Error("Saisis d'abord la note avant de lui ajouter un bonus, un malus ou de l'écarter.");
      }
      absent = existante.absent;
      valeur = Number(existante.valeur);
    }

    let ajustement =
      cellule.ajustement !== undefined
        ? Math.round(cellule.ajustement * 100) / 100
        : Number(existante?.ajustement ?? 0);
    if (absent) ajustement = 0; // un absent n'a pas de bonus/malus
    if (ajustement < -20 || ajustement > 20) {
      throw new Error("Le bonus/malus doit être compris entre −20 et +20 points.");
    }
    const motifBrut =
      cellule.motif !== undefined ? cellule.motif : existante?.motif ?? null;
    const motif = ajustement === 0 ? null : motifBrut?.trim().slice(0, 200) || null;

    const note =
      existante ??
      noteRepo.create({
        devoir: { id: cellule.devoirId } as any,
        eleve: { id: cellule.eleveId } as any,
      });
    note.valeur = valeur;
    note.absent = absent;
    note.ajustement = ajustement;
    note.motif = motif;
    note.ecartee = cellule.ecartee ?? existante?.ecartee ?? false;
    aSauvegarder.push(note);
  }

  await AppDataSource.transaction(async (em) => {
    if (aSupprimer.length > 0) await em.remove(aSupprimer);
    if (aSauvegarder.length > 0) await em.save(aSauvegarder);
  });
}

/** Crée un groupe « garder la meilleure note » entre des devoirs de même type et de même période. */
export async function creerGroupeMeilleure(
  enseignantId: string,
  classeId: string,
  devoirIds: string[]
): Promise<string> {
  await obtenirClasse(enseignantId, classeId);

  const ids = [...new Set(devoirIds)];
  if (ids.length < 2) {
    throw new Error("Choisis au moins deux devoirs pour garder la meilleure note.");
  }

  const repo = AppDataSource.getRepository(Devoir);
  const devoirs = await repo.find({
    where: { id: In(ids), classe: { id: classeId } },
    relations: { periode: true },
  });
  if (devoirs.length !== ids.length) {
    throw new Error("Devoir introuvable dans cette classe.");
  }
  if (new Set(devoirs.map((d) => d.type)).size > 1) {
    throw new Error("Les devoirs d'un même groupe doivent être du même type (interrogations ou devoirs).");
  }
  if (new Set(devoirs.map((d) => d.periode.id)).size > 1) {
    throw new Error("Les devoirs d'un même groupe doivent appartenir à la même période.");
  }
  const dejaGroupe = devoirs.find((d) => d.groupeMeilleure);
  if (dejaGroupe) {
    throw new Error(
      `« ${dejaGroupe.nom} » fait déjà partie d'un groupe : dissous-le d'abord.`
    );
  }

  const groupeId = randomUUID();
  await repo.update({ id: In(ids) }, { groupeMeilleure: groupeId });
  return groupeId;
}

/** Dissout un groupe : les notes comptent de nouveau toutes normalement. */
export async function dissoudreGroupeMeilleure(
  enseignantId: string,
  classeId: string,
  groupeId: string
): Promise<void> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Devoir);
  const devoirs = await repo.find({
    where: { classe: { id: classeId }, groupeMeilleure: groupeId },
    select: { id: true },
  });
  if (devoirs.length === 0) return;
  await repo.update({ id: In(devoirs.map((d) => d.id)) }, { groupeMeilleure: null });
}
