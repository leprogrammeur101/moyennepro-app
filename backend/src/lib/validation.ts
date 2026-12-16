import { z } from "zod";

/** Email basique + normalisation */
export const schemaEmail = z
  .string()
  .trim()
  .email("Email invalide.")
  .max(255);

/** Mot de passe : min 8, au moins une lettre et un chiffre */
export const schemaMotDePasse = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .regex(/[a-zA-Z]/, "Le mot de passe doit contenir au moins une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.");

/**
 * Matricule : optionnel ; s'il est renseigné → 8 chiffres + 1 lettre
 * (ex. 12345678A), sans tiret. Lettre normalisée en majuscule.
 */
export const schemaMatricule = z
  .preprocess(
    (v) => {
      if (v === undefined || v === null || v === "") return undefined;
      if (typeof v === "string") return v.trim().toUpperCase();
      return v;
    },
    z
      .string()
      .regex(
        /^\d{8}[A-Z]$/,
        "Matricule invalide : 8 chiffres suivis d'une lettre (ex. 12345678A)."
      )
      .optional()
  );

export const schemaInscription = z.object({
  nom: z.string().trim().min(1, "Le nom est requis.").max(100),
  prenom: z.string().trim().min(1, "Le prénom est requis.").max(100),
  email: schemaEmail,
  mot_de_passe: schemaMotDePasse,
  matiere: z.string().trim().max(100).optional(),
});

export const schemaConnexion = z.object({
  email: schemaEmail,
  mot_de_passe: z.string().min(1, "Mot de passe requis."),
});

export const schemaMotDePasseOublie = z.object({
  email: schemaEmail,
});

export const schemaReinitialiserMotDePasse = z.object({
  token: z.string().min(1, "Token manquant."),
  mot_de_passe: schemaMotDePasse,
});

export const schemaClasse = z.object({
  nom: z.string().trim().min(1, "Le nom de la classe est requis.").max(100),
  niveau: z.string().trim().min(1, "Le niveau est requis.").max(50),
  annee_scolaire: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{4}$/, "Format année scolaire attendu : 2026-2027."),
});

export const schemaEleve = z.object({
  nom: z.string().trim().min(1, "Le nom est requis.").max(100),
  prenom: z.string().trim().min(1, "Le prénom est requis.").max(100),
  matricule: schemaMatricule,
});

export const schemaDevoir = z.object({
  nom: z.string().trim().min(1, "Le nom du devoir est requis.").max(150),
  type: z.enum(["INTERROGATION", "DEVOIR"], {
    message: "Type de devoir invalide (INTERROGATION ou DEVOIR).",
  }),
  periodeId: z.string().uuid("Identifiant de période invalide."),
  date: z.string().min(1, "La date est requise."),
});

const dateIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide (format AAAA-MM-JJ attendu).");

export const schemaModificationDevoir = z
  .object({
    nom: z.string().trim().min(1, "Le nom du devoir est requis.").max(150).optional(),
    date: dateIso.optional(),
  })
  .refine((d) => d.nom !== undefined || d.date !== undefined, {
    message: "Rien à modifier : indique un nom ou une date.",
  });

export const schemaCopieDevoirs = z.object({
  periodeSourceId: z.string().uuid("Identifiant de période invalide."),
  periodeCibleId: z.string().uuid("Identifiant de période invalide."),
  devoirIds: z
    .array(z.string().uuid("Identifiant de devoir invalide."))
    .min(1, "Choisis au moins un devoir à copier.")
    .max(100),
  date: dateIso,
});

export const schemaNoteLigne = z.object({
  eleveId: z.string().uuid("Identifiant élève invalide."),
  // null = supprimer la note existante (champ vidé côté interface).
  valeur: z.number().min(0, "La note ne peut pas être négative.").nullable(),
  absent: z.boolean(),
});

export const schemaEnregistrementNotes = z.object({
  notes: z
    .array(schemaNoteLigne)
    .min(1, "Au moins une note est requise."),
});

export const schemaFeuilleCellules = z.object({
  cellules: z
    .array(
      z.object({
        devoirId: z.string().uuid("Identifiant de devoir invalide."),
        eleveId: z.string().uuid("Identifiant élève invalide."),
        // null = supprimer la note (case vidée)
        // undefined = note inchangée, null = supprimer la note
        valeur: z
          .number()
          .min(0, "La note ne peut pas être négative.")
          .nullable()
          .optional(),
        absent: z.boolean().optional(),
        ajustement: z
          .number()
          .min(-20, "Bonus/malus : −20 points au minimum.")
          .max(20, "Bonus/malus : +20 points au maximum.")
          .optional(),
        motif: z.string().trim().max(200).nullable().optional(),
        ecartee: z.boolean().optional(),
      })
    )
    .min(1, "Au moins une cellule est requise.")
    .max(500, "Trop de cellules en une seule requête."),
});

export const schemaGroupeMeilleure = z.object({
  devoirIds: z
    .array(z.string().uuid("Identifiant de devoir invalide."))
    .min(2, "Choisis au moins deux devoirs.")
    .max(20),
});

export const schemaAppreciation = z.object({
  periodeId: z.string().uuid("Identifiant de période invalide."),
  texte: z.string().max(300, "L'appréciation ne peut pas dépasser 300 caractères."),
});

export const schemaProfil = z.object({
  nom: z.string().trim().min(1).max(100).optional(),
  prenom: z.string().trim().min(1).max(100).optional(),
  matiere: z.string().trim().max(100).optional(),
});

export const schemaMatiere = z.object({
  nom: z.string().trim().min(1, "Nom de matière requis.").max(100),
});

export const schemaSouscription = z.object({
  plan: z.enum(["TRIMESTRIEL", "ANNUEL"], {
    message: "Plan invalide (TRIMESTRIEL ou ANNUEL).",
  }),
});

/**
 * Parse un body avec un schéma Zod.
 * En cas d'échec, lance une Error avec le premier message lisible.
 */
export function parserOuErreur<T>(schema: z.ZodSchema<T>, data: unknown): T {
  const resultat = schema.safeParse(data);
  if (!resultat.success) {
    const premier = resultat.error.issues[0];
    throw new Error(premier?.message || "Données invalides.");
  }
  return resultat.data;
}
