import { AppDataSource } from "../../data-source";
import { Abonnement, PlanAbonnement, StatutAbonnement } from "../../entities/Abonnement";
import { Paiement, StatutPaiement } from "../../entities/Paiement";
import { initierPaiementCinetPay, verifierPaiementCinetPay } from "./cinetpay.client";
import { ExportCompteur } from "../../entities/ExportCompteur";

// Tarifs validés avec Soro (voir cahier des charges §5)
export const PRIX_PLAN: Record<PlanAbonnement, number> = {
  [PlanAbonnement.GRATUIT]: 0,
  [PlanAbonnement.TRIMESTRIEL]: 1500,
  [PlanAbonnement.ANNUEL]: 4000,
};

const DUREE_JOURS: Partial<Record<PlanAbonnement, number>> = {
  [PlanAbonnement.TRIMESTRIEL]: 90,
  [PlanAbonnement.ANNUEL]: 365,
};

/**
 * Mode beta : tout le monde a les capacités illimitées du plan gratuit.
 * Activer avec BETA_GRATUIT=true dans .env — désactiver pour la monétisation.
 */
export function estModeBetaGratuit(): boolean {
  const v = (process.env.BETA_GRATUIT || "").toLowerCase().trim();
  return v === "true" || v === "1" || v === "yes";
}

/**
 * Retourne l'abonnement actif de l'enseignant. S'il n'en a aucun (ou que
 * le précédent a expiré), retourne un plan GRATUIT "virtuel" — le plan
 * gratuit n'a pas besoin d'être persisté en base, c'est l'état par défaut.
 */
export async function obtenirAbonnementActif(enseignantId: string): Promise<Abonnement> {
  const repo = AppDataSource.getRepository(Abonnement);
  let abonnement = await repo.findOne({
    where: { enseignant: { id: enseignantId }, statut: StatutAbonnement.ACTIF },
    order: { date_debut: "DESC" },
  });

  // Expiration automatique si la date de fin est dépassée
  if (abonnement?.date_fin && new Date(abonnement.date_fin) < new Date()) {
    abonnement.statut = StatutAbonnement.EXPIRE;
    await repo.save(abonnement);
    abonnement = null;
  }

  if (!abonnement) {
    return repo.create({
      enseignant: { id: enseignantId } as any,
      plan: PlanAbonnement.GRATUIT,
      date_debut: new Date().toISOString().slice(0, 10),
      statut: StatutAbonnement.ACTIF,
    });
  }

  return abonnement;
}

/**
 * Initie une souscription payante : crée l'abonnement en statut EN_ATTENTE
 * et demande à CinetPay une URL de paiement à ouvrir côté frontend.
 * L'abonnement ne passe à ACTIF qu'après confirmation via confirmerPaiement().
 */
export async function initierSouscription(
  enseignantId: string,
  plan: PlanAbonnement
): Promise<{ paymentUrl: string }> {
  if (estModeBetaGratuit()) {
    throw new Error(
      "Les abonnements payants seront bientôt disponibles. Pour l'instant, tout est gratuit."
    );
  }

  if (plan === PlanAbonnement.GRATUIT) {
    throw new Error("Le plan gratuit ne nécessite pas de paiement.");
  }

  const montant = PRIX_PLAN[plan];
  const transactionId = `moyennepro-${enseignantId.slice(0, 8)}-${Date.now()}`;

  const paymentUrl = await initierPaiementCinetPay({
    transactionId,
    montant,
    description: `Abonnement MoyennePro — ${plan === PlanAbonnement.TRIMESTRIEL ? "Trimestriel" : "Annuel"}`,
  });

  const abonnementRepo = AppDataSource.getRepository(Abonnement);
  const abonnement = await abonnementRepo.save(
    abonnementRepo.create({
      enseignant: { id: enseignantId } as any,
      plan,
      date_debut: new Date().toISOString().slice(0, 10),
      statut: StatutAbonnement.EN_ATTENTE,
    })
  );

  const paiementRepo = AppDataSource.getRepository(Paiement);
  await paiementRepo.save(
    paiementRepo.create({
      abonnement,
      montant,
      methode: "Mobile Money (CinetPay)",
      reference_transaction: transactionId,
      statut: StatutPaiement.EN_ATTENTE,
    })
  );

  return { paymentUrl };
}

/** Erreur métier portant un code HTTP, pour les routes de paiement. */
export class ErreurPaiement extends Error {
  constructor(
    message: string,
    readonly statusCode: number = 400
  ) {
    super(message);
    this.name = "ErreurPaiement";
  }
}

export type ResultatConfirmation =
  | "PAYE"
  | "DEJA_PAYE"
  | "EN_ATTENTE"
  | "REFUSE"
  | "MONTANT_INVALIDE"
  | "INCONNU";

const JOUR_MS = 24 * 60 * 60 * 1000;

function ajouterJours(base: Date, jours: number): Date {
  return new Date(base.getTime() + jours * JOUR_MS);
}

/** Lit une colonne `date` TypeORM ("2026-12-20") comme un instant UTC. */
function lireDateColonne(valeur?: string | null): Date | null {
  if (!valeur) return null;
  const date = new Date(`${String(valeur).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Applique un statut "non payant" sans jamais écraser un paiement déjà PAYE.
 */
async function marquerPaiement(
  transactionId: string,
  statut: StatutPaiement,
  montantRecu: number | null
): Promise<void> {
  await AppDataSource.getRepository(Paiement).update(
    {
      reference_transaction: transactionId,
      statut: StatutPaiement.EN_ATTENTE,
    },
    { statut, montant_recu: montantRecu }
  );
}

/**
 * Appelé par le webhook CinetPay. Revérifie systématiquement le statut
 * auprès de CinetPay (jamais de confiance dans le corps brut du webhook,
 * qui peut être falsifié) avant d'activer l'abonnement.
 *
 * Idempotent : CinetPay peut rejouer plusieurs fois le même webhook, un
 * paiement déjà PAYE ne prolonge jamais l'abonnement une seconde fois.
 */
export async function confirmerPaiement(
  transactionId: string
): Promise<ResultatConfirmation> {
  const paiementRepo = AppDataSource.getRepository(Paiement);

  const existant = await paiementRepo.findOne({
    where: { reference_transaction: transactionId },
  });
  if (!existant) return "INCONNU";
  if (existant.statut === StatutPaiement.PAYE) return "DEJA_PAYE";

  // Revérification réseau hors transaction : on ne garde pas de verrou
  // pendant l'appel HTTP à CinetPay.
  const verification = await verifierPaiementCinetPay(transactionId);

  if (verification.statut === "EN_ATTENTE") return "EN_ATTENTE";

  if (verification.statut === "REFUSE") {
    await marquerPaiement(transactionId, StatutPaiement.ECHOUE, null);
    return "REFUSE";
  }

  const montantAttendu = Number(existant.montant);
  const montantRecu = Number(verification.montant);
  if (!Number.isFinite(montantRecu) || montantRecu !== montantAttendu) {
    // Paiement accepté par CinetPay mais pour un autre montant : on
    // n'active rien et on trace pour investigation.
    console.error(
      `Paiement ${transactionId} : montant reçu ${verification.montant} ≠ attendu ${montantAttendu}.`
    );
    await marquerPaiement(
      transactionId,
      StatutPaiement.MONTANT_INVALIDE,
      Number.isFinite(montantRecu) ? montantRecu : null
    );
    return "MONTANT_INVALIDE";
  }

  return AppDataSource.transaction(async (manager) => {
    const repo = manager.getRepository(Paiement);

    // On verrouille la ligne d'abonnement (et non celle du paiement) :
    // PostgreSQL interdit `FOR UPDATE` sur le côté nullable d'un LEFT JOIN,
    // et deux webhooks concurrents du même abonnement se sérialisent ici.
    const base = await repo.findOne({
      where: { reference_transaction: transactionId },
      relations: { abonnement: true },
    });
    if (!base) return "INCONNU";

    const abonnementRepo = manager.getRepository(Abonnement);
    const abonnement = await abonnementRepo.findOne({
      where: { id: base.abonnement.id },
      lock: { mode: "pessimistic_write" },
    });
    if (!abonnement) return "INCONNU";

    // Relecture du paiement après acquisition du verrou : si un webhook
    // concurrent l'a déjà réglé, on s'arrête là.
    const paiement = await repo.findOne({
      where: { reference_transaction: transactionId },
    });
    if (!paiement) return "INCONNU";
    if (paiement.statut === StatutPaiement.PAYE) return "DEJA_PAYE";

    const dureeJours = DUREE_JOURS[abonnement.plan] ?? 0;
    if (dureeJours <= 0) {
      throw new ErreurPaiement("Plan payant inconnu pour ce paiement.", 400);
    }

    // Renouvellement : on prolonge à partir de la fin en cours si elle est
    // encore future, sinon à partir d'aujourd'hui.
    const maintenant = new Date();
    const finActuelle = lireDateColonne(abonnement.date_fin);
    const baseDate =
      finActuelle && finActuelle.getTime() > maintenant.getTime()
        ? finActuelle
        : maintenant;

    abonnement.statut = StatutAbonnement.ACTIF;
    abonnement.date_fin = ajouterJours(baseDate, dureeJours)
      .toISOString()
      .slice(0, 10);
    await abonnementRepo.save(abonnement);

    paiement.statut = StatutPaiement.PAYE;
    paiement.montant_recu = montantRecu;
    paiement.date_confirmation = new Date();
    await repo.save(paiement);

    return "PAYE";
  });
}

// ========== LIMITES PAR PLAN ==========
export const LIMITES_PLAN = {
  [PlanAbonnement.GRATUIT]: {
    maxClasses: 2,
    maxPdfParMois: 5,
  },
  [PlanAbonnement.TRIMESTRIEL]: {
    maxClasses: Infinity,
    maxPdfParMois: Infinity,
  },
  [PlanAbonnement.ANNUEL]: {
    maxClasses: Infinity,
    maxPdfParMois: Infinity,
  },
};

function limitesEffectives(plan: PlanAbonnement): {
  maxClasses: number;
  maxPdfParMois: number;
} {
  if (estModeBetaGratuit()) {
    return { maxClasses: Infinity, maxPdfParMois: Infinity };
  }
  return LIMITES_PLAN[plan];
}

/**
 * Vérifie si l'enseignant peut créer une nouvelle classe.
 * Lance une erreur 403 si la limite du plan gratuit est atteinte.
 */
export async function verifierLimiteClasses(enseignantId: string): Promise<void> {
  if (estModeBetaGratuit()) return;

  const abonnement = await obtenirAbonnementActif(enseignantId);
  const limite = limitesEffectives(abonnement.plan).maxClasses;

  if (limite === Infinity) return;

  const classeRepo = AppDataSource.getRepository(
    (await import("../../entities/Classe")).Classe
  );
  const nombreClasses = await classeRepo.count({
    where: { enseignant: { id: enseignantId } },
  });

  if (nombreClasses >= limite) {
    const error: any = new Error(
      `Limite atteinte : le plan Gratuit est limité à ${limite} classes. Passez à un plan payant pour en créer davantage.`
    );
    error.statusCode = 403;
    error.code = "LIMITE_CLASSES";
    throw error;
  }
}

/**
 * Vérifie la limite d'exports PDF du plan.
 * Incrémente le compteur si OK, sinon lance une erreur 403.
 */
export async function verifierEtCompterExportPdf(
  enseignantId: string
): Promise<void> {
  if (estModeBetaGratuit()) return;

  const abonnement = await obtenirAbonnementActif(enseignantId);
  const limite = limitesEffectives(abonnement.plan).maxPdfParMois;

  // Plans payants : illimité
  if (limite === Infinity) return;

  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = maintenant.getMonth() + 1; // 1–12

  const repo = AppDataSource.getRepository(ExportCompteur);

  let compteur = await repo.findOne({
    where: {
      enseignant: { id: enseignantId },
      annee,
      mois,
    },
  });

  if (!compteur) {
    compteur = repo.create({
      enseignant: { id: enseignantId } as any,
      annee,
      mois,
      nombre_exports: 0,
    });
  }

  if (compteur.nombre_exports >= limite) {
    const error: any = new Error(
      `Limite atteinte : le plan Gratuit permet ${limite} exports PDF par mois. Passez à un plan payant pour des exports illimités.`
    );
    error.statusCode = 403;
    error.code = "LIMITE_PDF";
    throw error;
  }

  compteur.nombre_exports += 1;
  await repo.save(compteur);
}
