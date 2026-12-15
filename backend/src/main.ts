import "reflect-metadata";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import * as dotenv from "dotenv";
import { AppDataSource } from "./data-source";
import { notesRouter } from "./modules/notes/notes.controller";
import { authRouter } from "./modules/auth/auth.controller";
import { classesRouter } from "./modules/classes/classes.controller";
import { devoirsRouter } from "./modules/classes/devoirs.controller";
import { periodesRouter } from "./modules/periodes/periodes.controller";
import { importRouter } from "./modules/import/import.controller";
import { exportRouter } from "./modules/export/export.controller";
import { abonnementsRouter } from "./modules/abonnements/abonnements.controller";
import { matieresRouter } from "./modules/matieres/matieres.controller";
import { enseignantRouter } from "./modules/enseignant/enseignant.controller";
import { initialiserMatieresParDefaut } from "./modules/matieres/matieres.service";
import { garantirTrimestres } from "./modules/periodes/periodes.service";

dotenv.config();

// Fail-fast en production si le secret JWT est faible ou absent
const JWT_SECRET = process.env.JWT_SECRET;
if (
  process.env.NODE_ENV === "production" &&
  (!JWT_SECRET ||
    JWT_SECRET === "change_this_secret_in_production" ||
    JWT_SECRET.length < 32)
) {
  console.error(
    "FATAL: JWT_SECRET doit être défini et fort (≥ 32 caractères) en production."
  );
  process.exit(1);
}

const app = express();

// Derrière le proxy Render, req.ip doit être l'IP réelle du client.
// Sans cela, tous les utilisateurs partagent le quota du proxy.
app.set("trust proxy", 1);

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const isProd = process.env.NODE_ENV === "production";

// Headers de sécurité + CSP (un seul appel Helmet)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", FRONTEND_URL],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// CORS restreint (credentials pour cookies HttpOnly)
app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

// Health check PUBLIC — monté avant le limiteur global pour que les sondes
// Render ne consomment pas le quota des utilisateurs.
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Rate-limit global (protection basique DDoS / abus)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Trop de requêtes. Réessaie plus tard." },
});
app.use(globalLimiter);

// Rate-limit strict sur les routes d'authentification
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 tentatives / IP / fenêtre
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Trop de tentatives. Réessaie dans 15 minutes." },
});
app.use("/api/auth", authLimiter);

app.use("/api", authRouter);

// Routers publics ou protégés route par route : ils doivent être montés
// AVANT les routeurs qui font router.use(exigerAuthentification), sinon
// ces derniers interceptent toutes les requêtes /api/* (matières, webhook).
app.use("/api", matieresRouter);
app.use("/api", abonnementsRouter);

// Routeurs protégés en bloc (router.use(exigerAuthentification)).
app.use("/api", classesRouter);
app.use("/api", devoirsRouter);
app.use("/api", periodesRouter);
app.use("/api", importRouter);
app.use("/api", exportRouter);
app.use("/api", enseignantRouter);
app.use("/api", notesRouter);

const PORT = process.env.PORT || 4000;

AppDataSource.initialize()
  .then(async () => {
    console.log("Connexion à la base de données établie");
    await initialiserMatieresParDefaut();
    await garantirTrimestres();
    app.listen(PORT, () => {
      console.log(`API démarrée sur http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Erreur de connexion à la base de données :", err);
    process.exit(1);
  });
