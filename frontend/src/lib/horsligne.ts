import {
  listerClasses,
  listerEleves,
  listerDevoirs,
  obtenirFeuille,
  obtenirStatistiques,
  obtenirGrilleSaisie,
  getResultatsClasse,
} from "./api";
import { viderCacheApi } from "./cacheApi";

const CLE_SYNCHRO = "moyennepro_derniere_synchro";
const DELAI_MIN_MS = 20 * 60 * 1000;
let enCours = false;

export function derniereSynchro(): number | null {
  try {
    const v = localStorage.getItem(CLE_SYNCHRO);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

async function enParallele<T>(items: T[], limite: number, tache: (item: T) => Promise<unknown>) {
  const file = [...items];
  await Promise.all(
    Array.from({ length: Math.min(limite, file.length) }, async () => {
      while (file.length > 0) {
        const item = file.shift() as T;
        try {
          await tache(item);
        } catch {
          /* une ressource manquante ne doit pas arrêter le préchargement */
        }
      }
    })
  );
}

/** Charge une page HTML puis les fichiers JS/CSS qu'elle référence : le service worker les garde. */
async function prechargerPage(url: string, dejaVus: Set<string>) {
  const reponse = await fetch(url, {
    headers: { Accept: "text/html" },
    credentials: "same-origin",
  });
  if (!reponse.ok) return;
  const html = await reponse.text();
  const fichiers = html.match(/\/_next\/static\/[^"'\s\\)]+\.(?:js|css)/g) ?? [];
  await enParallele(
    [...new Set(fichiers)].filter((f) => !dejaVus.has(f)),
    4,
    async (f) => {
      dejaVus.add(f);
      await fetch(f, { credentials: "same-origin" });
    }
  );
}

/**
 * Prépare l'usage sans réseau : classes, élèves, devoirs, feuilles de notes et
 * statistiques du trimestre actif (gardés par le cache de données), plus les
 * pages et fichiers de l'application (gardés par le service worker).
 */
export async function prechargerHorsLigne(
  periodeId: string,
  options: { force?: boolean } = {}
): Promise<void> {
  if (typeof window === "undefined" || enCours) return;
  if (!navigator.onLine || !localStorage.getItem("enseignant")) return;

  const derniere = derniereSynchro();
  if (!options.force && derniere && Date.now() - derniere < DELAI_MIN_MS) return;

  enCours = true;
  try {
    const classes = await listerClasses();
    let premierDevoirId: string | null = null;

    await enParallele(classes, 3, async (classe) => {
      const [, devoirs] = await Promise.all([
        listerEleves(classe.id),
        listerDevoirs(classe.id, periodeId),
        obtenirFeuille(classe.id, periodeId),
        obtenirStatistiques(classe.id, periodeId),
        getResultatsClasse(classe.id, periodeId),
      ]).then((r) => [r[0], r[1]] as const);
      if (devoirs.length > 0 && !premierDevoirId) premierDevoirId = devoirs[0].id;
      await enParallele(devoirs, 3, (d) => obtenirGrilleSaisie(classe.id, d.id));
    });

    // Pages : une coquille par type de page suffit (le service worker la sert pour tous les identifiants)
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      const id = classes[0]?.id;
      const pages = ["/dashboard", "/classes", "/profil", "/abonnement"];
      if (id) {
        pages.push(
          `/classes/${id}`,
          `/classes/${id}/feuille`,
          `/classes/${id}/statistiques`,
          `/classes/${id}/eleves`,
          `/notes/${id}`
        );
      }
      if (premierDevoirId) pages.push(`/devoirs/${premierDevoirId}?classeId=${id}`);
      const dejaVus = new Set<string>();
      await enParallele(pages, 3, (p) => prechargerPage(p, dejaVus));
    }

    localStorage.setItem(CLE_SYNCHRO, String(Date.now()));
    window.dispatchEvent(new CustomEvent("moyennepro:synchro"));
  } catch {
    /* hors-ligne ou serveur indisponible : on réessaiera plus tard */
  } finally {
    enCours = false;
  }
}

/** À appeler à la déconnexion : efface les données de l'enseignant gardées sur l'appareil. */
export async function viderDonneesHorsLigne(): Promise<void> {
  await viderCacheApi();
  try {
    localStorage.removeItem(CLE_SYNCHRO);
  } catch {
    /* ignoré */
  }
}
