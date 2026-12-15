import ExcelJS from "exceljs";

export interface LignePreview {
  ligne: number;
  valeurs: Record<string, string>;
}

export interface ResultatDetectionColonnes {
  colonneNom: string | null;
  colonnePrenom: string | null;
  /** true si une seule colonne contient nom + prénom combinés */
  colonneCombinee: boolean;
  colonneMatricule: string | null;
  apercu: LignePreview[];
  colonnesDisponibles: string[];
  /** Index 1-based de la ligne d'en-têtes détectée */
  ligneEntetes: number;
}

/** En-têtes considérés comme « nom seul » */
const MOTS_CLES_NOM = [
  "nom",
  "nom eleve",
  "nom de l'eleve",
  "nom de l eleve",
  "noms",
];

/** En-têtes considérés comme « prénom seul » */
const MOTS_CLES_PRENOM = [
  "prenom",
  "prenoms",
  "prenom(s)",
  "prenom eleve",
  "prenoms eleve",
];

/**
 * En-têtes d'une colonne combinée nom + prénom(s).
 * Priorité haute : si trouvé, on n'exige plus deux colonnes séparées.
 */
const MOTS_CLES_COMBINE = [
  "nom et prenoms",
  "nom et prenom",
  "nom & prenoms",
  "nom & prenom",
  "nom prenoms",
  "nom prenom",
  "noms et prenoms",
  "noms et prenom",
  "nom/prenom",
  "nom/prenoms",
  "nom, prenom",
  "nom, prenoms",
  "eleve",
  "eleves",
  "nom complet",
  "identite",
];

const MOTS_CLES_MATRICULE = [
  "matricule",
  "mat",
  "n° matricule",
  "no matricule",
  "numero matricule",
  "numéro matricule",
  "numero",
  "numéro",
  "id eleve",
  "identifiant",
  "code interne",
  "code",
];

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Correspondance exacte ou « contient » un mot-clé (après normalisation). */
function correspond(enTete: string, motsCles: string[]): boolean {
  const n = normaliser(enTete);
  if (!n) return false;
  return motsCles.some((mot) => n === mot || n.includes(mot));
}

async function chargerPremiereFeuille(
  buffer: Buffer
): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const feuille = workbook.worksheets[0];
  if (!feuille) {
    throw new Error("Le fichier Excel ne contient aucune feuille exploitable.");
  }
  return feuille;
}

function valeurCellule(cell: ExcelJS.Cell): string {
  const valeur = cell.value;
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "object" && "richText" in (valeur as any)) {
    return (valeur as any).richText.map((r: any) => r.text).join("").trim();
  }
  if (typeof valeur === "object" && "text" in (valeur as any)) {
    return String((valeur as any).text ?? "").trim();
  }
  if (typeof valeur === "object" && "result" in (valeur as any)) {
    return String((valeur as any).result ?? "").trim();
  }
  return String(valeur).trim();
}

/**
 * Score une ligne comme candidate d'en-têtes :
 * - plusieurs cellules non vides
 * - présence de mots-clés nom/prénom/matricule
 * - peu de valeurs purement numériques
 */
function scoreLigneEntetes(valeurs: string[]): number {
  const nonVides = valeurs.filter((v) => v.length > 0);
  if (nonVides.length < 2) return 0;

  let score = nonVides.length;

  for (const v of nonVides) {
    if (correspond(v, MOTS_CLES_COMBINE)) score += 8;
    else if (correspond(v, MOTS_CLES_NOM)) score += 5;
    else if (correspond(v, MOTS_CLES_PRENOM)) score += 5;
    else if (correspond(v, MOTS_CLES_MATRICULE)) score += 3;
    // Pénalise les lignes de titres / métadonnées
    const n = normaliser(v);
    if (
      n.includes("recueil") ||
      n.includes("moyenne") ||
      n.startsWith("classe") ||
      n.startsWith("periode") ||
      n.startsWith("période") ||
      n.startsWith("annee") ||
      n.startsWith("année")
    ) {
      score -= 4;
    }
    // Ligne de données purement numériques → peu probable d'être un en-tête
    if (/^\d+([.,]\d+)?$/.test(v.replace(/\s/g, ""))) {
      score -= 2;
    }
  }

  return score;
}

/**
 * Parcourt les ~15 premières lignes pour trouver la meilleure ligne d'en-têtes.
 * Retourne l'index 1-based et les libellés de colonnes (ordre des cellules).
 */
function detecterLigneEntetes(
  feuille: ExcelJS.Worksheet
): { ligne: number; enTetes: string[] } {
  const maxScan = Math.min(feuille.rowCount || 1, 20);
  let meilleurScore = -1;
  let meilleureLigne = 1;
  let meilleursEntetes: string[] = [];

  for (let r = 1; r <= maxScan; r++) {
    const row = feuille.getRow(r);
    const cellules: string[] = [];
    // Parcourt un nombre raisonnable de colonnes
    const maxCol = Math.max(row.cellCount || 0, 15);
    for (let c = 1; c <= maxCol; c++) {
      cellules.push(valeurCellule(row.getCell(c)));
    }
    // Retire les colonnes vides en fin de ligne pour le scoring,
    // mais on garde les positions pour l'indexation ultérieure.
    const score = scoreLigneEntetes(cellules);
    if (score > meilleurScore) {
      meilleurScore = score;
      meilleureLigne = r;
      // Construit les en-têtes : libellé non vide, sinon « Colonne N »
      meilleursEntetes = cellules.map((v, i) =>
        v ? v : `Colonne ${i + 1}`
      );
      // Coupe les colonnes vides en queue
      while (
        meilleursEntetes.length > 0 &&
        /^Colonne \d+$/.test(meilleursEntetes[meilleursEntetes.length - 1])
      ) {
        meilleursEntetes.pop();
      }
    }
  }

  if (meilleursEntetes.length === 0) {
    // Fallback : première ligne non vide
    const row = feuille.getRow(1);
    const cellules: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cellules[colNumber - 1] = valeurCellule(cell) || `Colonne ${colNumber}`;
    });
    return {
      ligne: 1,
      enTetes: cellules.filter(Boolean),
    };
  }

  return { ligne: meilleureLigne, enTetes: meilleursEntetes };
}

/**
 * Découpe une valeur « Nom Prénom(s) » en { nom, prenom }.
 * Convention ivoirienne courante : le NOM de famille est le premier mot
 * (souvent en majuscules), le reste constitue le(s) prénom(s).
 */
export function decouperNomPrenom(valeur: string): {
  nom: string;
  prenom: string;
} {
  const v = valeur.replace(/\s+/g, " ").trim();
  if (!v) return { nom: "", prenom: "" };

  // Séparateurs explicites
  for (const sep of ["/", ",", " - ", " – "]) {
    if (v.includes(sep)) {
      const [a, ...rest] = v.split(sep).map((s) => s.trim());
      return { nom: a || "", prenom: rest.join(" ").trim() };
    }
  }

  const parties = v.split(" ").filter(Boolean);
  if (parties.length === 1) {
    return { nom: parties[0], prenom: "" };
  }

  // Si le premier mot est entièrement en majuscules et le suivant non,
  // on prend le premier comme nom.
  if (
    parties[0] === parties[0].toUpperCase() &&
    parties[0].length > 1 &&
    parties[1] !== parties[1].toUpperCase()
  ) {
    return {
      nom: parties[0],
      prenom: parties.slice(1).join(" "),
    };
  }

  // Défaut : premier mot = nom, reste = prénom(s)
  return {
    nom: parties[0],
    prenom: parties.slice(1).join(" "),
  };
}

export async function detecterColonnes(
  buffer: Buffer
): Promise<ResultatDetectionColonnes> {
  const feuille = await chargerPremiereFeuille(buffer);
  const { ligne: ligneEntetes, enTetes } = detecterLigneEntetes(feuille);

  // Déduplique les libellés pour les clés d'aperçu (rare mais possible)
  const colonnesDisponibles = enTetes.map((h, i) => {
    const occurrences = enTetes.slice(0, i).filter((x) => x === h).length;
    return occurrences > 0 ? `${h} (${occurrences + 1})` : h;
  });

  // Détection combinée en priorité
  const indexCombine = enTetes.findIndex((col) =>
    correspond(col, MOTS_CLES_COMBINE)
  );
  const colonneCombinee = indexCombine >= 0;

  let colonneNom: string | null = null;
  let colonnePrenom: string | null = null;

  if (colonneCombinee) {
    // Une seule colonne pour nom + prénom : on la mappe sur « nom »
    // et on laisse prenom = même colonne (le frontend / l'extraction
    // sauront découper).
    colonneNom = colonnesDisponibles[indexCombine];
    colonnePrenom = colonnesDisponibles[indexCombine];
  } else {
    const indexNom = enTetes.findIndex((col) => correspond(col, MOTS_CLES_NOM));
    const indexPrenom = enTetes.findIndex((col) =>
      correspond(col, MOTS_CLES_PRENOM)
    );
    colonneNom = indexNom >= 0 ? colonnesDisponibles[indexNom] : null;
    colonnePrenom = indexPrenom >= 0 ? colonnesDisponibles[indexPrenom] : null;
  }

  const indexMatricule = enTetes.findIndex((col) =>
    correspond(col, MOTS_CLES_MATRICULE)
  );
  const colonneMatricule =
    indexMatricule >= 0 ? colonnesDisponibles[indexMatricule] : null;

  // Aperçu : quelques lignes de données après l'en-tête
  const apercu: LignePreview[] = [];
  const debut = ligneEntetes + 1;
  const fin = Math.min(feuille.rowCount || debut, debut + 5);
  for (let numeroLigne = debut; numeroLigne <= fin; numeroLigne++) {
    const row = feuille.getRow(numeroLigne);
    const valeurs: Record<string, string> = {};
    colonnesDisponibles.forEach((col, index) => {
      valeurs[col] = valeurCellule(row.getCell(index + 1));
    });
    // Ignore les lignes totalement vides dans l'aperçu
    if (Object.values(valeurs).every((v) => !v)) continue;
    apercu.push({ ligne: numeroLigne - ligneEntetes, valeurs });
  }

  return {
    colonneNom,
    colonnePrenom,
    colonneCombinee,
    colonneMatricule,
    apercu,
    colonnesDisponibles,
    ligneEntetes,
  };
}

export async function extraireEleves(
  buffer: Buffer,
  colonneNom: string,
  colonnePrenom: string,
  colonneMatricule?: string | null
): Promise<{ nom: string; prenom: string; matricule?: string }[]> {
  const feuille = await chargerPremiereFeuille(buffer);
  const { ligne: ligneEntetes, enTetes } = detecterLigneEntetes(feuille);

  // Reconstruit les mêmes libellés que lors de la détection
  const colonnesDisponibles = enTetes.map((h, i) => {
    const occurrences = enTetes.slice(0, i).filter((x) => x === h).length;
    return occurrences > 0 ? `${h} (${occurrences + 1})` : h;
  });

  const indexNom = colonnesDisponibles.indexOf(colonneNom);
  const indexPrenom = colonnesDisponibles.indexOf(colonnePrenom);
  if (indexNom === -1) {
    throw new Error("Colonne Nom introuvable dans le fichier.");
  }
  // prenom peut être la même colonne (mode combiné)
  if (indexPrenom === -1) {
    throw new Error("Colonne Prénom introuvable dans le fichier.");
  }

  const modeCombine = indexNom === indexPrenom;

  const indexMatricule =
    colonneMatricule && colonneMatricule.trim()
      ? colonnesDisponibles.indexOf(colonneMatricule)
      : -1;

  const eleves: { nom: string; prenom: string; matricule?: string }[] = [];

  feuille.eachRow({ includeEmpty: false }, (row, numeroLigne) => {
    if (numeroLigne <= ligneEntetes) return;

    let nom: string;
    let prenom: string;

    if (modeCombine) {
      const brut = valeurCellule(row.getCell(indexNom + 1));
      if (!brut) return;
      // Ignore les lignes de totaux / sous-titres
      const n = normaliser(brut);
      if (
        n.startsWith("total") ||
        n.startsWith("moyenne") ||
        n === "nom et prenoms" ||
        n === "nom et prenom"
      ) {
        return;
      }
      ({ nom, prenom } = decouperNomPrenom(brut));
    } else {
      nom = valeurCellule(row.getCell(indexNom + 1));
      prenom = valeurCellule(row.getCell(indexPrenom + 1));
    }

    if (nom === "" && prenom === "") return;

    let matricule: string | undefined;
    if (indexMatricule >= 0) {
      const m = valeurCellule(row.getCell(indexMatricule + 1));
      if (m) matricule = m;
    }

    eleves.push({ nom, prenom, matricule });
  });

  return eleves;
}
