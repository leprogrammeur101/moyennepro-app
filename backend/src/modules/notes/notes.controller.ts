import { Router, Response } from "express";
import {
  exigerAuthentification,
  RequeteAuthentifiee,
} from "../auth/auth.middleware";
import { calculerResultatsClasse, obtenirFeuille } from "./notes.service";
import { enregistrerCellules } from "./feuille.service";
import { parserOuErreur, schemaFeuilleCellules } from "../../lib/validation";

export const notesRouter = Router();

// GET /api/classes/:classeId/periodes/:periodeId/resultats
notesRouter.get(
  "/classes/:classeId/periodes/:periodeId/resultats",
  exigerAuthentification,
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const { classeId, periodeId } = req.params;
      const resultats = await calculerResultatsClasse(
        req.enseignantId!,
        classeId,
        periodeId
      );
      res.json(resultats);
    } catch (err: any) {
      if (err?.message === "Classe introuvable.") {
        return res.status(404).json({ message: "Classe introuvable." });
      }
      console.error(err);
      res.status(500).json({ message: "Erreur lors du calcul des résultats" });
    }
  }
);

// GET /api/classes/:classeId/feuille?periodeId=…
notesRouter.get(
  "/classes/:classeId/feuille",
  exigerAuthentification,
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const periodeId =
        typeof req.query.periodeId === "string" ? req.query.periodeId : "";
      if (!periodeId) {
        return res.status(400).json({ message: "periodeId est requis." });
      }
      const feuille = await obtenirFeuille(
        req.enseignantId!,
        req.params.classeId,
        periodeId
      );
      res.json(feuille);
    } catch (err: any) {
      if (err?.message === "Classe introuvable.") {
        return res.status(404).json({ message: "Classe introuvable." });
      }
      console.error(err);
      res.status(500).json({ message: "Erreur lors du chargement de la feuille" });
    }
  }
);

// PUT /api/classes/:classeId/feuille/notes — enregistrement en lot de cellules
notesRouter.put(
  "/classes/:classeId/feuille/notes",
  exigerAuthentification,
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const { cellules } = parserOuErreur(schemaFeuilleCellules, req.body);
      await enregistrerCellules(req.enseignantId!, req.params.classeId, cellules);
      res.status(204).send();
    } catch (err: any) {
      const status = err?.message === "Classe introuvable." ? 404 : 400;
      res.status(status).json({ message: err.message });
    }
  }
);
