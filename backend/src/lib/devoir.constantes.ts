// Constantes des devoirs, sans décorateurs TypeORM : importables par la logique
// de calcul (et ses tests) sans charger les entités.

export enum TypeDevoir {
  INTERROGATION = "INTERROGATION", // notée sur 10, coefficient 0,5
  DEVOIR = "DEVOIR", // noté sur 20, coefficient 1
}

// Barème maximal et coefficient associés à chaque type — fixés par le
// système ivoirien, non modifiables par l'enseignant (cf. précision de Soro).
export const BAREME_MAX: Record<TypeDevoir, number> = {
  [TypeDevoir.INTERROGATION]: 10,
  [TypeDevoir.DEVOIR]: 20,
};

export const COEFFICIENT_PAR_TYPE: Record<TypeDevoir, number> = {
  [TypeDevoir.INTERROGATION]: 0.5,
  [TypeDevoir.DEVOIR]: 1,
};
