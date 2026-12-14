import { Router, Request, Response } from "express";
import { exigerAuthentification, RequeteAuthentifiee } from "../auth/auth.middleware";
import {
  obtenirAbonnementActif,
  initierSouscription,
  confirmerPaiement,
  estModeBetaGratuit,
  PRIX_PLAN,
} from "./abonnements.service";
import { PlanAbonnement } from "../../entities/Abonnement";
import { parserOuErreur, schemaSouscription } from "../../lib/validation";

export const abonnementsRouter = Router();

abonnementsRouter.get(
  "/abonnements/actif",
  exigerAuthentification,
  async (req: RequeteAuthentifiee, res: Response) => {
    const abonnement = await obtenirAbonnementActif(req.enseignantId!);
    res.json({
      ...abonnement,
      modeBeta: estModeBetaGratuit(),
    });
  }
);

abonnementsRouter.get("/abonnements/plans", exigerAuthentification, async (_req, res: Response) => {
  res.json(Object.entries(PRIX_PLAN).map(([plan, prix]) => ({ plan, prix })));
});

abonnementsRouter.post(
  "/abonnements/souscrire",
  exigerAuthentification,
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const { plan } = parserOuErreur(schemaSouscription, req.body);
      const resultat = await initierSouscription(
        req.enseignantId!,
        plan as PlanAbonnement
      );
      res.json(resultat);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
);

// Webhook CinetPay — PAS de middleware d'authentification : appelé par les
// serveurs CinetPay eux-mêmes, pas par le navigateur de l'enseignant.
// La confirmation revérifie toujours le paiement auprès de CinetPay
// (voir confirmerPaiement) avant d'activer quoi que ce soit.
abonnementsRouter.post("/paiements/webhook-cinetpay", async (req: Request, res: Response) => {
  const transactionId = req.body?.cpm_trans_id || req.body?.transaction_id;
  if (!transactionId || typeof transactionId !== "string") {
    return res.status(400).send("transaction_id manquant");
  }

  try {
    const resultat = await confirmerPaiement(transactionId);

    // Transaction inconnue : inutile que CinetPay réessaie indéfiniment.
    if (resultat === "INCONNU") {
      console.warn(`Webhook CinetPay : transaction inconnue ${transactionId}`);
      return res.status(200).send("IGNORE");
    }

    res.status(200).send("OK");
  } catch (err: any) {
    console.error("Erreur webhook CinetPay :", err);
    // 500 volontaire : CinetPay rejouera le webhook (idempotence garantie).
    res.status(err?.statusCode && err.statusCode < 500 ? err.statusCode : 500).send("Erreur");
  }
});
