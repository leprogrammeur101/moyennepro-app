import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { derniereSynchro } from "../lib/horsligne";

const PAGES_PUBLIQUES = [
  "/",
  "/login",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
];

function quand(at: number | null): string | null {
  if (!at) return null;
  return new Date(at).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Prévient quand l'écran montre des données gardées sur l'appareil : réseau
 * coupé, ou serveur momentanément indisponible.
 */
export default function BandeauHorsLigne() {
  const router = useRouter();
  const [enLigne, setEnLigne] = useState(true);
  const [copieDu, setCopieDu] = useState<number | null>(null);

  useEffect(() => {
    setEnLigne(navigator.onLine);
    const auRetour = () => setEnLigne(true);
    const auDepart = () => setEnLigne(false);
    const surCopie = (e: Event) => setCopieDu((e as CustomEvent).detail?.at ?? Date.now());
    const surNavigation = () => setCopieDu(null);

    window.addEventListener("online", auRetour);
    window.addEventListener("offline", auDepart);
    window.addEventListener("moyennepro:donnees-cache", surCopie);
    router.events.on("routeChangeComplete", surNavigation);
    return () => {
      window.removeEventListener("online", auRetour);
      window.removeEventListener("offline", auDepart);
      window.removeEventListener("moyennepro:donnees-cache", surCopie);
      router.events.off("routeChangeComplete", surNavigation);
    };
  }, [router.events]);

  if (PAGES_PUBLIQUES.includes(router.pathname)) return null;
  if (enLigne && copieDu === null) return null;

  const date = quand(copieDu ?? derniereSynchro());

  return (
    <div
      role="status"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:max-w-sm z-40 rounded-xl border border-amber-400/40 bg-obsidienne-light/95 backdrop-blur px-4 py-3 text-xs leading-relaxed text-amber-300 shadow-lg"
    >
      {enLigne ? (
        <>
          Serveur momentanément indisponible
          {date ? ` — données enregistrées le ${date}` : ""}.
        </>
      ) : (
        <>
          Hors connexion{date ? ` — données enregistrées le ${date}` : ""}. Tes notes saisies sont
          gardées sur l&apos;appareil et envoyées au retour du réseau.
        </>
      )}
    </div>
  );
}
