import { Router, Response } from "express";
import {
  exigerAuthentification,
  RequeteAuthentifiee,
} from "../auth/auth.middleware";
import { calculerResultatsClasse } from "./notes.service";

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
