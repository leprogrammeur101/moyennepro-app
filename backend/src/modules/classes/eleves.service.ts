import { AppDataSource } from "../../data-source";
import { Eleve } from "../../entities/Eleve";
import { Note } from "../../entities/Note";
import { Devoir, TypeDevoir, BAREME_MAX, COEFFICIENT_PAR_TYPE } from "../../entities/Devoir";
import { evaluerNotes, EtatNote } from "../../lib/calcul";
import { obtenirAppreciation } from "./appreciations.service";
import { obtenirClasse } from "./classes.service";

/** Format officiel : 8 chiffres + 1 lettre (ex. 12345678A) */
const REGEX_MATRICULE = /^\d{8}[A-Z]$/;

export interface DonneesEleve {
  nom: string;
  prenom: string;
  matricule?: string;
}

export interface NoteEleveDetail {
  noteId: string | null;
  devoirId: string;
  devoirNom: string;
  type: string;
  date: string;
  baremeMax: number;
  coefficient: number;
  valeur: number | null;
  absent: boolean;
  ajustement: number;
  motif: string | null;
  /** Rôle de la note dans la moyenne (null = pas de note). */
  etat: EtatNote | null;
  periodeId: string;
  periodeNom: string;
}

export interface FicheEleve {
  eleve: {
    id: string;
    nom: string;
    prenom: string;
    matricule?: string | null;
  };
  classeId: string;
  notes: NoteEleveDetail[];
  moyenne: number | null;
  /** Appréciation de l'enseignant pour la période demandée (null si aucune). */
  appreciation: string | null;
}

/**
 * Vide → undefined ; sinon majuscule + contrôle format 8 chiffres + 1 lettre.
 */
export function normaliserMatricule(
  matricule?: string | null
): string | undefined {
  if (matricule === undefined || matricule === null) return undefined;
  const t = String(matricule).trim().toUpperCase();
  if (t === "") return undefined;
  if (!REGEX_MATRICULE.test(t)) {
    throw new Error(
      "Matricule invalide : 8 chiffres suivis d'une lettre (ex. 12345678A)."
    );
  }
  return t;
}

async function verifierMatriculeUnique(
  classeId: string,
  matricule: string | undefined,
  eleveIdExclu?: string
): Promise<void> {
  if (!matricule) return;
  const repo = AppDataSource.getRepository(Eleve);
  const existant = await repo.findOne({
    where: { classe: { id: classeId }, matricule },
  });
  if (existant && existant.id !== eleveIdExclu) {
    throw new Error(
      `Le matricule « ${matricule} » est déjà utilisé par un élève de cette classe.`
    );
  }
}

export async function ajouterEleve(
  enseignantId: string,
  classeId: string,
  donnees: DonneesEleve
): Promise<Eleve> {
  const classe = await obtenirClasse(enseignantId, classeId);
  const matricule = normaliserMatricule(donnees.matricule);
  await verifierMatriculeUnique(classeId, matricule);

  const repo = AppDataSource.getRepository(Eleve);
  const eleve = repo.create({
    nom: donnees.nom,
    prenom: donnees.prenom,
    matricule,
    classe,
  });
  return repo.save(eleve);
}

export async function listerEleves(
  enseignantId: string,
  classeId: string
): Promise<Eleve[]> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Eleve);
  return repo.find({
    where: { classe: { id: classeId } },
    order: { nom: "ASC", prenom: "ASC" },
  });
}

export async function obtenirEleve(
  enseignantId: string,
  classeId: string,
  eleveId: string
): Promise<Eleve> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Eleve);
  const eleve = await repo.findOne({
    where: { id: eleveId, classe: { id: classeId } },
  });
  if (!eleve) {
    throw new Error("Élève introuvable dans cette classe.");
  }
  return eleve;
}

export async function obtenirFicheEleve(
  enseignantId: string,
  classeId: string,
  eleveId: string,
  periodeId?: string
): Promise<FicheEleve> {
  const eleve = await obtenirEleve(enseignantId, classeId, eleveId);

  const devoirRepo = AppDataSource.getRepository(Devoir);
  const noteRepo = AppDataSource.getRepository(Note);

  const whereDevoir: any = { classe: { id: classeId } };
  if (periodeId) {
    whereDevoir.periode = { id: periodeId };
  }

  const devoirs = await devoirRepo.find({
    where: whereDevoir,
    relations: { periode: true },
    order: { date: "ASC" },
  });

  const notesExistantes = await noteRepo.find({
    where: { eleve: { id: eleveId } },
    relations: { devoir: true },
  });
  const noteParDevoir = new Map(
    notesExistantes.map((n) => [n.devoir.id, n])
  );

  const notes: NoteEleveDetail[] = devoirs.map((devoir) => {
    const note = noteParDevoir.get(devoir.id);
    return {
      noteId: note?.id ?? null,
      devoirId: devoir.id,
      devoirNom: devoir.nom,
      type: devoir.type,
      date: devoir.date,
      baremeMax: BAREME_MAX[devoir.type],
      coefficient: COEFFICIENT_PAR_TYPE[devoir.type],
      valeur: note ? Number(note.valeur) : null,
      absent: note?.absent ?? false,
      ajustement: note && !note.absent ? Number(note.ajustement ?? 0) : 0,
      motif: note && !note.absent && Number(note.ajustement ?? 0) !== 0 ? note.motif ?? null : null,
      etat: null,
      periodeId: devoir.periode.id,
      periodeNom: devoir.periode.nom,
    };
  });

  // Données de calcul : on garde les devoirs sans note à l'écart (rien à compter)
  const calcul = devoirs.flatMap((devoir) => {
    const note = noteParDevoir.get(devoir.id);
    if (!note) return [];
    return [
      {
        devoirId: devoir.id,
        type: devoir.type,
        valeur: Number(note.valeur),
        absent: note.absent,
        ajustement: Number(note.ajustement ?? 0),
        groupe: devoir.groupeMeilleure,
        ecartee: note.ecartee,
      },
    ];
  });
  const { moyenne, etats } = evaluerNotes(calcul);
  for (const n of notes) {
    n.etat = etats.get(n.devoirId) ?? null;
  }

  return {
    eleve: {
      id: eleve.id,
      nom: eleve.nom,
      prenom: eleve.prenom,
      matricule: eleve.matricule ?? null,
    },
    classeId,
    notes,
    moyenne,
    appreciation: periodeId ? await obtenirAppreciation(eleveId, periodeId) : null,
  };
}

export async function modifierEleve(
  enseignantId: string,
  classeId: string,
  eleveId: string,
  donnees: Partial<DonneesEleve>
): Promise<Eleve> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Eleve);
  const eleve = await repo.findOne({
    where: { id: eleveId, classe: { id: classeId } },
  });
  if (!eleve) {
    throw new Error("Élève introuvable dans cette classe.");
  }

  if (donnees.nom !== undefined) eleve.nom = donnees.nom;
  if (donnees.prenom !== undefined) eleve.prenom = donnees.prenom;
  if (donnees.matricule !== undefined) {
    const matricule = normaliserMatricule(donnees.matricule);
    await verifierMatriculeUnique(classeId, matricule, eleveId);
    eleve.matricule = matricule;
  }

  return repo.save(eleve);
}

export async function supprimerEleve(
  enseignantId: string,
  classeId: string,
  eleveId: string
): Promise<void> {
  await obtenirClasse(enseignantId, classeId);
  const repo = AppDataSource.getRepository(Eleve);
  const eleve = await repo.findOne({
    where: { id: eleveId, classe: { id: classeId } },
  });
  if (!eleve) {
    throw new Error("Élève introuvable dans cette classe.");
  }
  await repo.remove(eleve);
}
