import { useEffect, useRef, useState } from "react";

/** La reconnaissance vocale du navigateur (Chrome sur Android, Safari récent, Chrome/Edge sur ordinateur). */
export function dicteeSupportee(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as any;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * Écoute le micro tant que `actif` est vrai et appelle `onPhrase` à chaque
 * phrase comprise, avec les différentes transcriptions possibles (la meilleure
 * d'abord). L'écoute redémarre toute seule quand le navigateur la coupe.
 */
export function useDictee(actif: boolean, onPhrase: (alternatives: string[]) => void) {
  const [ecoute, setEcoute] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const rappel = useRef(onPhrase);
  rappel.current = onPhrase;

  useEffect(() => {
    if (!actif) return;
    const w = window as any;
    const Reconnaissance = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Reconnaissance) {
      setErreur("La dictée n'est pas disponible sur ce navigateur.");
      return;
    }

    let arret = false;
    let reco: any = null;
    let relance: ReturnType<typeof setTimeout> | undefined;
    let derniere = { texte: "", at: 0 };

    const demarrer = () => {
      reco = new Reconnaissance();
      reco.lang = "fr-FR";
      reco.continuous = true;
      reco.interimResults = false;
      reco.maxAlternatives = 3;

      reco.onstart = () => {
        setEcoute(true);
        setErreur(null);
      };
      reco.onresult = (e: any) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const resultat = e.results[i];
          if (!resultat.isFinal) continue;
          const alternatives: string[] = Array.from(
            { length: resultat.length },
            (_, k) => resultat[k].transcript as string
          );
          const maintenant = Date.now();
          // Certains navigateurs répètent une même phrase : on l'ignore si elle revient tout de suite
          if (alternatives[0] === derniere.texte && maintenant - derniere.at < 600) continue;
          derniere = { texte: alternatives[0], at: maintenant };
          rappel.current(alternatives);
        }
      };
      reco.onerror = (e: any) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          arret = true;
          setErreur(
            "Le micro est bloqué. Autorise-le dans les réglages du navigateur (cadenas à côté de l'adresse), puis rouvre la dictée."
          );
        } else if (e.error === "audio-capture") {
          arret = true;
          setErreur("Aucun micro détecté sur cet appareil.");
        } else if (e.error === "network") {
          setErreur("La dictée demande une connexion internet.");
        }
      };
      reco.onend = () => {
        setEcoute(false);
        if (!arret) relance = setTimeout(demarrer, 300);
      };
      try {
        reco.start();
      } catch {
        /* déjà démarré */
      }
    };

    demarrer();
    return () => {
      arret = true;
      if (relance) clearTimeout(relance);
      try {
        reco?.abort();
      } catch {
        /* ignoré */
      }
      setEcoute(false);
    };
  }, [actif]);

  return { ecoute, erreur };
}
