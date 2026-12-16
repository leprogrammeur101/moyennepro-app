import { useEffect, useState } from "react";
import { useRouter } from "next/router";

const CLE_MASQUE = "moyennepro_installation_masquee";
const SILENCE_MS = 14 * 24 * 60 * 60 * 1000;
const PAGES_PUBLIQUES = [
  "/",
  "/login",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
];

interface EvenementInstallation extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Propose d'installer l'application sur l'écran d'accueil (Android/Chrome ; consigne pour iPhone). */
export default function BandeauInstallation() {
  const router = useRouter();
  const [evenement, setEvenement] = useState<EvenementInstallation | null>(null);
  const [ios, setIos] = useState(false);
  const [masque, setMasque] = useState(true);
  const [enLigne, setEnLigne] = useState(true);

  useEffect(() => {
    const installee =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as any).standalone === true;
    const silence = Number(localStorage.getItem(CLE_MASQUE) || 0);
    const recemmentMasque = Date.now() - silence < SILENCE_MS;
    setMasque(installee || recemmentMasque);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !installee);
    setEnLigne(navigator.onLine);

    const avantInstallation = (e: Event) => {
      e.preventDefault();
      setEvenement(e as EvenementInstallation);
    };
    const installe = () => setMasque(true);
    const auRetour = () => setEnLigne(true);
    const auDepart = () => setEnLigne(false);

    window.addEventListener("beforeinstallprompt", avantInstallation);
    window.addEventListener("appinstalled", installe);
    window.addEventListener("online", auRetour);
    window.addEventListener("offline", auDepart);
    return () => {
      window.removeEventListener("beforeinstallprompt", avantInstallation);
      window.removeEventListener("appinstalled", installe);
      window.removeEventListener("online", auRetour);
      window.removeEventListener("offline", auDepart);
    };
  }, []);

  function fermer() {
    localStorage.setItem(CLE_MASQUE, String(Date.now()));
    setMasque(true);
  }

  async function installer() {
    if (!evenement) return;
    await evenement.prompt();
    const choix = await evenement.userChoice;
    setEvenement(null);
    if (choix.outcome === "dismissed") fermer();
  }

  if (masque || !enLigne || PAGES_PUBLIQUES.includes(router.pathname)) return null;
  if (!evenement && !ios) return null;

  return (
    <div
      role="dialog"
      aria-label="Installer l'application"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:max-w-sm z-40 rounded-xl border border-champagne/30 bg-obsidienne-light/95 backdrop-blur px-4 py-3 shadow-lg"
    >
      <p className="text-sm font-medium mb-0.5">Installer MoyennePro</p>
      <p className="text-xs text-ivoire/60 leading-relaxed mb-3">
        {evenement
          ? "Ouvre l'application depuis ton écran d'accueil et saisis tes notes même sans réseau."
          : "Sur iPhone : touche le bouton Partager de Safari, puis « Sur l'écran d'accueil »."}
      </p>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={fermer} className="text-xs text-ivoire/60 px-2 py-1.5">
          Plus tard
        </button>
        {evenement && (
          <button
            type="button"
            onClick={installer}
            className="rounded-lg bg-champagne text-obsidienne text-xs font-medium px-3 py-1.5"
          >
            Installer
          </button>
        )}
      </div>
    </div>
  );
}
