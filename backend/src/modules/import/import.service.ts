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

function normaliserTexte(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normaliserCleNom(nom: string, prenom: string): string {
  return `${normaliserTexte(nom)}|${normaliserTexte(prenom)}`;
}

interface LigneFichier {
  index: number; // 1-based pour les messages
  nom: string;
  prenom: string;
  matricule?: string;
  cleNom: string;
}

function preparerLignesFichier(
  elevesExtraits: { nom: string; prenom: string; matricule?: string }[]
): LigneFichier[] {
  const vusMatricules = new Map<string, number>(); // matricule → index ligne
  const lignes: LigneFichier[] = [];

  for (let i = 0; i < elevesExtraits.length; i++) {
    const e = elevesExtraits[i];
    const index = i + 1;
    let matricule: string | undefined;
    try {
      matricule = normaliserMatricule(e.matricule);
    } catch {
      throw new Error(
        `Ligne ${index} (${e.nom} ${e.prenom}) : matricule invalide « ${e.matricule} ». Format attendu : 8 chiffres + 1 lettre (ex. 12345678A).`
      );
    }

    if (matricule) {
      const premiere = vusMatricules.get(matricule);
      if (premiere !== undefined) {
        throw new Error(
          `Matricule en double dans le fichier : « ${matricule} » (lignes ${premiere} et ${index}).`
        );
      }
      vusMatricules.set(matricule, index);
    }

    lignes.push({
      index,
      nom: e.nom,
      prenom: e.prenom,
      matricule,
      cleNom: normaliserCleNom(e.nom, e.prenom),
    });
  }

  return lignes;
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

  const lignes = preparerLignesFichier(elevesExtraits);
  const repo = AppDataSource.getRepository(Eleve);
  const existants = await repo.find({
    where: { classe: { id: classe.id } },
    order: { nom: "ASC", prenom: "ASC" },
  });

  // ——— Mode remplacer ————————————————————————————————————————————————
  if (mode === "remplacer") {
    if (existants.length > 0) {
      await repo.remove(existants);
    }

    // Homonymes autorisés : ce sont des personnes distinctes
    const eleves = lignes.map((l) =>
      repo.create({
        nom: l.nom,
        prenom: l.prenom,
        matricule: l.matricule,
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

  // ——— Mode fusion : appariement tolérant aux homonymes ————————————————

  // Index par matricule (unique) et par nom+prénom (liste ordonnée)
  const parMatricule = new Map<string, Eleve>();
  const parNomPrenom = new Map<string, Eleve[]>();
  for (const e of existants) {
    if (e.matricule) parMatricule.set(e.matricule, e);
    const cle = normaliserCleNom(e.nom, e.prenom);
    const liste = parNomPrenom.get(cle) ?? [];
    liste.push(e);
    parNomPrenom.set(cle, liste);
  }

  // File d'attente par clé de nom : candidats pas encore appariés
  // (copie mutable pour pouvoir « consommer » un candidat à la fois)
  const fileHomonymes = new Map<string, Eleve[]>();
  for (const [cle, liste] of parNomPrenom) {
    fileHomonymes.set(cle, [...liste]);
  }

  const elevesReconnus = new Set<string>();
  const aMettreAJour: Eleve[] = [];
  const aAjouter: { nom: string; prenom: string; matricule?: string }[] = [];

  for (const ligne of lignes) {
    let existant: Eleve | undefined;

    // 1) Match prioritaire par matricule
    if (ligne.matricule) {
      existant = parMatricule.get(ligne.matricule);
      if (existant) {
        // Retirer de la file d'homonymes pour ne pas le réutiliser
        const file = fileHomonymes.get(normaliserCleNom(existant.nom, existant.prenom));
        if (file) {
          const idx = file.findIndex((x) => x.id === existant!.id);
          if (idx >= 0) file.splice(idx, 1);
        }
      }
    }

    // 2) Sinon, prendre le prochain homonyme disponible (ordre stable)
    //    → permet de conserver les notes même avec 2 « Koné Fanta »
    if (!existant) {
      const file = fileHomonymes.get(ligne.cleNom);
      if (file && file.length > 0) {
        // Si la ligne a un matricule et qu'un candidat en file en a un différent,
        // on saute ceux déjà « réservés » par un autre matricule…
        // Ici on prend simplement le premier non encore reconnu.
        const idx = file.findIndex((c) => !elevesReconnus.has(c.id));
        if (idx >= 0) {
          existant = file[idx];
          file.splice(idx, 1);
        }
      }
    }

    if (existant) {
      elevesReconnus.add(existant.id);

      let modifie = false;
      // Complète le matricule s'il manquait
      if (ligne.matricule && !existant.matricule) {
        // Vérifie qu'aucun autre élève n'a déjà ce matricule
        const conflit = parMatricule.get(ligne.matricule);
        if (conflit && conflit.id !== existant.id) {
          throw new Error(
            `Le matricule « ${ligne.matricule} » (ligne ${ligne.index}, ${ligne.nom} ${ligne.prenom}) est déjà attribué à « ${conflit.nom} ${conflit.prenom} ».`
          );
        }
        existant.matricule = ligne.matricule;
        parMatricule.set(ligne.matricule, existant);
        modifie = true;
      }
      // Aligne l'orthographe affichée (casse / accents) sans changer l'id
      if (existant.nom !== ligne.nom || existant.prenom !== ligne.prenom) {
        existant.nom = ligne.nom;
        existant.prenom = ligne.prenom;
        modifie = true;
      }
      if (modifie) aMettreAJour.push(existant);
    } else {
      // Nouvel élève — y compris homonyme supplémentaire
      if (ligne.matricule && parMatricule.has(ligne.matricule)) {
        // Matricule déjà pris par un élève non consommé (ne devrait pas arriver)
        const autre = parMatricule.get(ligne.matricule)!;
        throw new Error(
          `Le matricule « ${ligne.matricule} » (ligne ${ligne.index}) est déjà utilisé par « ${autre.nom} ${autre.prenom} ».`
        );
      }
      aAjouter.push({
        nom: ligne.nom,
        prenom: ligne.prenom,
        matricule: ligne.matricule,
      });
    }
  }

  // Élèves en base non appariés → absents du fichier → suppression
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
    nombreElevesImportes: lignes.length,
    nombreConserves: elevesReconnus.size,
    nombreAjoutes: aAjouter.length,
    nombreSupprimes: aSupprimer.length,
  };
}
