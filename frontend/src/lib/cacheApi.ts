import type { InternalAxiosRequestConfig } from "axios";

/**
 * Copie locale (IndexedDB) des dernières réponses de lecture de l'API : quand
 * le réseau est coupé, l'application affiche ces données plutôt qu'une erreur.
 * Les données sont rangées par enseignant et effacées à la déconnexion.
 */
const NOM_BASE = "moyennepro-cache";
const MAGASIN = "reponses";

/** Seules les lectures de ces routes sont gardées (pas d'abonnement ni de paiement). */
const ROUTES_CACHEABLES = /^\/(classes|periodes|dashboard|devoirs|matieres)(\/|\?|$)/;

function idEnseignant(): string | null {
  try {
    const brut = localStorage.getItem("enseignant");
    return brut ? JSON.parse(brut).id ?? null : null;
  } catch {
    return null;
  }
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponible"));
      return;
    }
    const demande = indexedDB.open(NOM_BASE, 1);
    demande.onupgradeneeded = () => {
      demande.result.createObjectStore(MAGASIN);
    };
    demande.onsuccess = () => resolve(demande.result);
    demande.onerror = () => reject(demande.error);
  });
}

function stable(valeur: unknown): string {
  if (valeur === undefined || valeur === null) return "";
  if (typeof valeur !== "object") return String(valeur);
  const objet = valeur as Record<string, unknown>;
  return Object.keys(objet)
    .sort()
    .map((k) => `${k}=${stable(objet[k])}`)
    .join("&");
}

export function estCacheable(config: InternalAxiosRequestConfig | undefined): boolean {
  if (!config || typeof window === "undefined") return false;
  if ((config.method || "get").toLowerCase() !== "get") return false;
  if (config.responseType === "blob" || config.responseType === "arraybuffer") return false;
  if (!idEnseignant()) return false;
  return ROUTES_CACHEABLES.test(config.url || "");
}

export function cleRequete(config: InternalAxiosRequestConfig): string {
  return `${idEnseignant()}|${config.url}|${stable(config.params)}`;
}

export async function sauverReponse(cle: string, donnees: unknown): Promise<void> {
  const db = await ouvrir();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MAGASIN, "readwrite");
    tx.objectStore(MAGASIN).put({ donnees, at: Date.now() }, cle);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function lireReponse(
  cle: string
): Promise<{ donnees: unknown; at: number } | null> {
  const db = await ouvrir();
  const resultat = await new Promise<{ donnees: unknown; at: number } | null>(
    (resolve, reject) => {
      const demande = db.transaction(MAGASIN).objectStore(MAGASIN).get(cle);
      demande.onsuccess = () => resolve(demande.result ?? null);
      demande.onerror = () => reject(demande.error);
    }
  );
  db.close();
  return resultat;
}

export async function viderCacheApi(): Promise<void> {
  try {
    const db = await ouvrir();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MAGASIN, "readwrite");
      tx.objectStore(MAGASIN).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* rien à vider */
  }
}

/** Prévient l'interface qu'une réponse vient de la copie locale (bandeau « hors-ligne »). */
export function signalerDonneesCache(at: number) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("moyennepro:donnees-cache", { detail: { at } }));
  }
}
