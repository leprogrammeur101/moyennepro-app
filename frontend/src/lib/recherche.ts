/** Minuscules, sans accents : « Édouard » et « edouard » se valent. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Recherche d'un élève : chaque mot tapé doit se retrouver dans le nom, le
 * prénom ou le matricule, dans n'importe quel ordre (« aya kouassi » trouve
 * « KOUASSI Aya »). Une recherche vide correspond à tout le monde.
 */
export function correspondRecherche(
  eleve: { nom: string; prenom: string; matricule?: string | null },
  recherche: string
): boolean {
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return true;
  const texte = normaliser(`${eleve.nom} ${eleve.prenom} ${eleve.matricule ?? ""}`);
  return mots.every((mot) => texte.includes(mot));
}
