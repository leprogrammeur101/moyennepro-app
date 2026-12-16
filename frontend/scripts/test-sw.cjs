const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

// --- Simulation minimale de l'environnement d'un service worker
class Reponse {
  constructor(corps, { status = 200, type = "basic", redirected = false } = {}) {
    this.corps = corps; this.status = status; this.ok = status >= 200 && status < 300;
    this.type = type; this.redirected = redirected;
  }
  clone() { return new Reponse(this.corps, this); }
  static error() { return new Reponse("ERREUR", { status: 0, type: "error" }); }
}
class Requete {
  constructor(url, { method = "GET", mode = "cors", accept = "*/*" } = {}) {
    this.url = url; this.method = method; this.mode = mode;
    this.headers = { get: (n) => (n.toLowerCase() === "accept" ? accept : null) };
  }
}
const stockage = {}; // nom du cache → Map(cle → Response)
const cleDe = (r) => (typeof r === "string" ? r : r.url);
const caches = {
  open: async (nom) => {
    stockage[nom] = stockage[nom] || new Map();
    const m = stockage[nom];
    return {
      match: async (r) => m.get(cleDe(r)),
      put: async (r, rep) => { m.set(cleDe(r), rep); },
      addAll: async (urls) => urls.forEach((u) => m.set("https://app.test" + u, new Reponse("precache:" + u))),
    };
  },
  match: async (r) => {
    for (const m of Object.values(stockage)) {
      const v = m.get(cleDe(r)) || m.get("https://app.test" + cleDe(r));
      if (v) return v;
    }
  },
  keys: async () => Object.keys(stockage),
  delete: async (n) => { delete stockage[n]; return true; },
};
let reseau = (req) => new Reponse("réseau:" + req.url);
const ecouteurs = {};
const self = {
  location: { origin: "https://app.test" },
  addEventListener: (t, f) => (ecouteurs[t] = f),
  skipWaiting: async () => {},
  clients: { claim: async () => {} },
};
const contexte = { self, caches, fetch: (r) => Promise.resolve().then(() => reseau(r)), Response: Reponse, URL, Promise, setTimeout, clearTimeout };
vm.createContext(contexte);
vm.runInContext(fs.readFileSync("public/sw.js", "utf8"), contexte);

async function appeler(req) {
  let repondu;
  ecouteurs.fetch({ request: req, respondWith: (p) => (repondu = p) });
  return repondu ? await repondu : undefined; // undefined = non intercepté
}

(async () => {
  await ecouteurs.install({ waitUntil: (p) => p });
  await (async () => { let p; ecouteurs.install({ waitUntil: (x) => (p = x) }); await p; })();

  // 1. Non interceptés : POST, autre domaine, /api/
  assert.strictEqual(await appeler(new Requete("https://app.test/x", { method: "POST" })), undefined);
  assert.strictEqual(await appeler(new Requete("https://api.render.com/api/classes")), undefined);
  assert.strictEqual(await appeler(new Requete("https://app.test/api/classes")), undefined);
  console.log("ok  POST, API externe et /api/ non interceptés");

  // 2. Fichiers statiques : réseau une fois, puis cache même hors-ligne
  const chunk = new Requete("https://app.test/_next/static/chunks/abc.js");
  assert.strictEqual((await appeler(chunk)).corps, "réseau:" + chunk.url);
  reseau = () => { throw new Error("hors ligne"); };
  assert.strictEqual((await appeler(chunk)).corps, "réseau:" + chunk.url);
  console.log("ok  fichier statique servi depuis le cache hors-ligne");

  // 3. Page : en ligne → cache sous clé normalisée ; hors-ligne → même coquille pour un autre id
  reseau = (r) => new Reponse("html:" + r.url);
  const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
  const pageA = new Requete(`https://app.test/classes/${A}/feuille?x=1`, { mode: "navigate", accept: "text/html" });
  assert.strictEqual((await appeler(pageA)).corps, "html:" + pageA.url);
  assert.ok(stockage["moyennepro-pages-v2"].has("https://app.test/classes/:id/feuille"));
  reseau = () => { throw new Error("hors ligne"); };
  const pageB = new Requete(`https://app.test/classes/${B}/feuille`, { mode: "navigate", accept: "text/html" });
  assert.strictEqual((await appeler(pageB)).corps, "html:" + pageA.url);
  console.log("ok  coquille mise en cache sous /classes/:id/feuille et servie pour une autre classe hors-ligne");

  // 4. Page jamais vue, hors-ligne → page de secours
  const inconnue = new Requete("https://app.test/profil", { mode: "navigate", accept: "text/html" });
  assert.strictEqual((await appeler(inconnue)).corps, "precache:/offline.html");
  console.log("ok  page inconnue hors-ligne → /offline.html");

  // 5. Erreur serveur 503 avec copie en cache → copie ; sans copie → la réponse du serveur
  reseau = () => new Reponse("indispo", { status: 503 });
  assert.strictEqual((await appeler(pageB)).corps, "html:" + pageA.url);
  assert.strictEqual((await appeler(inconnue)).status, 503);
  console.log("ok  503 : copie si disponible, sinon réponse serveur");

  // 6. Redirection (opaqueredirect) transmise telle quelle, jamais mise en cache
  reseau = () => new Reponse("", { status: 0, type: "opaqueredirect" });
  const racine = new Requete("https://app.test/", { mode: "navigate", accept: "text/html" });
  assert.strictEqual((await appeler(racine)).type, "opaqueredirect");
  assert.ok(!stockage["moyennepro-pages-v2"].has("https://app.test/"));
  console.log("ok  redirection non mise en cache");

  // 7. Pas de copie d'une page redirigée (redirected=true)
  reseau = () => new Reponse("page-finale", { redirected: true });
  await appeler(new Requete("https://app.test/ancien", { mode: "navigate", accept: "text/html" }));
  assert.ok(!stockage["moyennepro-pages-v2"].has("https://app.test/ancien"));
  console.log("ok  réponse redirigée non mise en cache");

  // 8. fetch() de préchargement (mode cors + Accept html) traité comme une page
  reseau = (r) => new Reponse("html:" + r.url);
  const prefetch = new Requete(`https://app.test/devoirs/${A}`, { mode: "cors", accept: "text/html" });
  await appeler(prefetch);
  assert.ok(stockage["moyennepro-pages-v2"].has("https://app.test/devoirs/:id"));
  console.log("ok  préchargement par fetch() stocké comme page");

  // 9. Activation : supprime les anciens caches moyennepro-*, garde les autres
  stockage["moyennepro-v1"] = new Map(); stockage["autre-app"] = new Map();
  let fin; ecouteurs.activate({ waitUntil: (p) => (fin = p) }); await fin;
  assert.ok(!stockage["moyennepro-v1"] && stockage["autre-app"] && stockage["moyennepro-pages-v2"]);
  console.log("ok  anciens caches supprimés à l'activation");
  console.log("\nTous les scénarios du service worker passent.");
})().catch((e) => { console.error("ECHEC", e); process.exit(1); });
