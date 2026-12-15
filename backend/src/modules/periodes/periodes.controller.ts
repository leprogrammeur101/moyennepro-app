import { Router, Response } from "express";
import { exigerAuthentification, RequeteAuthentifiee } from "../auth/auth.middleware";
import { listerPeriodes, obtenirPeriode } from "./periodes.service";

export const periodesRouter = Router();
periodesRouter.use(exigerAuthentification);

// Les trimestres sont prédéfinis : lecture seule (pas de création/modification).
periodesRouter.get("/periodes", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const { annee_scolaire } = req.query;
    const periodes = await listerPeriodes(
      typeof annee_scolaire === "string" ? annee_scolaire : undefined
    );
    res.json(periodes);
  } catch (err: any) {
    res.status(500).json({ message: err.message || "Erreur serveur" });
  }
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

periodesRouter.get("/periodes/:id", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    if (!UUID.test(req.params.id)) {
      res.status(404).json({ message: "Période introuvable." });
      return;
    }
    const periode = await obtenirPeriode(req.params.id);
    res.json(periode);
  } catch (err: any) {
    res.status(404).json({ message: err.message });
  }
});
