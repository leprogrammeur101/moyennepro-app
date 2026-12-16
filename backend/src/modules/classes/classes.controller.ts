import { Router, Response } from "express";
import {
  exigerAuthentification,
  RequeteAuthentifiee,
} from "../auth/auth.middleware";
import {
  creerClasse,
  listerClasses,
  obtenirClasse,
  modifierClasse,
  supprimerClasse,
} from "./classes.service";
import {
  ajouterEleve,
  listerEleves,
  modifierEleve,
  supprimerEleve,
  obtenirFicheEleve,
} from "./eleves.service";
import { obtenirDashboard } from "./dashboard.service";
import { enregistrerAppreciation } from "./appreciations.service";
import {
  parserOuErreur,
  schemaClasse,
  schemaEleve,
  schemaAppreciation,
} from "../../lib/validation";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const classesRouter = Router();
classesRouter.use(exigerAuthentification);

// --- Classes ---

classesRouter.post(
  "/classes",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaClasse, req.body);
      const classe = await creerClasse(req.enseignantId!, donnees);
      res.status(201).json(classe);
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({
        message: err.message,
        code: err.code,
      });
    }
  }
);

classesRouter.get(
  "/classes",
  async (req: RequeteAuthentifiee, res: Response) => {
    const classes = await listerClasses(req.enseignantId!);
    res.json(classes);
  }
);

classesRouter.get(
  "/classes/:classeId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const classe = await obtenirClasse(
        req.enseignantId!,
        req.params.classeId
      );
      res.json(classe);
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

classesRouter.put(
  "/classes/:classeId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaClasse.partial(), req.body);
      const classe = await modifierClasse(
        req.enseignantId!,
        req.params.classeId,
        donnees
      );
      res.json(classe);
    } catch (err: any) {
      res.status(err.message?.includes("introuvable") ? 404 : 400).json({
        message: err.message,
      });
    }
  }
);

classesRouter.delete(
  "/classes/:classeId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      await supprimerClasse(req.enseignantId!, req.params.classeId);
      res.status(204).send();
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// --- Élèves (imbriqués sous une classe) ---

classesRouter.post(
  "/classes/:classeId/eleves",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaEleve, req.body);
      const eleve = await ajouterEleve(
        req.enseignantId!,
        req.params.classeId,
        donnees
      );
      res.status(201).json(eleve);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
);

classesRouter.get(
  "/classes/:classeId/eleves",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const eleves = await listerEleves(
        req.enseignantId!,
        req.params.classeId
      );
      res.json(eleves);
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// Fiche élève + notes (optionnellement filtrées par période)
classesRouter.get(
  "/classes/:classeId/eleves/:eleveId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const periodeId =
        typeof req.query.periodeId === "string"
          ? req.query.periodeId
          : undefined;
      const fiche = await obtenirFicheEleve(
        req.enseignantId!,
        req.params.classeId,
        req.params.eleveId,
        periodeId
      );
      res.json(fiche);
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// Appréciation de l'enseignant sur l'élève pour une période (texte vide = suppression)
classesRouter.put(
  "/classes/:classeId/eleves/:eleveId/appreciation",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const { periodeId, texte } = parserOuErreur(schemaAppreciation, req.body);
      const appreciation = await enregistrerAppreciation(
        req.enseignantId!,
        req.params.classeId,
        req.params.eleveId,
        periodeId,
        texte
      );
      res.json({ appreciation });
    } catch (err: any) {
      const status = /introuvable/i.test(err?.message ?? "") ? 404 : 400;
      res.status(status).json({ message: err.message });
    }
  }
);

classesRouter.put(
  "/classes/:classeId/eleves/:eleveId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const donnees = parserOuErreur(schemaEleve.partial(), req.body);
      const eleve = await modifierEleve(
        req.enseignantId!,
        req.params.classeId,
        req.params.eleveId,
        donnees
      );
      res.json(eleve);
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

classesRouter.delete(
  "/classes/:classeId/eleves/:eleveId",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      await supprimerEleve(
        req.enseignantId!,
        req.params.classeId,
        req.params.eleveId
      );
      res.status(204).send();
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }
);

// Dashboard
classesRouter.get(
  "/dashboard",
  async (req: RequeteAuthentifiee, res: Response) => {
    try {
      const periodeId =
        typeof req.query.periodeId === "string" && req.query.periodeId
          ? req.query.periodeId
          : undefined;
      if (periodeId && !UUID_REGEX.test(periodeId)) {
        res.status(400).json({ message: "Identifiant de période invalide." });
        return;
      }
      const data = await obtenirDashboard(req.enseignantId!, periodeId);
      res.json(data);
    } catch (err: any) {
      const status = err.message === "Période introuvable." ? 404 : 500;
      res.status(status).json({ message: err.message || "Erreur serveur" });
    }
  }
);
