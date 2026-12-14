import axios from "axios";

const CINETPAY_BASE_URL = "https://api-checkout.cinetpay.com/v2";

export interface DemandePaiement {
  transactionId: string;
  montant: number;
  description: string;
}

/**
 * Les variables d'environnement ont deux noms possibles selon les
 * déploiements : CINETPAY_* (documenté dans .env.example) et PAYMENT_*
 * (ancien nom conservé sur certains environnements). On accepte les deux
 * pour éviter un paiement silencieusement cassé.
 */
function lireConfigCinetPay(): { apiKey: string; siteId: string } {
  const apiKey =
    process.env.CINETPAY_API_KEY || process.env.PAYMENT_API_KEY || "";
  const siteId =
    process.env.CINETPAY_SITE_ID || process.env.PAYMENT_SITE_ID || "";

  if (!apiKey || !siteId) {
    throw new Error(
      "CinetPay n'est pas configuré : renseigne CINETPAY_API_KEY et CINETPAY_SITE_ID (ou PAYMENT_API_KEY / PAYMENT_SITE_ID)."
    );
  }

  return { apiKey, siteId };
}

/**
 * Initialise un paiement CinetPay et retourne l'URL de paiement vers
 * laquelle rediriger l'enseignant (choix Orange Money / MTN Money / Wave
 * se fait sur la page CinetPay elle-même).
 */
export async function initierPaiementCinetPay(demande: DemandePaiement): Promise<string> {
  const { apiKey, siteId } = lireConfigCinetPay();

  const { data } = await axios.post(`${CINETPAY_BASE_URL}/payment`, {
    apikey: apiKey,
    site_id: siteId,
    transaction_id: demande.transactionId,
    amount: demande.montant,
    currency: "XOF",
    description: demande.description,
    notify_url: process.env.CINETPAY_NOTIFY_URL,
    return_url: process.env.CINETPAY_RETURN_URL,
    channels: "MOBILE_MONEY",
  });

  if (data.code !== "201") {
    throw new Error(data.message || "Échec de l'initialisation du paiement CinetPay.");
  }

  return data.data.payment_url as string;
}

export type StatutPaiement = "ACCEPTE" | "REFUSE" | "EN_ATTENTE";

/**
 * Vérifie le statut réel d'une transaction auprès de CinetPay.
 * Ne JAMAIS activer un abonnement sur la seule base du contenu du
 * webhook — toujours revérifier ici avant de créditer le compte.
 */
export async function verifierPaiementCinetPay(
  transactionId: string
): Promise<{ statut: StatutPaiement; montant: number }> {
  const { apiKey, siteId } = lireConfigCinetPay();

  const { data } = await axios.post(`${CINETPAY_BASE_URL}/payment/check`, {
    apikey: apiKey,
    site_id: siteId,
    transaction_id: transactionId,
  });

  const statutBrut = data?.data?.status;
  const statut: StatutPaiement =
    statutBrut === "ACCEPTED" ? "ACCEPTE" : statutBrut === "REFUSED" ? "REFUSE" : "EN_ATTENTE";

  return { statut, montant: Number(data?.data?.amount ?? 0) };
}
