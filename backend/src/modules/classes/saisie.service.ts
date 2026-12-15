import { AppDataSource } from "../../data-source";
import { Note } from "../../entities/Note";
import { Eleve } from "../../entities/Eleve";
import { BAREME_MAX } from "../../entities/Devoir";
import { obtenirDevoir } from "./devoirs.service";

export interface SaisieNote {
  eleveId: string;
  /** null = supprimer la note (champ vidé côté interface). */
  valeur: number | null;
  absent?: boolean;
}

export interface LigneSaisie {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule?: string | null;
  valeur: number | null;
  absent: boolean;
}

export interface GrilleSaisie {
  devoir: { id: string; nom: string; type: string; baremeMax: number };
  lignes: LigneSaisie[];
}

export async function obtenirGrilleSaisie(
  enseignantId: string,
  classeId: string,
  devoirId: string
): Promise<GrilleSaisie> {
  const devoir = await obtenirDevoir(enseignantId, classeId, devoirId);
  const eleveRepo = AppDataSource.getRepository(Eleve);
  const noteRepo = AppDataSource.getRepository(Note);

  const eleves = await eleveRepo.find({
    where: { classe: { id: classeId } },
    order: { nom: "ASC", prenom: "ASC" },
  });
  const notesExistantes = await noteRepo.find({
    where: { devoir: { id: devoirId } },
    relations: { eleve: true },
  });
  const noteParEleve = new Map(notesExistantes.map((n) => [n.eleve.id, n]));

  const lignes: LigneSaisie[] = eleves.map((eleve) => {
    const note = noteParEleve.get(eleve.id);
    return {
      eleveId: eleve.id,
      nom: eleve.nom,
      prenom: eleve.prenom,
      matricule: eleve.matricule ?? null,
      valeur: note ? Number(note.valeur) : null,
      absent: note?.absent ?? false,
    };
  });

  return {
    devoir: {
      id: devoir.id,
      nom: devoir.nom,
      type: devoir.type,
      baremeMax: BAREME_MAX[devoir.type],
    },
    lignes,
  };
}

export async function enregistrerNotes(
  enseignantId: string,
  classeId: string,
  devoirId: string,
  saisies: SaisieNote[]
): Promise<void> {
  const devoir = await obtenirDevoir(enseignantId, classeId, devoirId);
  const baremeMax = BAREME_MAX[devoir.type];
  const eleveRepo = AppDataSource.getRepository(Eleve);
  const noteRepo = AppDataSource.getRepository(Note);

  // Un eleveId doit appartenir à cette classe : empêche d'écrire une note
  // sur l'élève d'un autre enseignant / d'une autre classe.
  const eleves = await eleveRepo.find({
    where: { classe: { id: classeId } },
    select: { id: true },
  });
  const elevesDeLaClasse = new Set(eleves.map((e) => e.id));

  const existantes = await noteRepo.find({
    where: { devoir: { id: devoirId } },
    relations: { eleve: true },
  });
  const parEleve = new Map(existantes.map((n) => [n.eleve.id, n]));

  const aSauvegarder: Note[] = [];
  const aSupprimer: Note[] = [];

  for (const saisie of saisies) {
    if (!elevesDeLaClasse.has(saisie.eleveId)) {
      throw new Error("Élève introuvable dans cette classe.");
    }

    const absent = saisie.absent ?? false;
    const noteExistante = parEleve.get(saisie.eleveId);

    // Champ vidé et élève non absent → on supprime la note au lieu d'écrire 0.
    if (!absent && saisie.valeur === null) {
      if (noteExistante) aSupprimer.push(noteExistante);
      continue;
    }

    const valeur = absent ? 0 : Number(saisie.valeur);

    if (!absent && (Number.isNaN(valeur) || valeur < 0 || valeur > baremeMax)) {
      throw new Error(
        `Note invalide (${saisie.valeur}) pour un devoir noté sur ${baremeMax}.`
      );
    }

    let note = noteExistante;
    if (!note) {
      note = noteRepo.create({
        devoir: { id: devoirId } as any,
        eleve: { id: saisie.eleveId } as any,
      });
    }
    note.valeur = valeur;
    note.absent = absent;
    if (absent) {
      note.ajustement = 0;
      note.motif = null;
    }
    aSauvegarder.push(note);
  }

  if (aSupprimer.length > 0) {
    await noteRepo.remove(aSupprimer);
  }
  if (aSauvegarder.length > 0) {
    await noteRepo.save(aSauvegarder);
  }
}
