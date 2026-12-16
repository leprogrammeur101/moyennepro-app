import { EtatNote } from "./calcul";

/** Nombre au format français (virgule décimale). */
export function nombreFr(n: number): string {
  return String(n).replace(".", ",");
}

/** Bonus/malus en texte ASCII sûr pour le PDF (« +1 », « -0,5 »). */
export function ajustementFr(n: number): string {
  return `${n > 0 ? "+" : "-"}${nombreFr(Math.abs(n))}`;
}

export interface CelluleFiche {
  valeur: number | null;
  absent: boolean;
  ajustement: number;
  motif: string | null;
  valeurRetenue: number | null;
  etat: EtatNote;
}

/** Texte de la colonne « Observation » de la fiche (ASCII + lettres accentuées usuelles). */
export function observationNote(c: CelluleFiche | undefined, baremeMax: number): string {
  if (!c) return "";
  if (c.etat === "ecartee") return "Note écartée du calcul";
  if (c.absent) return "Absent";
  const morceaux: string[] = [];
  if (c.ajustement !== 0) {
    const nature = c.ajustement > 0 ? "Bonus" : "Malus";
    let texte = `${nature} ${ajustementFr(c.ajustement)}`;
    if (c.valeurRetenue !== null && c.valeurRetenue !== c.valeur) {
      texte += ` (retenue : ${nombreFr(c.valeurRetenue)}/${baremeMax})`;
    }
    if (c.motif) texte += ` - ${c.motif}`;
    morceaux.push(texte);
  }
  if (c.etat === "non_retenue") morceaux.push("Non retenue (meilleure note gardée)");
  if (c.etat === "retenue") morceaux.push("Meilleure note retenue");
  return morceaux.join(" ; ");
}

/** Texte de la note : « 12/20 », « Abs. » ou « - ». */
export function texteNote(c: CelluleFiche | undefined, baremeMax: number): string {
  if (!c) return "-";
  if (c.absent) return "Abs.";
  return c.valeur === null ? "-" : `${nombreFr(c.valeur)}/${baremeMax}`;
}

/** Rang lisible : « 3e / 45 », « 2e ex / 45 » ou null si non disponible. */
export function texteRang(rang: number | null, exaequo: boolean, effectif: number): string | null {
  if (rang === null) return null;
  const suffixe = rang === 1 ? "er" : "e";
  return `${rang}${suffixe}${exaequo ? " ex" : ""} / ${effectif}`;
}
