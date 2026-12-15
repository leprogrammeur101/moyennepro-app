import { Router, Response } from "express";
import { exigerAuthentification, RequeteAuthentifiee } from "../auth/auth.middleware";
import {
  creerPeriode,
  listerPeriodes,
  obtenirPeriode,
  modifierPeriode,
  supprimerPeriode,
} from "./periodes.service";
import { parserOuErreur, schemaPeriode, schemaPeriodeUpdate } from "../../lib/validation";

export const periodesRouter = Router();
periodesRouter.use(exigerAuthentification);

periodesRouter.post("/periodes", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const donnees = parserOuErreur(schemaPeriode, req.body);
    const periode = await creerPeriode(donnees);
    res.status(201).json(periode);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

periodesRouter.get("/periodes", async (req: RequeteAuthentifiee, res: Response) => {
  const { annee_scolaire } = req.query;
  const periodes = await listerPeriodes(annee_scolaire as string | undefined);
  res.json(periodes);
});

periodesRouter.get("/periodes/:id", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const periode = await obtenirPeriode(req.params.id);
    res.json(periode);
  } catch (err: any) {
    res.status(404).json({ message: err.message });
  }
});

periodesRouter.put("/periodes/:id", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const donnees = parserOuErreur(schemaPeriodeUpdate, req.body);
    const periode = await modifierPeriode(req.params.id, donnees);
    res.json(periode);
  } catch (err: any) {
    const status = err.message === "Période introuvable." ? 404 : 400;
    res.status(status).json({ message: err.message });
  }
});

periodesRouter.delete("/periodes/:id", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    await supprimerPeriode(req.params.id);
    res.status(204).send();
  } catch (err: any) {
    const status =
      err.message === "Période introuvable."
        ? 404
        : err.message.includes("devoir")
          ? 409
          : 400;
    res.status(status).json({ message: err.message });
  }
});
