import { Router, Response } from "express";
import { exigerAuthentification, RequeteAuthentifiee } from "../auth/auth.middleware";
import {
  creerDevoir,
  listerDevoirs,
  supprimerDevoir,
  modifierDevoir,
  copierDevoirs,
} from "./devoirs.service";
import { obtenirGrilleSaisie, enregistrerNotes } from "./saisie.service";
import { TypeDevoir } from "../../entities/Devoir";
import {
  parserOuErreur,
  schemaDevoir,
  schemaModificationDevoir,
  schemaCopieDevoirs,
  schemaEnregistrementNotes,
} from "../../lib/validation";

export const devoirsRouter = Router();
devoirsRouter.use(exigerAuthentification);

devoirsRouter.post("/classes/:classeId/devoirs", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const donnees = parserOuErreur(schemaDevoir, req.body);
    const devoir = await creerDevoir(req.enseignantId!, req.params.classeId, {
      ...donnees,
      type: donnees.type as TypeDevoir,
    });
    res.status(201).json(devoir);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// Copie de la structure des devoirs d'un trimestre vers un autre
devoirsRouter.post(
  "/classes/:classeId/devoirs/copie",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaCopieDevoirs, req.body);
      const resultat = await copierDevoirs(req.enseignantId!, req.params.classeId, donnees);
      res.status(201).json(resultat);
    } catch (err: any) {
      const status = err?.message === "Classe introuvable." ? 404 : 400;
      res.status(status).json({ message: err.message });
    }
  }
);

devoirsRouter.put(
  "/classes/:classeId/devoirs/:devoirId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaModificationDevoir, req.body);
      const devoir = await modifierDevoir(
        req.enseignantId!,
        req.params.classeId,
        req.params.devoirId,
        donnees
      );
      res.json(devoir);
    } catch (err: any) {
      const status = /introuvable/i.test(err?.message ?? "") ? 404 : 400;
      res.status(status).json({ message: err.message });
    }
  }
);

devoirsRouter.get("/classes/:classeId/devoirs", async (req: RequeteAuthentifiee, res: Response) => {
  try {
    const { periodeId } = req.query;
    const devoirs = await listerDevoirs(
      req.enseignantId!,
      req.params.classeId,
      periodeId as string | undefined
    );
    res.json(devoirs);
  } catch (err: any) {
    res.status(404).json({ message: err.message });
  }
});

devoirsRouter.delete(
  "/classes/:classeId/devoirs/:devoirId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      await supprimerDevoir(req.enseignantId!, req.params.classeId, req.params.devoirId);
      res.status(204).send();
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// Grille de saisie : tous les élèves de la classe + leur note existante pour ce devoir
devoirsRouter.get(
  "/classes/:classeId/devoirs/:devoirId/notes",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const grille = await obtenirGrilleSaisie(
        req.enseignantId!,
        req.params.classeId,
        req.params.devoirId
      );
      res.json(grille);
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// Enregistrement en masse des notes saisies pour ce devoir
devoirsRouter.put(
  "/classes/:classeId/devoirs/:devoirId/notes",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const { notes } = parserOuErreur(schemaEnregistrementNotes, req.body);
      await enregistrerNotes(
        req.enseignantId!,
        req.params.classeId,
        req.params.devoirId,
        notes
      );
      res.json({ message: "Notes enregistrées." });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
);
