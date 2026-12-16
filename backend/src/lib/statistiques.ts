import { valeurRetenue, NoteCalcul } from "./calcul";
import { BAREME_MAX } from "./devoir.constantes";

/** Seuil de réussite : moyenne ≥ 10/20. */
export const SEUIL_REUSSITE = 10;

/** Tranches de moyennes (la dernière inclut 20). */
export const TRANCHES = [
  { label: "0–8", min: 0, max: 8 },
  { label: "8–10", min: 8, max: 10 },
  { label: "10–12", min: 10, max: 12 },
  { label: "12–14", min: 12, max: 14 },
  { label: "14–16", min: 14, max: 16 },
  { label: "16–20", min: 16, max: 20 },
] as const;

export interface EleveMoyenne {
  eleveId: string;
  nom: string;
  prenom: string;
  moyenne: number | null;
}

export interface StatsEleve {
  eleveId: string;
  nom: string;
  prenom: string;
  moyenne: number;
}

export interface StatsClasse {
  /** Élèves ayant au moins une note comptée. */
  effectifNote: number;
  moyenneClasse: number | null;
  mediane: number | null;
  meilleure: StatsEleve | null;
  plusFaible: StatsEleve | null;
  /** Pourcentage d'élèves à 10/20 ou plus (0–100). */
  tauxReussite: number | null;
  repartition: { label: string; min: number; max: number; effectif: number }[];
  /** Élèves sous la moyenne, du plus faible au plus fort. */
  sousLaMoyenne: StatsEleve[];
}

const arrondir = (n: number) => Math.round(n * 100) / 100;

function mediane(valeurs: number[]): number {
  const t = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 === 1 ? t[m] : (t[m - 1] + t[m]) / 2;
}

export function statistiquesClasse(eleves: EleveMoyenne[]): StatsClasse {
  const avecMoyenne: StatsEleve[] = eleves
    .filter((e): e is EleveMoyenne & { moyenne: number } => e.moyenne !== null)
    .map((e) => ({ eleveId: e.eleveId, nom: e.nom, prenom: e.prenom, moyenne: e.moyenne }));

  const repartition = TRANCHES.map((t) => ({ ...t, effectif: 0 }));
  for (const e of avecMoyenne) {
    const tranche = repartition.find(
      (t) => e.moyenne >= t.min && (e.moyenne < t.max || (t.max === 20 && e.moyenne <= 20))
    );
    if (tranche) tranche.effectif += 1;
  }

  if (avecMoyenne.length === 0) {
    return {
      effectifNote: 0,
      moyenneClasse: null,
      mediane: null,
      meilleure: null,
      plusFaible: null,
      tauxReussite: null,
      repartition,
      sousLaMoyenne: [],
    };
  }

  const valeurs = avecMoyenne.map((e) => e.moyenne);
  const parMoyenne = [...avecMoyenne].sort((a, b) => b.moyenne - a.moyenne);
  const reussis = avecMoyenne.filter((e) => e.moyenne >= SEUIL_REUSSITE).length;

  return {
    effectifNote: avecMoyenne.length,
    moyenneClasse: arrondir(valeurs.reduce((s, v) => s + v, 0) / valeurs.length),
    mediane: arrondir(mediane(valeurs)),
    meilleure: parMoyenne[0],
    plusFaible: parMoyenne[parMoyenne.length - 1],
    tauxReussite: Math.round((reussis / avecMoyenne.length) * 100),
    repartition,
    sousLaMoyenne: parMoyenne
      .filter((e) => e.moyenne < SEUIL_REUSSITE)
      .reverse(),
  };
}

export interface StatsDevoir {
  nbNotes: number;
  nbAbsents: number;
  /** Moyenne des présents, ramenée sur 20 ; null s'il n'y a aucune note. */
  moyenneSur20: number | null;
  /** Pourcentage de présents ayant au moins la moitié du barème. */
  tauxReussite: number | null;
}

/**
 * Statistiques d'un devoir sur les notes de ses élèves. Les absents sont
 * comptés à part, les notes écartées ignorées ; bonus/malus pris en compte.
 */
export function statistiquesDevoir(notes: NoteCalcul[]): StatsDevoir {
  const valables = notes.filter((n) => !n.ecartee);
  const presents = valables.filter((n) => !n.absent);
  const nbAbsents = valables.length - presents.length;

  if (presents.length === 0) {
    return { nbNotes: 0, nbAbsents, moyenneSur20: null, tauxReussite: null };
  }

  const sur20 = presents.map((n) => (valeurRetenue(n) / BAREME_MAX[n.type]) * 20);
  const reussis = sur20.filter((v) => v >= SEUIL_REUSSITE).length;

  return {
    nbNotes: presents.length,
    nbAbsents,
    moyenneSur20: arrondir(sur20.reduce((s, v) => s + v, 0) / sur20.length),
    tauxReussite: Math.round((reussis / presents.length) * 100),
  };
}
