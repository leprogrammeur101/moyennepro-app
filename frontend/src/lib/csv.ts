/**
 * Neutralise les valeurs qui seraient interprétées comme des formules par
 * Excel / LibreOffice à l'ouverture d'un CSV (injection CSV).
 */
export function neutraliserFormule(valeur: string): string {
  return /^[=+\-@\t\r]/.test(valeur) ? `'${valeur}` : valeur;
}

/**
 * Échappe une valeur pour un CSV séparé par `;` :
 * - `;` est le séparateur du fichier et doit être protégé comme `"` ;
 * - les guillemets sont doublés ;
 * - les formules sont neutralisées.
 */
export function echapperCsv(valeur: string): string {
  const securisee = neutraliserFormule(valeur);
  if (/[";,\n\r]/.test(securisee)) {
    return `"${securisee.replace(/"/g, '""')}"`;
  }
  return securisee;
}
