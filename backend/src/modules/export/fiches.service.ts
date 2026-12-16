import { AppDataSource } from "../../data-source";
import { Periode } from "../../entities/Periode";
import { Enseignant } from "../../entities/Enseignant";
import { obtenirClasse } from "../classes/classes.service";
import { obtenirFeuille } from "../notes/notes.service";
import { listerAppreciationsClasse } from "../classes/appreciations.service";
import { statistiquesClasse } from "../../lib/statistiques";
import { rendrePdfFiches } from "../../lib/pdf-fiches";

/**
 * Génère les fiches de notes d'une classe pour une période : une page par élève
 * (ou une seule fiche si `eleveId` est fourni). Les chiffres viennent du même
 * calcul que la feuille de notes (bonus/malus, meilleure note, notes écartées).
 */
export async function genererPdfFiches(
  enseignantId: string,
  classeId: string,
  periodeId: string,
  eleveId?: string
): Promise<Buffer> {
  const classe = await obtenirClasse(enseignantId, classeId);

  const periode = await AppDataSource.getRepository(Periode).findOne({
    where: { id: periodeId },
  });
  if (!periode) throw new Error("Période introuvable.");

  const enseignant = await AppDataSource.getRepository(Enseignant).findOne({
    where: { id: enseignantId },
  });

  const feuille = await obtenirFeuille(enseignantId, classeId, periodeId);
  const appreciations = await listerAppreciationsClasse(classeId, periodeId);
  const stats = statistiquesClasse(
    feuille.lignes.map((l) => ({
      eleveId: l.eleveId,
      nom: l.nom,
      prenom: l.prenom,
      moyenne: l.moyenne,
    }))
  );

  const lignes = eleveId ? feuille.lignes.filter((l) => l.eleveId === eleveId) : feuille.lignes;
  if (lignes.length === 0) {
    throw new Error(
      eleveId ? "Élève introuvable dans cette classe." : "Cette classe n'a pas d'élèves."
    );
  }

  return rendrePdfFiches({
    classeNom: classe.nom,
    niveau: classe.niveau,
    periodeNom: periode.nom,
    anneeScolaire: periode.annee_scolaire,
    matiere: enseignant?.matiere?.nom ?? null,
    enseignantNom: enseignant ? `${enseignant.prenom} ${enseignant.nom}` : null,
    devoirs: feuille.devoirs,
    lignes,
    effectifClasse: feuille.lignes.length,
    completude: feuille.completude,
    moyenneClasse: stats.moyenneClasse,
    appreciations,
  });
}
