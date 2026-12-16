import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from "react";
import { useRouter } from "next/router";
import { listerPeriodes, Periode } from "./api";
import { estConnecte } from "./useAuth";
import { prechargerHorsLigne } from "./horsligne";

const CLE_STOCKAGE = "moyennepro_periode";

interface ContextePeriode {
  periodes: Periode[];
  /** Période sélectionnée ("" tant que la liste n'est pas chargée). */
  periodeId: string;
  periode: Periode | undefined;
  chargement: boolean;
  choisirPeriode: (id: string) => void;
}

const Contexte = createContext<ContextePeriode>({
  periodes: [],
  periodeId: "",
  periode: undefined,
  chargement: true,
  choisirPeriode: () => {},
});

/** Trimestre en cours d'après la date du jour (à défaut, le plus récent commencé). */
function periodeParDefaut(liste: Periode[]): Periode | undefined {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  return (
    liste.find((p) => p.date_debut <= aujourdhui && aujourdhui <= p.date_fin) ||
    [...liste].reverse().find((p) => p.date_debut <= aujourdhui) ||
    liste[0]
  );
}

export function PeriodeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [periodes, setPeriodes] = useState<Periode[]>([]);
  const [periodeId, setPeriodeId] = useState("");
  const [chargement, setChargement] = useState(true);

  // Charge les trimestres dès qu'une session existe (login inclus : on
  // réévalue à chaque changement de page tant que la liste est vide).
  useEffect(() => {
    if (periodes.length > 0 || !estConnecte()) return;
    let annule = false;
    listerPeriodes()
      .then((liste) => {
        if (annule) return;
        setPeriodes(liste);
        const memorisee = localStorage.getItem(CLE_STOCKAGE);
        const choix =
          liste.find((p) => p.id === memorisee) || periodeParDefaut(liste);
        setPeriodeId(choix?.id || "");
      })
      .catch(() => {})
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [router.pathname, periodes.length]);

  // Prépare le mode hors-ligne : données du trimestre actif + pages de l'app.
  // Lancé un peu après l'affichage pour ne pas ralentir la page, puis à chaque retour du réseau.
  useEffect(() => {
    if (!periodeId) return;
    const lancer = () => prechargerHorsLigne(periodeId);
    const minuteur = setTimeout(lancer, 3000);
    window.addEventListener("online", lancer);
    return () => {
      clearTimeout(minuteur);
      window.removeEventListener("online", lancer);
    };
  }, [periodeId]);

  const choisirPeriode = useCallback((id: string) => {
    setPeriodeId(id);
    try {
      localStorage.setItem(CLE_STOCKAGE, id);
    } catch {
      /* stockage indisponible : le choix reste valable pour la session */
    }
  }, []);

  const valeur = useMemo(
    () => ({
      periodes,
      periodeId,
      periode: periodes.find((p) => p.id === periodeId),
      chargement,
      choisirPeriode,
    }),
    [periodes, periodeId, chargement, choisirPeriode]
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function usePeriode(): ContextePeriode {
  return useContext(Contexte);
}
