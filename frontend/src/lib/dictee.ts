import { normaliser } from "./recherche";

/** Ce que l'application comprend d'une phrase dictée. */
export type CommandeDictee =
  | { type: "note"; valeur: number }
  | { type: "hors_bareme"; valeur: number }
  | { type: "absent" }
  | { type: "suivant" }
  | { type: "retour" }
  | { type: "annuler" }
  | { type: "effacer" }
  | { type: "stop" }
  | { type: "plusieurs" }
  | { type: "inconnu" };

const MOTS_NOMBRES: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7,
  huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14,
  quinze: 15, seize: 16, vingt: 20,
};

const COMMANDES: [CommandeDictee["type"], RegExp][] = [
  ["annuler", /\b(annule|annuler|non|erreur|corrige|corriger|pardon)\b/],
  ["stop", /\b(stop|arrete|arreter|termine|terminer|fini|fin)\b/],
  ["retour", /\b(retour|precedent|precedente|revenir|reviens|recule)\b/],
  ["suivant", /\b(suivant|suivante|prochain|prochaine|passe|passer)\b/],
  ["effacer", /\b(efface|effacer|supprime|supprimer|vide|vider)\b/],
  ["absent", /\b(absent|absente|absence|abs)\b/],
];

type Jeton =
  | { genre: "nombre"; texte: string }
  | { genre: "virgule" }
  | { genre: "et" }
  | { genre: "demi" }
  | { genre: "sur" };

function jetons(texte: string): Jeton[] {
  // « 12,5 » → « 12.5 » ; « 8½ » → « 8 et demi » ; traits d'union → espaces
  const t = normaliser(texte)
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/½/g, " et demi ")
    .replace(/-/g, " ")
    .replace(/[^a-z0-9.\s]/g, " ");
  const mots = t.split(/\s+/).filter(Boolean);
  const resultat: Jeton[] = [];
  for (let i = 0; i < mots.length; i++) {
    const m = mots[i];
    if (/^\d+(\.\d+)?$/.test(m)) {
      resultat.push({ genre: "nombre", texte: m });
    } else if (m === "dix" && ["sept", "huit", "neuf"].includes(mots[i + 1])) {
      resultat.push({ genre: "nombre", texte: String(10 + MOTS_NOMBRES[mots[i + 1]]) });
      i++;
    } else if (m in MOTS_NOMBRES) {
      resultat.push({ genre: "nombre", texte: String(MOTS_NOMBRES[m]) });
    } else if (m === "virgule" || m === "point") {
      resultat.push({ genre: "virgule" });
    } else if (m === "et") {
      resultat.push({ genre: "et" });
    } else if (m === "demi" || m === "demie") {
      resultat.push({ genre: "demi" });
    } else if (m === "sur") {
      resultat.push({ genre: "sur" });
    }
  }
  return resultat;
}

/**
 * Nombre dicté : « quatorze », « 12,5 », « douze virgule cinq », « huit et demi ».
 * Ce qui suit « sur » (« quatorze sur vingt ») est ignoré. S'il reste un autre
 * nombre après la note, la phrase contient plusieurs notes : `ambigu` est vrai.
 */
function extraireNombre(texte: string): { valeur: number | null; ambigu: boolean } {
  let j = jetons(texte);
  const fin = j.findIndex((x) => x.genre === "sur");
  if (fin >= 0) j = j.slice(0, fin);
  const debut = j.findIndex((x) => x.genre === "nombre");
  if (debut < 0) return { valeur: null, ambigu: false };
  let consommes = 1;
  let valeur = Number((j[debut] as { texte: string }).texte);
  const suite = j[debut + 1];
  if (suite?.genre === "virgule") {
    const decimales = j[debut + 2];
    if (decimales?.genre === "nombre" && /^\d+$/.test(decimales.texte)) {
      valeur = Number(`${Math.trunc(valeur)}.${decimales.texte}`);
      consommes = 3;
    }
  } else if (suite?.genre === "et" && j[debut + 2]?.genre === "demi") {
    valeur += 0.5;
    consommes = 3;
  } else if (suite?.genre === "demi") {
    valeur += 0.5;
    consommes = 2;
  }
  const ambigu = j.slice(debut + consommes).some((x) => x.genre === "nombre");
  return {
    valeur: Number.isFinite(valeur) ? Math.round(valeur * 100) / 100 : null,
    ambigu,
  };
}

/** Transforme une phrase dictée en commande, selon le barème du devoir (10 ou 20). */
export function interpreterDictee(texte: string, baremeMax: number): CommandeDictee {
  const t = normaliser(texte);
  if (!t.trim()) return { type: "inconnu" };

  for (const [type, motif] of COMMANDES) {
    if (motif.test(t)) return { type } as CommandeDictee;
  }

  const { valeur, ambigu } = extraireNombre(texte);
  if (valeur === null) return { type: "inconnu" };
  if (ambigu) return { type: "plusieurs" };
  if (valeur < 0 || valeur > baremeMax) return { type: "hors_bareme", valeur };
  return { type: "note", valeur };
}
