import { In } from "typeorm";
import { AppDataSource } from "../../data-source";
import { Devoir, BAREME_MAX } from "../../entities/Devoir";
import { Eleve } from "../../entities/Eleve";
import { Note } from "../../entities/Note";
import { obtenirClasse } from "../classes/classes.service";

export interface CelluleSaisie {
  devoirId: string;
  eleveId: string;
  /** null = supprimer la note (case vidée). */
  valeur: number | null;
  absent?: boolean;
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
    const absent = cellule.absent ?? false;
    const existante = parCle.get(`${cellule.devoirId}:${cellule.eleveId}`);

    // Case vidée et élève non absent → suppression de la note
    if (!absent && cellule.valeur === null) {
      if (existante) aSupprimer.push(existante);
      continue;
    }

    const valeur = absent ? 0 : Number(cellule.valeur);
    if (!absent && (Number.isNaN(valeur) || valeur < 0 || valeur > baremeMax)) {
      throw new Error(
        `Note invalide (${cellule.valeur}) pour « ${devoir.nom} » noté sur ${baremeMax}.`
      );
    }

    const note =
      existante ??
      noteRepo.create({
        devoir: { id: cellule.devoirId } as any,
        eleve: { id: cellule.eleveId } as any,
      });
    note.valeur = valeur;
    note.absent = absent;
    aSauvegarder.push(note);
  }

  await AppDataSource.transaction(async (em) => {
    if (aSupprimer.length > 0) await em.remove(aSupprimer);
    if (aSauvegarder.length > 0) await em.save(aSauvegarder);
  });
}
