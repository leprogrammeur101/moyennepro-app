import axios from "axios";
import {
  estCacheable,
  cleRequete,
  sauverReponse,
  lireReponse,
  viderCacheApi,
  signalerDonneesCache,
} from "./cacheApi";

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api",
  // Envoie le cookie HttpOnly (moyennepro_token) sur chaque requête cross-origin
  withCredentials: true,
});

api.interceptors.response.use(
  (reponse) => {
    // Garde une copie locale des lectures pour le mode hors-ligne
    if (estCacheable(reponse.config)) {
      sauverReponse(cleRequete(reponse.config), reponse.data).catch(() => {});
    }
    return reponse;
  },
  async (erreur) => {
    const config = erreur?.config;
    const status = erreur?.response?.status;

    // Réseau coupé ou serveur indisponible (502/503/504, ex. réveil du serveur) :
    // on répond avec la dernière copie locale de cette lecture, si elle existe.
    if (config && estCacheable(config) && (!erreur.response || [502, 503, 504].includes(status))) {
      const copie = await lireReponse(cleRequete(config)).catch(() => null);
      if (copie) {
        signalerDonneesCache(copie.at);
        return {
          data: copie.donnees,
          status: 200,
          statusText: "OK (copie locale)",
          headers: {},
          config,
          request: null,
          fromCache: true,
        };
      }
    }

    if (status === 401 && typeof window !== "undefined") {
      const pagesPubliques = [
        "/",
        "/login",
        "/inscription",
        "/mot-de-passe-oublie",
        "/reinitialiser-mot-de-passe",
      ];
      const estPagePublique = pagesPubliques.includes(window.location.pathname);

      localStorage.removeItem("enseignant");
      localStorage.removeItem("token");
      viderCacheApi();

      if (!estPagePublique) {
        window.location.href = "/login";
      }
      return new Promise(() => {});
    }
    return Promise.reject(erreur);
  }
);

export interface SessionAuth {
  enseignant: {
    id: string;
    nom: string;
    prenom: string;
    email: string;
    matiere: string | null;
  };
}

export interface Profil {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  matiere: string | null;
}

export async function obtenirProfil(): Promise<Profil> {
  const { data } = await api.get("/enseignant/profil");
  return data;
}

export async function definirMatiere(nom: string): Promise<{ matiere: string | null }> {
  const { data } = await api.put("/enseignant/matiere", { nom });
  return data;
}

export async function mettreAJourProfil(donnees: {
  nom?: string;
  prenom?: string;
  matiere?: string;
}): Promise<Profil> {
  const { data } = await api.put("/enseignant/profil", donnees);
  return data;
}

export async function listerMatieres(): Promise<string[]> {
  const { data } = await api.get("/matieres");
  return data.map((m: { nom: string }) => m.nom);
}

export async function inscrire(
  nom: string,
  prenom: string,
  email: string,
  mot_de_passe: string,
  matiere: string
): Promise<SessionAuth> {
  const { data } = await api.post("/auth/register", {
    nom,
    prenom,
    email,
    mot_de_passe,
    matiere,
  });
  return data;
}

export async function connecter(
  email: string,
  mot_de_passe: string
): Promise<SessionAuth> {
  const { data } = await api.post("/auth/login", { email, mot_de_passe });
  return data;
}

export async function connecterAvecGoogle(
  credential: string
): Promise<SessionAuth> {
  const { data } = await api.post("/auth/google", { credential });
  return data;
}

export async function deconnecterApi(): Promise<void> {
  try {
    await api.post("/auth/logout");
  } catch {
    // Ignorer
  }
}

export async function demanderReinitialisation(email: string): Promise<void> {
  await api.post("/auth/forgot-password", { email });
}

export async function reinitialiserMotDePasse(
  token: string,
  mot_de_passe: string
): Promise<void> {
  await api.post("/auth/reset-password", { token, mot_de_passe });
}

export interface Classe {
  id: string;
  nom: string;
  niveau: string;
  annee_scolaire: string;
}

export interface Eleve {
  id: string;
  nom: string;
  prenom: string;
  matricule?: string;
}

export async function listerClasses(): Promise<Classe[]> {
  const { data } = await api.get("/classes");
  return data;
}

export async function creerClasse(donnees: Omit<Classe, "id">): Promise<Classe> {
  const { data } = await api.post("/classes", donnees);
  return data;
}

export async function supprimerClasse(classeId: string): Promise<void> {
  await api.delete(`/classes/${classeId}`);
}

export async function listerEleves(classeId: string): Promise<Eleve[]> {
  const { data } = await api.get(`/classes/${classeId}/eleves`);
  return data;
}

export async function ajouterEleve(
  classeId: string,
  donnees: Omit<Eleve, "id">
): Promise<Eleve> {
  const { data } = await api.post(`/classes/${classeId}/eleves`, donnees);
  return data;
}

export async function modifierEleve(
  classeId: string,
  eleveId: string,
  donnees: Partial<Omit<Eleve, "id">>
): Promise<Eleve> {
  const { data } = await api.put(
    `/classes/${classeId}/eleves/${eleveId}`,
    donnees
  );
  return data;
}

export async function supprimerEleve(
  classeId: string,
  eleveId: string
): Promise<void> {
  await api.delete(`/classes/${classeId}/eleves/${eleveId}`);
}

export interface NoteEleveDetail {
  noteId: string | null;
  devoirId: string;
  devoirNom: string;
  type: string;
  date: string;
  baremeMax: number;
  coefficient: number;
  valeur: number | null;
  absent: boolean;
  ajustement: number;
  motif: string | null;
  etat: EtatNote | null;
  periodeId: string;
  periodeNom: string;
}

export interface FicheEleve {
  eleve: {
    id: string;
    nom: string;
    prenom: string;
    matricule?: string | null;
  };
  classeId: string;
  notes: NoteEleveDetail[];
  moyenne: number | null;
  /** Appréciation de l'enseignant pour la période demandée. */
  appreciation: string | null;
}

export async function obtenirFicheEleve(
  classeId: string,
  eleveId: string,
  periodeId?: string
): Promise<FicheEleve> {
  const { data } = await api.get(`/classes/${classeId}/eleves/${eleveId}`, {
    params: periodeId ? { periodeId } : undefined,
  });
  return data;
}

export type TypeDevoir = "INTERROGATION" | "DEVOIR";

export interface Periode {
  id: string;
  nom: string;
  annee_scolaire: string;
  date_debut: string;
  date_fin: string;
}

export interface Devoir {
  id: string;
  nom: string;
  type: TypeDevoir;
  date: string;
  periode: Periode;
}

export interface LigneSaisie {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule?: string | null;
  valeur: number | null;
  absent: boolean;
}

export interface GrilleSaisie {
  devoir: { id: string; nom: string; type: TypeDevoir; baremeMax: number };
  lignes: LigneSaisie[];
}

export async function listerPeriodes(anneeScolaire?: string): Promise<Periode[]> {
  const { data } = await api.get("/periodes", {
    params: anneeScolaire ? { annee_scolaire: anneeScolaire } : undefined,
  });
  return data;
}

export async function listerDevoirs(
  classeId: string,
  periodeId?: string
): Promise<Devoir[]> {
  const { data } = await api.get(`/classes/${classeId}/devoirs`, {
    params: periodeId ? { periodeId } : undefined,
  });
  return data;
}

export async function creerDevoir(
  classeId: string,
  donnees: { nom: string; type: TypeDevoir; periodeId: string; date: string }
): Promise<Devoir> {
  const { data } = await api.post(`/classes/${classeId}/devoirs`, donnees);
  return data;
}

export async function supprimerDevoir(
  classeId: string,
  devoirId: string
): Promise<void> {
  await api.delete(`/classes/${classeId}/devoirs/${devoirId}`);
}

export async function obtenirGrilleSaisie(
  classeId: string,
  devoirId: string
): Promise<GrilleSaisie> {
  const { data } = await api.get(
    `/classes/${classeId}/devoirs/${devoirId}/notes`
  );
  return data;
}

export async function enregistrerNotes(
  classeId: string,
  devoirId: string,
  notes: { eleveId: string; valeur: number | null; absent: boolean }[]
): Promise<void> {
  await api.put(`/classes/${classeId}/devoirs/${devoirId}/notes`, { notes });
}

export interface ApercuColonnes {
  colonneNom: string | null;
  colonnePrenom: string | null;
  /** true si une seule colonne contient nom + prénom combinés */
  colonneCombinee?: boolean;
  colonneMatricule: string | null;
  colonnesDisponibles: string[];
  apercu: { ligne: number; valeurs: Record<string, string> }[];
  ligneEntetes?: number;
}

export interface DonneesNouvelleClasse {
  nom: string;
  niveau: string;
  annee_scolaire: string;
}

export async function detecterColonnesExcel(
  fichier: File
): Promise<ApercuColonnes> {
  const formData = new FormData();
  formData.append("fichier", fichier);
  const { data } = await api.post("/import/detecter-colonnes", formData);
  return data;
}

export type CibleImport =
  | { classeId: string }
  | { donneesClasse: DonneesNouvelleClasse };

export type ModeImport = "fusion" | "remplacer";

export interface ResultatImport {
  classe: Classe;
  nombreElevesImportes: number;
  nombreConserves?: number;
  nombreAjoutes?: number;
  nombreSupprimes?: number;
}

export async function confirmerImportExcel(
  fichier: File,
  colonneNom: string,
  colonnePrenom: string,
  cible: CibleImport,
  colonneMatricule?: string | null,
  mode: ModeImport = "fusion"
): Promise<ResultatImport> {
  const formData = new FormData();
  formData.append("fichier", fichier);
  formData.append("colonneNom", colonneNom);
  formData.append("colonnePrenom", colonnePrenom);
  formData.append("mode", mode);
  if (colonneMatricule) {
    formData.append("colonneMatricule", colonneMatricule);
  }
  if ("classeId" in cible) {
    formData.append("classeId", cible.classeId);
  } else {
    formData.append("nom", cible.donneesClasse.nom);
    formData.append("niveau", cible.donneesClasse.niveau);
    formData.append("annee_scolaire", cible.donneesClasse.annee_scolaire);
  }
  const { data } = await api.post("/import/confirmer", formData);
  return data;
}

export async function telechargerPdfResultats(
  classeId: string,
  periodeId: string
): Promise<Blob> {
  const { data } = await api.get(
    `/classes/${classeId}/periodes/${periodeId}/export-pdf`,
    { responseType: "blob" }
  );
  return data;
}

/** Fiches de notes en PDF : toute la classe (une page par élève) ou un seul élève. */
export async function telechargerFichesPdf(
  classeId: string,
  periodeId: string,
  eleveId?: string
): Promise<Blob> {
  const { data } = await api.get(
    `/classes/${classeId}/periodes/${periodeId}/fiches-pdf`,
    { params: eleveId ? { eleveId } : undefined, responseType: "blob" }
  );
  return data;
}

export async function enregistrerAppreciation(
  classeId: string,
  eleveId: string,
  periodeId: string,
  texte: string
): Promise<string | null> {
  const { data } = await api.put(
    `/classes/${classeId}/eleves/${eleveId}/appreciation`,
    { periodeId, texte }
  );
  return data.appreciation;
}

export type PlanAbonnement = "GRATUIT" | "TRIMESTRIEL" | "ANNUEL";
export type StatutAbonnement = "EN_ATTENTE" | "ACTIF" | "EXPIRE" | "ANNULE";

export interface Abonnement {
  id?: string;
  plan: PlanAbonnement;
  statut: StatutAbonnement;
  date_debut: string;
  date_fin?: string;
  /** true si BETA_GRATUIT=true côté serveur (limites levées) */
  modeBeta?: boolean;
}

export interface PlanTarif {
  plan: PlanAbonnement;
  prix: number;
}

export async function obtenirAbonnementActif(): Promise<Abonnement> {
  const { data } = await api.get("/abonnements/actif");
  return data;
}

export async function listerPlansTarifs(): Promise<PlanTarif[]> {
  const { data } = await api.get("/abonnements/plans");
  return data;
}

export async function souscrireAbonnement(
  plan: PlanAbonnement
): Promise<{ paymentUrl: string }> {
  const { data } = await api.post("/abonnements/souscrire", { plan });
  return data;
}

export function enregistrerSession(session: SessionAuth) {
  localStorage.setItem("enseignant", JSON.stringify(session.enseignant));
  localStorage.removeItem("token");
}

export interface ResultatEleve {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule?: string | null;
  moyenne: number | null;
  rang: number | null;
  exaequo: boolean;
}

export interface ResultatClasse {
  classeId: string;
  completude: number;
  resultats: ResultatEleve[];
}

export async function getResultatsClasse(
  classeId: string,
  periodeId: string
): Promise<ResultatClasse> {
  const { data } = await api.get(
    `/classes/${classeId}/periodes/${periodeId}/resultats`
  );
  return data;
}

export interface DashboardData {
  resume: {
    nombreClasses: number;
    nombreEleves: number;
    nombreSaisiesEnAttente: number;
    nombreDevoirs: number;
    periodeEnCours: string;
  };
  periode: { id: string; nom: string; anneeScolaire: string } | null;
  saisiesEnAttente: {
    id: string;
    nomDevoir: string;
    classeNom: string;
    classeId: string;
    notesSaisies: number;
    totalEleves: number;
  }[];
  classes: {
    id: string;
    nom: string;
    niveau: string;
    anneeScolaire: string;
    nombreEleves: number;
    completude: number;
  }[];
}

export async function obtenirDashboard(periodeId?: string): Promise<DashboardData> {
  const { data } = await api.get("/dashboard", {
    params: periodeId ? { periodeId } : undefined,
  });
  return data;
}

// ---------- Feuille de notes (tableau élèves × devoirs) ----------

export interface FeuilleDevoir {
  id: string;
  nom: string;
  type: TypeDevoir;
  date: string;
  baremeMax: number;
  coefficient: number;
  /** Groupe « garder la meilleure note » (null = aucun). */
  groupeId: string | null;
}

export type EtatNote = "normale" | "retenue" | "non_retenue" | "ecartee";

export interface FeuilleCellule {
  valeur: number | null;
  absent: boolean;
  ajustement: number;
  motif: string | null;
  /** Note retenue pour la moyenne (valeur + bonus/malus, bornée au barème). */
  valeurRetenue: number | null;
  ecartee: boolean;
  /** Rôle de la note dans la moyenne. */
  etat: EtatNote;
}

export interface FeuilleLigne {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule: string | null;
  cellules: Record<string, FeuilleCellule>;
  moyenne: number | null;
  rang: number | null;
  exaequo: boolean;
}

export interface Feuille {
  classeId: string;
  periodeId: string;
  completude: number;
  devoirs: FeuilleDevoir[];
  lignes: FeuilleLigne[];
}

export interface CelluleSaisie {
  devoirId: string;
  eleveId: string;
  /** undefined = note inchangée ; null = supprimer la note. */
  valeur?: number | null;
  absent?: boolean;
  ajustement?: number;
  motif?: string | null;
  ecartee?: boolean;
}

export async function obtenirFeuille(
  classeId: string,
  periodeId: string
): Promise<Feuille> {
  const { data } = await api.get(`/classes/${classeId}/feuille`, {
    params: { periodeId },
  });
  return data;
}

export async function enregistrerCellules(
  classeId: string,
  cellules: CelluleSaisie[]
): Promise<void> {
  await api.put(`/classes/${classeId}/feuille/notes`, { cellules });
}

export async function creerGroupeMeilleure(
  classeId: string,
  devoirIds: string[]
): Promise<void> {
  await api.post(`/classes/${classeId}/feuille/groupes`, { devoirIds });
}

export async function dissoudreGroupeMeilleure(
  classeId: string,
  groupeId: string
): Promise<void> {
  await api.delete(`/classes/${classeId}/feuille/groupes/${groupeId}`);
}

// ---------- Statistiques de classe ----------

export interface StatsEleve {
  eleveId: string;
  nom: string;
  prenom: string;
  moyenne: number;
}

export interface StatistiquesDevoir {
  id: string;
  nom: string;
  type: TypeDevoir;
  date: string;
  baremeMax: number;
  nbNotes: number;
  nbAbsents: number;
  moyenneSur20: number | null;
  tauxReussite: number | null;
}

export interface StatistiquesClasse {
  classeId: string;
  periodeId: string;
  completude: number;
  effectifClasse: number;
  effectifNote: number;
  moyenneClasse: number | null;
  mediane: number | null;
  meilleure: StatsEleve | null;
  plusFaible: StatsEleve | null;
  tauxReussite: number | null;
  repartition: { label: string; min: number; max: number; effectif: number }[];
  sousLaMoyenne: StatsEleve[];
  devoirs: StatistiquesDevoir[];
}

export async function obtenirStatistiques(
  classeId: string,
  periodeId: string
): Promise<StatistiquesClasse> {
  const { data } = await api.get(`/classes/${classeId}/statistiques`, {
    params: { periodeId },
  });
  return data;
}

export async function modifierDevoir(
  classeId: string,
  devoirId: string,
  donnees: { nom?: string; date?: string }
): Promise<void> {
  await api.put(`/classes/${classeId}/devoirs/${devoirId}`, donnees);
}

export interface ResultatCopieDevoirs {
  crees: number;
  ignores: string[];
}

export async function copierDevoirs(
  classeId: string,
  donnees: {
    periodeSourceId: string;
    periodeCibleId: string;
    devoirIds: string[];
    date: string;
  }
): Promise<ResultatCopieDevoirs> {
  const { data } = await api.post(`/classes/${classeId}/devoirs/copie`, donnees);
  return data;
}
