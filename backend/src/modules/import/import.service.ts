import { AppDataSource } from "../../data-source";
import { Eleve } from "../../entities/Eleve";
import { Classe } from "../../entities/Classe";
import {
  creerClasse,
  obtenirClasse,
  DonneesClasse,
} from "../classes/classes.service";
import { normaliserMatricule } from "../classes/eleves.service";
import { extraireEleves } from "../import/excel-import.service";
import { verifierLimiteClasses } from "../abonnements/abonnements.service";

export type ModeImport = "fusion" | "remplacer";

export interface ResultatImport {
  classe: Classe;
  nombreElevesImportes: number;
  /** Élèves déjà présents reconnus et conservés (notes intactes) */
  nombreConserves: number;
  /** Nouveaux élèves ajoutés depuis le fichier */
  nombreAjoutes: number;
  /** Élèves absents du fichier et donc retirés */
  nombreSupprimes: number;
}

export type CibleImport =
  | { classeId: string }
  | { donneesClasse: DonneesClasse };

function normaliserCleNom(nom: string, prenom: string): string {
  const n = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  return `${n(nom)}|${n(prenom)}`;
}

export async function importerDepuisExcel(
  enseignantId: string,
  buffer: Buffer,
  colonneNom: string,
  colonnePrenom: string,
  cible: CibleImport,
  colonneMatricule?: string | null,
  mode: ModeImport = "fusion"
): Promise<ResultatImport> {
  if (!("classeId" in cible)) {
    await verifierLimiteClasses(enseignantId);
  }

  const classe =
    "classeId" in cible
      ? await obtenirClasse(enseignantId, cible.classeId)
      : await creerClasse(enseignantId, cible.donneesClasse);

  const elevesExtraits = await extraireEleves(
    buffer,
    colonneNom,
    colonnePrenom,
    colonneMatricule
  );
  if (elevesExtraits.length === 0) {
    throw new Error(
      "Aucun élève trouvé dans le fichier avec les colonnes sélectionnées."
    );
  }

  const repo = AppDataSource.getRepository(Eleve);
  const existants = await repo.find({ where: { classe: { id: classe.id } } });

  // ——— Mode remplacer : tout effacer puis tout réinsérer ———————————————
  if (mode === "remplacer") {
    if (existants.length > 0) {
      await repo.remove(existants);
    }

    const vusDansFichier = new Set<string>();
    const elevesNormalises: {
      nom: string;
      prenom: string;
      matricule?: string;
    }[] = [];

    for (let i = 0; i < elevesExtraits.length; i++) {
      const e = elevesExtraits[i];
      let matricule: string | undefined;
      try {
        matricule = normaliserMatricule(e.matricule);
      } catch {
        throw new Error(
          `Ligne ${i + 1} (${e.nom} ${e.prenom}) : matricule invalide « ${e.matricule} ». Format attendu : 8 chiffres + 1 lettre (ex. 12345678A).`
        );
      }
      if (matricule) {
        if (vusDansFichier.has(matricule)) {
          throw new Error(
            `Matricule en double dans le fichier : « ${matricule} ».`
          );
        }
        vusDansFichier.add(matricule);
      }
      elevesNormalises.push({
        nom: e.nom,
        prenom: e.prenom,
        matricule,
      });
    }

    const eleves = elevesNormalises.map((e) =>
      repo.create({
        nom: e.nom,
        prenom: e.prenom,
        matricule: e.matricule,
        classe,
      })
    );
    await repo.save(eleves);

    return {
      classe,
      nombreElevesImportes: eleves.length,
      nombreConserves: 0,
      nombreAjoutes: eleves.length,
      nombreSupprimes: existants.length,
    };
  }

  // ——— Mode fusion (défaut) : apparier, conserver notes, sync liste ————

  // Index des élèves déjà en classe
  const parMatricule = new Map<string, Eleve>();
  const parNomPrenom = new Map<string, Eleve>();
  for (const e of existants) {
    if (e.matricule) parMatricule.set(e.matricule, e);
    parNomPrenom.set(normaliserCleNom(e.nom, e.prenom), e);
  }

  const vusDansFichier = new Set<string>(); // matricules du fichier
  const clesNomVues = new Set<string>();
  const elevesReconnus = new Set<string>(); // ids des existants matchés
  const aAjouter: { nom: string; prenom: string; matricule?: string }[] = [];
  const aMettreAJour: Eleve[] = [];

  for (let i = 0; i < elevesExtraits.length; i++) {
    const e = elevesExtraits[i];
    let matricule: string | undefined;
    try {
      matricule = normaliserMatricule(e.matricule);
    } catch {
      throw new Error(
        `Ligne ${i + 1} (${e.nom} ${e.prenom}) : matricule invalide « ${e.matricule} ». Format attendu : 8 chiffres + 1 lettre (ex. 12345678A).`
      );
    }

    if (matricule) {
      if (vusDansFichier.has(matricule)) {
        throw new Error(
          `Matricule en double dans le fichier : « ${matricule} ».`
        );
      }
      vusDansFichier.add(matricule);
    }

    const cleNom = normaliserCleNom(e.nom, e.prenom);
    if (clesNomVues.has(cleNom) && !matricule) {
      // Doublon purement nominatif dans le fichier sans matricule pour départager
      throw new Error(
        `Élève en double dans le fichier : « ${e.nom} ${e.prenom} ».`
      );
    }
    clesNomVues.add(cleNom);

    // 1) Match par matricule si disponible
    let existant: Eleve | undefined;
    if (matricule && parMatricule.has(matricule)) {
      existant = parMatricule.get(matricule);
    }
    // 2) Sinon match par nom + prénom
    if (!existant && parNomPrenom.has(cleNom)) {
      existant = parNomPrenom.get(cleNom);
    }

    if (existant) {
      elevesReconnus.add(existant.id);
      // Met à jour le matricule s'il manquait et que le fichier en fournit un
      if (matricule && !existant.matricule) {
        existant.matricule = matricule;
        aMettreAJour.push(existant);
      }
      // Met à jour l'orthographe nom/prénom si légère différence de casse/accents
      // (on garde l'id → les notes restent liées)
      if (existant.nom !== e.nom || existant.prenom !== e.prenom) {
        existant.nom = e.nom;
        existant.prenom = e.prenom;
        if (!aMettreAJour.includes(existant)) aMettreAJour.push(existant);
      }
    } else {
      aAjouter.push({ nom: e.nom, prenom: e.prenom, matricule });
    }
  }

  // Élèves en base absents du fichier → à supprimer (et leurs notes via CASCADE)
  const aSupprimer = existants.filter((e) => !elevesReconnus.has(e.id));

  if (aMettreAJour.length > 0) {
    await repo.save(aMettreAJour);
  }
  if (aSupprimer.length > 0) {
    await repo.remove(aSupprimer);
  }
  if (aAjouter.length > 0) {
    const nouveaux = aAjouter.map((e) =>
      repo.create({
        nom: e.nom,
        prenom: e.prenom,
        matricule: e.matricule,
        classe,
      })
    );
    await repo.save(nouveaux);
  }

  return {
    classe,
    nombreElevesImportes: elevesExtraits.length,
    nombreConserves: elevesReconnus.size,
    nombreAjoutes: aAjouter.length,
    nombreSupprimes: aSupprimer.length,
  };
}
