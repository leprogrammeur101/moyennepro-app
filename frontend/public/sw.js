// Service worker V2 — mode hors-ligne.
//
// - Fichiers de l'app (/_next/static/*, nommés par empreinte, donc immuables) :
//   cache d'abord, puis réseau.
// - Pages (HTML) : réseau d'abord (toujours la version à jour quand le réseau
//   répond), copie en cache sinon. Les pages à identifiant dans l'URL
//   (/classes/<id>/feuille, /devoirs/<id>…) sont des coquilles identiques pour
//   tous les identifiants : on les range sous une clé normalisée (/classes/:id/feuille)
//   et une seule copie sert pour toutes les classes. Aucune donnée personnelle
//   n'est dans ces coquilles.
// - Pas de page en cache : /offline.html.
// - Les appels à l'API (autre domaine) ne sont jamais interceptés (cookies de
//   session) ; les données sont gardées par l'application elle-même (IndexedDB).

const VERSION = "v3";
const CACHE_STATIQUE = `moyennepro-static-${VERSION}`;
const CACHE_PAGES = `moyennepro-pages-${VERSION}`;
const PAGE_HORS_LIGNE = "/offline.html";
const DELAI_RESEAU_MS = 4000;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** /classes/<uuid>/feuille?x=1 → https://hote/classes/:id/feuille */
function clePage(url) {
  const u = new URL(url);
  const chemin = u.pathname.replace(UUID, ":id");
  return u.origin + (chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin);
}

function estPage(request) {
  return (
    request.mode === "navigate" ||
    (request.headers.get("accept") || "").includes("text/html")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_STATIQUE)
      .then((cache) => cache.addAll([PAGE_HORS_LIGNE, "/manifest.json", "/icons/logo.svg"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) =>
        Promise.all(
          noms
            .filter(
              (n) =>
                n.startsWith("moyennepro-") &&
                n !== CACHE_STATIQUE &&
                n !== CACHE_PAGES
            )
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function cacheDabord(request) {
  const cache = await caches.open(CACHE_STATIQUE);
  const enCache = await cache.match(request);
  if (enCache) return enCache;
  const reponse = await fetch(request);
  if (reponse.ok) cache.put(request, reponse.clone());
  return reponse;
}

async function obsoleteEtRevalide(request) {
  const cache = await caches.open(CACHE_STATIQUE);
  const enCache = await cache.match(request);
  const misAJour = fetch(request)
    .then((reponse) => {
      if (reponse.ok) cache.put(request, reponse.clone());
      return reponse;
    })
    .catch(() => null);
  return enCache || (await misAJour) || Response.error();
}

async function pageReseauPuisCache(request) {
  const cache = await caches.open(CACHE_PAGES);
  const cle = clePage(request.url);
  const enCache = await cache.match(cle);

  let reponse = null;
  try {
    reponse = enCache
      ? await Promise.race([
          fetch(request),
          new Promise((resolve) => setTimeout(() => resolve(null), DELAI_RESEAU_MS)),
        ])
      : await fetch(request);
  } catch (e) {
    reponse = null; // réseau coupé
  }

  // Redirection du serveur : on la laisse faire telle quelle.
  if (reponse && reponse.type === "opaqueredirect") return reponse;

  if (reponse && reponse.ok) {
    if (!reponse.redirected) cache.put(cle, reponse.clone());
    return reponse;
  }
  // Réseau coupé, trop lent ou erreur serveur : la copie, si on en a une.
  if (enCache) return enCache;
  if (reponse) return reponse;
  return (await caches.match(PAGE_HORS_LIGNE)) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API et autres domaines
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheDabord(request));
  } else if (estPage(request)) {
    event.respondWith(pageReseauPuisCache(request));
  } else if (/^\/(icons\/|manifest\.json|noise\.svg)/.test(url.pathname)) {
    event.respondWith(obsoleteEtRevalide(request));
  }
});
