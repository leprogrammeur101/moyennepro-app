import { TypeDevoir } from "./devoir.constantes";

export interface DevoirSource {
  id: string;
  nom: string;
  type: TypeDevoir;
  /** Groupe « meilleure note » d'origine (null = aucun). */
  groupeMeilleure: string | null;
}

export interface DevoirExistant {
  nom: string;
  type: TypeDevoir;
}

export interface DevoirACreer {
  sourceId: string;
  nom: string;
  type: TypeDevoir;
  /** Clé du groupe d'origine à recréer (null = pas de groupe). */
  groupeCle: string | null;
}

export interface PlanCopie {
  aCreer: DevoirACreer[];
  /** Noms des devoirs ignorés car déjà présents dans le trimestre cible. */
  ignores: string[];
}

const normaliser = (nom: string) => nom.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Prépare la copie de devoirs d'un trimestre vers un autre :
 * - un devoir déjà présent dans la cible (même nom et même type) est ignoré ;
 * - un groupe « meilleure note » n'est recréé que si au moins deux de ses
 *   devoirs sont réellement copiés.
 */
export function planifierCopie(
  sources: DevoirSource[],
  existants: DevoirExistant[]
): PlanCopie {
  const deja = new Set(existants.map((e) => `${e.type}|${normaliser(e.nom)}`));
  const aCreer: DevoirACreer[] = [];
  const ignores: string[] = [];

  for (const s of sources) {
    const cle = `${s.type}|${normaliser(s.nom)}`;
    if (deja.has(cle)) {
      ignores.push(s.nom);
      continue;
    }
    deja.add(cle); // évite aussi les doublons dans la sélection elle-même
    aCreer.push({
      sourceId: s.id,
      nom: s.nom.trim(),
      type: s.type,
      groupeCle: s.groupeMeilleure,
    });
  }

  const effectifParGroupe = new Map<string, number>();
  for (const d of aCreer) {
    if (d.groupeCle) {
      effectifParGroupe.set(d.groupeCle, (effectifParGroupe.get(d.groupeCle) ?? 0) + 1);
    }
  }
  for (const d of aCreer) {
    if (d.groupeCle && (effectifParGroupe.get(d.groupeCle) ?? 0) < 2) d.groupeCle = null;
  }

  return { aCreer, ignores };
}
