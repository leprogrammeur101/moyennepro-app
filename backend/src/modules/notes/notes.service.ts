import { AppDataSource } from "../../data-source";
import { Eleve } from "../../entities/Eleve";
import { Note } from "../../entities/Note";
import { Devoir, BAREME_MAX, COEFFICIENT_PAR_TYPE } from "../../entities/Devoir";
import { obtenirClasse } from "../classes/classes.service";
import { evaluerNotes, valeurRetenue, EtatNote, NoteCalcul } from "../../lib/calcul";

export interface ResultatEleve {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule?: string | null;
  moyenne: number | null;
  /** Rang dans la classe ; deux élèves à la même moyenne partagent le même rang. */
  rang: number | null;
  exaequo: boolean;
}

export interface ResultatClasse {
  classeId: string;
  completude: number;
  resultats: ResultatEleve[];
}

export interface FeuilleDevoir {
  id: string;
  nom: string;
  type: string;
  date: string;
  baremeMax: number;
  coefficient: number;
  /** Groupe « garder la meilleure note » (null = aucun). */
  groupeId: string | null;
}

export interface FeuilleCellule {
  valeur: number | null;
  absent: boolean;
  ajustement: number;
  motif: string | null;
  /** Note retenue pour la moyenne (valeur + bonus/malus, bornée au barème). */
  valeurRetenue: number | null;
  ecartee: boolean;
  /** Rôle de la note dans le calcul de la moyenne. */
  etat: EtatNote;
}

export interface FeuilleLigne {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule: string | null;
  cellules: Record<string, FeuilleCellule>; // clé = devoirId
  moyenne: number | null;
  rang: number | null;
  exaequo: boolean;
}

export interface Feuille {
  classeId: string;
  periodeId: string;
  completude: number;
  devoirs: FeuilleDevoir[];
  lignes: FeuilleLigne[]; // ordre alphabétique
}

interface EleveCalcule {
  eleve: Eleve;
  notes: Note[];
  moyenne: number | null;
  etats: Map<string, EtatNote>;
}

/**
 * Charge élèves, devoirs et notes de la classe pour la période en 3 requêtes
 * (au lieu d'une requête par élève), puis calcule moyennes, complétude et rangs.
 */
async function calculerClasse(
  enseignantId: string,
  classeId: string,
  periodeId: string
) {
  // Vérifie que la classe appartient bien à l'enseignant connecté.
  await obtenirClasse(enseignantId, classeId);

  const eleves = await AppDataSource.getRepository(Eleve).find({
    where: { classe: { id: classeId } },
    order: { nom: "ASC", prenom: "ASC" },
  });
  const devoirs = await AppDataSource.getRepository(Devoir).find({
    where: { classe: { id: classeId }, periode: { id: periodeId } },
    order: { date: "ASC", nom: "ASC" },
  });
  const notes = await AppDataSource.getRepository(Note).find({
    where: { devoir: { classe: { id: classeId }, periode: { id: periodeId } } },
    relations: { devoir: true, eleve: true },
  });

  const notesParEleve = new Map<string, Note[]>();
  for (const note of notes) {
    const liste = notesParEleve.get(note.eleve.id) ?? [];
    liste.push(note);
    notesParEleve.set(note.eleve.id, liste);
  }

  const calcules: EleveCalcule[] = eleves.map((eleve) => {
    const notesEleve = notesParEleve.get(eleve.id) ?? [];
    const pourCalcul: NoteCalcul[] = notesEleve.map((n) => ({
      devoirId: n.devoir.id,
      type: n.devoir.type,
      valeur: Number(n.valeur),
      absent: n.absent,
      ajustement: Number(n.ajustement ?? 0),
      groupe: n.devoir.groupeMeilleure,
      ecartee: n.ecartee,
    }));
    const { moyenne, etats } = evaluerNotes(pourCalcul);
    return { eleve, notes: notesEleve, moyenne, etats };
  });

  const nbComplets = calcules.filter(
    (r) => devoirs.length > 0 && r.notes.length >= devoirs.length
  ).length;
  const completude =
    eleves.length > 0 ? Math.round((nbComplets / eleves.length) * 100) : 0;

  // Rang visible uniquement quand toute la classe est complète.
  // Ex æquo : même moyenne = même rang, le suivant saute (1, 2, 2, 4).
  const rangs = new Map<string, { rang: number; exaequo: boolean }>();
  if (completude === 100) {
    const classes = calcules
      .filter((r) => r.moyenne !== null)
      .sort((a, b) => (b.moyenne as number) - (a.moyenne as number));
    const effectifParMoyenne = new Map<number, number>();
    for (const r of classes) {
      effectifParMoyenne.set(
        r.moyenne as number,
        (effectifParMoyenne.get(r.moyenne as number) ?? 0) + 1
      );
    }
    let rang = 0;
    classes.forEach((r, index) => {
      if (index === 0 || r.moyenne !== classes[index - 1].moyenne) rang = index + 1;
      rangs.set(r.eleve.id, {
        rang,
        exaequo: (effectifParMoyenne.get(r.moyenne as number) ?? 1) > 1,
      });
    });
  }

  return { devoirs, calcules, completude, rangs };
}

export async function calculerResultatsClasse(
  enseignantId: string,
  classeId: string,
  periodeId: string
): Promise<ResultatClasse> {
  const { calcules, completude, rangs } = await calculerClasse(
    enseignantId,
    classeId,
    periodeId
  );

  const resultats: ResultatEleve[] = calcules.map((r) => ({
    eleveId: r.eleve.id,
    nom: r.eleve.nom,
    prenom: r.eleve.prenom,
    matricule: r.eleve.matricule ?? null,
    moyenne: r.moyenne,
    rang: rangs.get(r.eleve.id)?.rang ?? null,
    exaequo: rangs.get(r.eleve.id)?.exaequo ?? false,
  }));

  // Classe complète : classement par rang ; sinon ordre alphabétique
  if (completude === 100) {
    resultats.sort(
      (a, b) => (a.rang ?? Infinity) - (b.rang ?? Infinity)
    );
  }

  return { classeId, completude, resultats };
}

/** Feuille de notes : tableau élèves × devoirs d'une période, avec moyennes. */
export async function obtenirFeuille(
  enseignantId: string,
  classeId: string,
  periodeId: string
): Promise<Feuille> {
  const { devoirs, calcules, completude, rangs } = await calculerClasse(
    enseignantId,
    classeId,
    periodeId
  );

  const lignes: FeuilleLigne[] = calcules.map((r) => {
    const cellules: Record<string, FeuilleCellule> = {};
    for (const note of r.notes) {
      const ajustement = note.absent ? 0 : Number(note.ajustement ?? 0);
      cellules[note.devoir.id] = {
        valeur: note.absent ? null : Number(note.valeur),
        absent: note.absent,
        ajustement,
        motif: ajustement !== 0 ? note.motif ?? null : null,
        ecartee: note.ecartee,
        etat: r.etats.get(note.devoir.id) ?? "normale",
        valeurRetenue: note.absent
          ? null
          : valeurRetenue({
              devoirId: note.devoir.id,
              type: note.devoir.type,
              valeur: Number(note.valeur),
              absent: false,
              ajustement,
            }),
      };
    }
    return {
      eleveId: r.eleve.id,
      nom: r.eleve.nom,
      prenom: r.eleve.prenom,
      matricule: r.eleve.matricule ?? null,
      cellules,
      moyenne: r.moyenne,
      rang: rangs.get(r.eleve.id)?.rang ?? null,
      exaequo: rangs.get(r.eleve.id)?.exaequo ?? false,
    };
  });

  return {
    classeId,
    periodeId,
    completude,
    devoirs: devoirs.map((d) => ({
      id: d.id,
      nom: d.nom,
      type: d.type,
      date: d.date,
      baremeMax: BAREME_MAX[d.type],
      coefficient: COEFFICIENT_PAR_TYPE[d.type],
      groupeId: d.groupeMeilleure ?? null,
    })),
    lignes,
  };
}
