import { useRouter } from "next/router";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  obtenirFeuille,
  enregistrerCellules,
  creerGroupeMeilleure,
  dissoudreGroupeMeilleure,
  Feuille,
  FeuilleCellule,
  FeuilleDevoir,
  FeuilleLigne,
} from "../../../lib/api";
import { useRequireAuth } from "../../../lib/useAuth";
import {
  ajouterNoteEnAttente,
  supprimerNoteEnAttente,
  makeNoteId,
  listerNotesPourClasse,
  synchroniserNotesClasse,
  PendingNote,
} from "../../../lib/offlineQueue";
import { usePeriode } from "../../../lib/periode";
import { formaterRang } from "../../../lib/rang";
import { correspondRecherche } from "../../../lib/recherche";
import BarreRechercheEleve from "../../../components/BarreRechercheEleve";
import Navbar from "../../../components/Navbar";
import BoutonRetour from "../../../components/BoutonRetour";
import { SkeletonTableau } from "../../../components/Skeleton";
import { useToast } from "../../../components/Toast";

type Statut = "ok" | "enregistrement" | "erreur";

function formater(n: number | null): string {
  return n === null ? "—" : String(n).replace(".", ",");
}

function cle(eleveId: string, devoirId: string) {
  return `${eleveId}:${devoirId}`;
}

/** Texte saisi → note, absence ou suppression. Lève une Error si invalide. */
function interpreter(
  texte: string,
  baremeMax: number
): { valeur: number | null; absent: boolean } {
  const t = texte.trim();
  if (t === "") return { valeur: null, absent: false };
  if (/^a(bs(ent)?)?$/i.test(t)) return { valeur: null, absent: true };
  const n = Number(t.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error("Note invalide.");
  if (n > baremeMax) throw new Error(`La note maximale est ${baremeMax}.`);
  return { valeur: Math.round(n * 100) / 100, absent: false };
}

function texteEnAttente(n: { valeur: number | null; absent: boolean }): string {
  return n.absent ? "A" : n.valeur === null ? "" : formater(n.valeur);
}

function signe(n: number): string {
  return `${n > 0 ? "+" : "−"}${formater(Math.abs(n))}`;
}

/** « +1 », « -0,5 », « −2 » → nombre (null si invalide). */
function lireAjustement(texte: string): number | null {
  const t = texte.trim().replace("−", "-").replace(",", ".").replace(/^\+/, "");
  if (t === "") return 0;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

interface CibleAjustement {
  ligne: FeuilleLigne;
  devoir: FeuilleDevoir;
  cellule: FeuilleCellule;
}

function ModaleAjustement({
  cible,
  onFermer,
  onEnregistrer,
  enCours,
}: {
  cible: CibleAjustement;
  onFermer: () => void;
  onEnregistrer: (ajustement: number | undefined, motif: string, ecartee: boolean) => void;
  enCours: boolean;
}) {
  const { ligne, devoir, cellule } = cible;
  const [texte, setTexte] = useState(
    cellule.ajustement !== 0 ? String(cellule.ajustement).replace(".", ",") : ""
  );
  const [motif, setMotif] = useState(cellule.motif ?? "");
  const [ecartee, setEcartee] = useState(cellule.ecartee);
  const absent = cellule.absent;

  const ajustement = lireAjustement(texte);
  const invalide = ajustement === null || ajustement < -20 || ajustement > 20;
  const apercu =
    !invalide && cellule.valeur !== null
      ? Math.min(Math.max(cellule.valeur + (ajustement ?? 0), 0), devoir.baremeMax)
      : null;

  function ajouter(delta: number) {
    const courant = lireAjustement(texte) ?? 0;
    const suivant = Math.round((courant + delta) * 100) / 100;
    setTexte(suivant === 0 ? "" : String(suivant).replace(".", ","));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4"
      onClick={onFermer}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl border border-emeraude/30 bg-carte p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-landing font-bold text-lg mb-0.5">
          {absent ? "Options de la note" : "Bonus / malus"}
        </h2>
        <p className="text-sm text-encre/74 mb-4">
          {ligne.nom} {ligne.prenom} — {devoir.nom}
          <span className="block text-xs text-encre/66">
            {absent
              ? "Absent (0)"
              : `Note saisie : ${formater(cellule.valeur)}/${devoir.baremeMax}`}
          </span>
        </p>

        {!absent && (
          <>

        <label className="block text-xs text-encre/70 mb-1">
          Points à ajouter (+) ou retirer (−)
        </label>
        <div className="flex items-center gap-2 mb-2">
          <input
            autoFocus
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            inputMode="decimal"
            placeholder="ex. +1 ou -0,5"
            className="flex-1 min-w-0 rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm focus:outline-none focus:border-emeraude/50"
          />
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {[-1, -0.5, 0.5, 1].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => ajouter(d)}
              className={`rounded-lg border px-3 py-1.5 text-sm ${
                d > 0
                  ? "border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10"
                  : "border-red-400/30 text-red-600 hover:bg-red-500/10"
              }`}
            >
              {signe(d)}
            </button>
          ))}
        </div>

        <label className="block text-xs text-encre/70 mb-1">Motif (facultatif)</label>
        <input
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          maxLength={200}
          placeholder="ex. bonne réponse au tableau, bavardage…"
          className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm mb-3 focus:outline-none focus:border-emeraude/50"
        />

        <p className="text-sm mb-4 min-h-[1.25rem]">
          {ecartee ? (
            <span className="text-encre/70">
              Cette note est écartée : elle ne compte pas dans la moyenne.
            </span>
          ) : invalide ? (
            <span className="text-red-600">Entre un nombre entre −20 et +20.</span>
          ) : apercu !== null ? (
            <>
              Note retenue :{" "}
              <span className="font-semibold text-emeraude">
                {formater(apercu)}/{devoir.baremeMax}
              </span>
              <span className="text-xs text-encre/66">
                {" "}
                (bornée entre 0 et {devoir.baremeMax})
              </span>
            </>
          ) : null}
        </p>
          </>
        )}

        <label className="flex items-start gap-2 text-sm mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={ecartee}
            onChange={(e) => setEcartee(e.target.checked)}
            className="mt-0.5 accent-emeraude"
          />
          <span>
            Écarter cette note du calcul de la moyenne
            <span className="block text-xs text-encre/66">
              Pour cet élève seulement. La note reste affichée, barrée.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap gap-2 justify-end">
          {!absent && cellule.ajustement !== 0 && (
            <button
              type="button"
              disabled={enCours}
              onClick={() => onEnregistrer(0, "", ecartee)}
              className="mr-auto text-sm text-red-600 hover:text-red-700 px-1"
            >
              Retirer
            </button>
          )}
          <button
            type="button"
            onClick={onFermer}
            className="rounded-xl border border-emeraude/30 px-4 py-2 text-sm hover:border-emeraude/40"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={(!absent && !ecartee && invalide) || enCours}
            onClick={() =>
              onEnregistrer(absent ? undefined : invalide ? undefined : ajustement ?? 0, motif, ecartee)
            }
            className="rounded-xl bg-emeraude text-craie font-medium px-4 py-2 text-sm disabled:opacity-50"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

function ModaleGroupe({
  devoirs,
  onFermer,
  onCreer,
  enCours,
}: {
  devoirs: FeuilleDevoir[];
  onFermer: () => void;
  onCreer: (ids: string[]) => void;
  enCours: boolean;
}) {
  const libres = devoirs.filter((d) => !d.groupeId);
  const [choix, setChoix] = useState<string[]>([]);
  const typeChoisi = libres.find((d) => choix.includes(d.id))?.type;

  function basculer(id: string) {
    setChoix((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4"
      onClick={onFermer}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-2xl border border-emeraude/30 bg-carte p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-landing font-bold text-lg mb-1">Garder la meilleure note</h2>
        <p className="text-sm text-encre/74 mb-4 leading-relaxed">
          Choisis au moins deux devoirs <strong>du même type</strong>. Pour chaque élève, seule
          sa meilleure note du groupe comptera dans la moyenne (une seule fois). Les autres
          restent visibles, barrées. Tu peux dissoudre le groupe à tout moment.
        </p>

        {libres.length < 2 ? (
          <p className="text-sm text-encre/70 mb-4">
            Il faut au moins deux devoirs ou interrogations qui ne sont pas déjà dans un groupe.
          </p>
        ) : (
          <ul className="space-y-1.5 mb-4">
            {libres.map((d) => {
              const bloque = !!typeChoisi && d.type !== typeChoisi;
              return (
                <li key={d.id}>
                  <label
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                      bloque
                        ? "border-emeraude/15 opacity-40"
                        : "border-emeraude/25 cursor-pointer hover:border-emeraude/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={bloque}
                      checked={choix.includes(d.id)}
                      onChange={() => basculer(d.id)}
                      className="accent-emeraude"
                    />
                    <span className="min-w-0 flex-1 truncate">{d.nom}</span>
                    <span className="text-xs text-encre/66 shrink-0">
                      /{d.baremeMax} · {d.date}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onFermer}
            className="rounded-xl border border-emeraude/30 px-4 py-2 text-sm hover:border-emeraude/40"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={choix.length < 2 || enCours}
            onClick={() => onCreer(choix)}
            className="rounded-xl bg-emeraude text-craie font-medium px-4 py-2 text-sm disabled:opacity-50"
          >
            Créer le groupe
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FeuilleDeNotes() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;
  const { periodeId, periode } = usePeriode();
  const { showToast } = useToast();

  const [feuille, setFeuille] = useState<Feuille | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [statut, setStatut] = useState<Statut>("ok");
  const [cibleAjustement, setCibleAjustement] = useState<CibleAjustement | null>(null);
  const [enregistrementAjustement, setEnregistrementAjustement] = useState(false);
  // Notes saisies hors connexion, gardées sur l'appareil : texte affiché par cellule
  const [enAttente, setEnAttente] = useState<Record<string, string>>({});
  const [enLigne, setEnLigne] = useState(true);
  const syncEnCours = useRef(false);
  const [recherche, setRecherche] = useState("");
  const rechercheRef = useRef<HTMLInputElement | null>(null);
  const [groupeOuvert, setGroupeOuvert] = useState(false);
  const [creationGroupe, setCreationGroupe] = useState(false);
  // Texte en cours de saisie, par cellule (écrase la valeur serveur tant que non enregistré)
  const [brouillons, setBrouillons] = useState<Record<string, string>>({});
  // Les enregistrements passent l'un après l'autre pour garder l'ordre des saisies
  const file = useRef<Promise<void>>(Promise.resolve());
  // Cellule dont la saisie vient d'être annulée (Échap) : le blur suivant ne l'enregistre pas
  const annulee = useRef<string | null>(null);

  const charger = useCallback(async () => {
    if (!classeId || !periodeId) return;
    const f = await obtenirFeuille(classeId as string, periodeId);
    setFeuille(f);
  }, [classeId, periodeId]);

  useEffect(() => {
    if (!classeId || !periodeId) return;
    let annule = false;
    setChargement(true);
    setErreur(null);
    setBrouillons({});
    obtenirFeuille(classeId as string, periodeId)
      .then((f) => {
        if (!annule) setFeuille(f);
      })
      .catch(() => {
        if (!annule) setErreur("Impossible de charger la feuille de notes.");
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [classeId, periodeId]);

  const lancerSync = useCallback(async () => {
    if (!classeId || syncEnCours.current || !navigator.onLine) return;
    syncEnCours.current = true;
    try {
      const { synced, errors } = await synchroniserNotesClasse(
        classeId as string,
        async (n: PendingNote) => {
          await enregistrerCellules(classeId as string, [
            { devoirId: n.devoirId, eleveId: n.eleveId, valeur: n.valeur, absent: n.absent },
          ]);
        }
      );
      if (synced.length === 0 && errors.length === 0) return;

      setEnAttente((prev) => {
        const reste = { ...prev };
        [...synced, ...errors].forEach((n) => delete reste[cle(n.eleveId, n.devoirId)]);
        return reste;
      });
      await charger();
      if (synced.length > 0) {
        showToast(
          `${synced.length} note${synced.length > 1 ? "s" : ""} synchronisée${synced.length > 1 ? "s" : ""}`,
          "success"
        );
      }
      if (errors.length > 0) {
        showToast(
          `${errors.length} note${errors.length > 1 ? "s" : ""} invalide${errors.length > 1 ? "s" : ""} non synchronisée${errors.length > 1 ? "s" : ""}`,
          "error"
        );
      }
    } catch (e) {
      console.error("Sync offline:", e);
    } finally {
      syncEnCours.current = false;
    }
  }, [classeId, charger, showToast]);

  // Reprise des notes en attente + synchronisation au retour du réseau
  useEffect(() => {
    if (!classeId) return;
    let annule = false;
    setEnLigne(navigator.onLine);

    listerNotesPourClasse(classeId as string)
      .then((pending) => {
        if (annule || pending.length === 0) return;
        setEnAttente((prev) => {
          const suivant = { ...prev };
          pending.forEach((n) => {
            suivant[cle(n.eleveId, n.devoirId)] = texteEnAttente(n);
          });
          return suivant;
        });
      })
      .catch((e) => console.error("Lecture file offline:", e))
      .finally(() => {
        if (!annule) lancerSync();
      });

    const auRetour = () => {
      setEnLigne(true);
      lancerSync();
    };
    const auDepart = () => setEnLigne(false);
    window.addEventListener("online", auRetour);
    window.addEventListener("offline", auDepart);
    return () => {
      annule = true;
      window.removeEventListener("online", auRetour);
      window.removeEventListener("offline", auDepart);
    };
  }, [classeId, lancerSync]);

  function valeurServeur(eleveId: string, devoir: FeuilleDevoir): string {
    const c = feuille?.lignes.find((l) => l.eleveId === eleveId)?.cellules[devoir.id];
    if (!c) return "";
    return c.absent ? "A" : c.valeur === null ? "" : formater(c.valeur);
  }

  function enregistrer(eleveId: string, devoir: FeuilleDevoir) {
    const k = cle(eleveId, devoir.id);
    if (annulee.current === k) {
      annulee.current = null;
      return;
    }
    const texte = brouillons[k];
    if (texte === undefined) return;

    const retirerBrouillon = () =>
      setBrouillons((prev) => {
        const { [k]: _omit, ...reste } = prev;
        return reste;
      });

    const reference = enAttente[k] ?? valeurServeur(eleveId, devoir);
    if (texte.trim().toUpperCase() === reference.toUpperCase()) {
      retirerBrouillon();
      return;
    }

    let saisie;
    try {
      saisie = interpreter(texte, devoir.baremeMax);
    } catch (e: any) {
      showToast(`${e.message} (« ${devoir.nom} » est noté sur ${devoir.baremeMax})`, "error");
      retirerBrouillon();
      return;
    }

    const mettreEnAttente = async () => {
      await ajouterNoteEnAttente({
        classeId: classeId as string,
        devoirId: devoir.id,
        eleveId,
        valeur: saisie.valeur,
        absent: saisie.absent,
      });
      setEnAttente((prev) => ({ ...prev, [k]: texteEnAttente(saisie) }));
      retirerBrouillon();
      setStatut("ok");
    };

    setStatut("enregistrement");
    file.current = file.current.then(async () => {
      try {
        if (!navigator.onLine) {
          await mettreEnAttente();
          return;
        }
        await enregistrerCellules(classeId as string, [
          { devoirId: devoir.id, eleveId, ...saisie },
        ]);
        // Une note plus récente remplace une éventuelle note en attente sur la même cellule
        await supprimerNoteEnAttente(
          makeNoteId(classeId as string, devoir.id, eleveId)
        ).catch(() => {});
        setEnAttente((prev) => {
          const { [k]: _omit, ...reste } = prev;
          return reste;
        });
        await charger(); // moyennes et rangs recalculés côté serveur
        retirerBrouillon();
        setStatut("ok");
      } catch (err: any) {
        const status = err?.response?.status;
        if (status && status >= 400 && status < 500) {
          retirerBrouillon();
          setStatut("erreur");
          showToast(
            err?.response?.data?.message || "Impossible d'enregistrer la note",
            "error"
          );
          return;
        }
        // Réseau coupé ou erreur serveur : la note est gardée sur l'appareil
        try {
          await mettreEnAttente();
        } catch {
          retirerBrouillon();
          setStatut("erreur");
          showToast("Impossible d'enregistrer la note", "error");
        }
      }
    });
  }

  async function enregistrerAjustement(
    ajustement: number | undefined,
    motif: string,
    ecartee: boolean
  ) {
    if (!cibleAjustement || !classeId) return;
    const { ligne, devoir } = cibleAjustement;
    setEnregistrementAjustement(true);
    setStatut("enregistrement");
    try {
      await enregistrerCellules(classeId as string, [
        {
          devoirId: devoir.id,
          eleveId: ligne.eleveId,
          ecartee,
          ...(ajustement !== undefined
            ? { ajustement, motif: motif.trim() || null }
            : {}),
        },
      ]);
      await charger();
      setStatut("ok");
      setCibleAjustement(null);
    } catch (err: any) {
      setStatut("erreur");
      showToast(
        err?.response?.data?.message || "Impossible d'enregistrer les modifications",
        "error"
      );
    } finally {
      setEnregistrementAjustement(false);
    }
  }

  async function creerGroupe(ids: string[]) {
    if (!classeId) return;
    setCreationGroupe(true);
    try {
      await creerGroupeMeilleure(classeId as string, ids);
      await charger();
      setGroupeOuvert(false);
      showToast("Groupe créé : la meilleure note de chaque élève sera retenue", "success");
    } catch (err: any) {
      showToast(err?.response?.data?.message || "Impossible de créer le groupe", "error");
    } finally {
      setCreationGroupe(false);
    }
  }

  async function dissoudreGroupe(groupeId: string, lettre: string) {
    if (!classeId) return;
    if (!enLigne) {
      showToast("Dissoudre un groupe demande une connexion.", "error");
      return;
    }
    if (
      !confirm(
        `Dissoudre le groupe ${lettre} ? Toutes les notes de ces devoirs compteront de nouveau normalement.`
      )
    ) {
      return;
    }
    try {
      await dissoudreGroupeMeilleure(classeId as string, groupeId);
      await charger();
      showToast("Groupe dissous", "success");
    } catch (err: any) {
      showToast(err?.response?.data?.message || "Impossible de dissoudre le groupe", "error");
    }
  }

  const lignesAffichees = useMemo(
    () => (feuille?.lignes ?? []).filter((l) => correspondRecherche(l, recherche)),
    [feuille, recherche]
  );

  /** Entrée dans la recherche : curseur sur la première case vide du premier élève trouvé. */
  function allerAuPremierResultat() {
    const premier = lignesAffichees[0];
    if (!premier || !feuille) return;
    const colonne = feuille.devoirs.findIndex((d) => {
      const k = cle(premier.eleveId, d.id);
      return !premier.cellules[d.id] && enAttente[k] === undefined && brouillons[k] === undefined;
    });
    aller(0, colonne >= 0 ? colonne : 0);
  }

  function aller(ligne: number, colonne: number) {
    document
      .querySelector<HTMLInputElement>(`[data-cell="${ligne}-${colonne}"]`)
      ?.focus();
  }

  const hrefRetour = classeId ? `/classes/${classeId}` : "/classes";
  const nbEnAttente = Object.keys(enAttente).length;

  // Lettre de chaque groupe (A, B, …) dans l'ordre d'apparition des colonnes
  const lettres = new Map<string, string>();
  for (const d of feuille?.devoirs ?? []) {
    if (d.groupeId && !lettres.has(d.groupeId)) {
      lettres.set(d.groupeId, String.fromCharCode(65 + lettres.size));
    }
  }

  return (
    <div className="min-h-screen bg-craie text-encre font-landing-sans">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-6xl mx-auto w-full">
        <BoutonRetour href={hrefRetour} label="Retour à la classe" />

        <div className="flex flex-wrap items-end justify-between gap-2 mb-1">
          <h1 className="font-landing font-bold text-xl sm:text-2xl">Feuille de notes</h1>
          <span
            className={`text-xs ${
              statut === "erreur"
                ? "text-red-600"
                : !enLigne || nbEnAttente > 0
                  ? "text-amber-700"
                  : statut === "enregistrement"
                    ? "text-emeraude"
                    : "text-encre/66"
            }`}
          >
            {!enLigne
              ? `Hors connexion${nbEnAttente > 0 ? ` — ${nbEnAttente} note${nbEnAttente > 1 ? "s" : ""} gardée${nbEnAttente > 1 ? "s" : ""} sur l'appareil` : ""}`
              : nbEnAttente > 0
                ? `${nbEnAttente} note${nbEnAttente > 1 ? "s" : ""} en attente d'envoi…`
                : statut === "enregistrement"
                  ? "Enregistrement…"
                  : statut === "erreur"
                    ? "Dernier enregistrement en échec"
                    : "Tout est enregistré ✓"}
          </span>
        </div>
        {periode && (
          <p className="text-sm text-emeraude mb-1">
            {periode.nom} · {periode.annee_scolaire}
          </p>
        )}
        <p className="text-xs text-encre/70 mb-4 leading-relaxed">
          Tape une note puis Entrée (ou ↓ / ↑ pour changer d&apos;élève). « A » = absent,
          case vide = pas de note. Le petit « ± » sur une note permet d&apos;ajouter un bonus
          ou un malus, ou d&apos;écarter cette note du calcul pour un élève.
        </p>

        {!enLigne && (
          <p className="text-xs text-amber-700/90 border border-amber-600/30 rounded-xl px-3 py-2 mb-4 leading-relaxed">
            Pas de réseau : tes notes sont gardées sur cet appareil et envoyées automatiquement
            dès le retour de la connexion. Les moyennes et rangs se mettront à jour à ce
            moment-là. Garde cette page ouverte ou reviens-y plus tard.
          </p>
        )}

        {chargement ? (
          <SkeletonTableau rows={8} />
        ) : erreur || !feuille ? (
          <p className="text-sm text-red-600">{erreur || "Feuille indisponible."}</p>
        ) : feuille.lignes.length === 0 ? (
          <p className="text-sm text-encre/70">
            Cette classe n&apos;a pas encore d&apos;élèves.{" "}
            <Link href={`/classes/${classeId}/eleves`} className="underline text-emeraude">
              Ajouter des élèves
            </Link>
          </p>
        ) : feuille.devoirs.length === 0 ? (
          <p className="text-sm text-encre/70">
            Aucun devoir ni interrogation pour cette période.{" "}
            <Link href={hrefRetour} className="underline text-emeraude">
              En créer depuis la page de la classe
            </Link>
          </p>
        ) : (
          <>
            <BarreRechercheEleve
              valeur={recherche}
              onChange={setRecherche}
              onEntree={allerAuPremierResultat}
              nbAffiches={lignesAffichees.length}
              nbTotal={feuille.lignes.length}
              inputRef={rechercheRef}
            />
            {feuille.devoirs.length >= 2 && (
              <div className="mb-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!enLigne) {
                      showToast("Regrouper des devoirs demande une connexion.", "error");
                      return;
                    }
                    setGroupeOuvert(true);
                  }}
                  className="text-sm text-emeraude border border-emeraude/30 rounded-xl px-3 py-1.5 hover:border-emeraude/60 transition-colors"
                >
                  ★ Garder la meilleure note…
                </button>
              </div>
            )}
            <div className="overflow-auto rounded-2xl border border-emeraude/20 max-h-[70vh]">
              <table className="border-separate border-spacing-0 text-sm min-w-full">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 bg-carte text-left font-medium px-3 py-2 min-w-[8.5rem] sm:min-w-[13rem] border-b border-r border-emeraude/25 shadow-[2px_0_4px_-2px_rgba(27,43,75,0.18)]">
                      Nom et Prénoms
                    </th>
                    {feuille.devoirs.map((d) => (
                      <th
                        key={d.id}
                        className="sticky top-0 z-20 bg-carte px-2 py-2 min-w-[5.5rem] text-center font-medium border-b border-emeraude/25 align-top"
                      >
                        <Link
                          href={`/devoirs/${d.id}?classeId=${classeId}`}
                          className="block max-w-[7rem] mx-auto truncate hover:text-emeraude"
                          title={`${d.nom} — ouvrir la grille de ce devoir`}
                        >
                          {d.nom}
                        </Link>
                        <span className="block text-[11px] font-normal text-encre/70">
                          /{d.baremeMax} · coeff. {formater(d.coefficient)}
                        </span>
                        <span className="block text-[11px] font-normal text-encre/66">
                          {d.date}
                        </span>
                        {d.groupeId && (
                          <button
                            type="button"
                            onClick={() =>
                              dissoudreGroupe(d.groupeId!, lettres.get(d.groupeId!) ?? "")
                            }
                            title={`Groupe ${lettres.get(d.groupeId)} : seule la meilleure note de chaque élève compte. Cliquer pour dissoudre.`}
                            className="mt-1 text-[10px] font-semibold text-emeraude border border-emeraude/40 rounded-full px-1.5 py-0.5 hover:bg-emeraude/10"
                          >
                            ★ Meilleure · {lettres.get(d.groupeId)} ✕
                          </button>
                        )}
                      </th>
                    ))}
                    <th className="sticky top-0 z-20 bg-carte px-3 py-2 min-w-[5rem] text-center font-medium text-emeraude border-b border-l border-emeraude/25">
                      Moyenne
                    </th>
                    <th className="sticky top-0 z-20 bg-carte px-3 py-2 min-w-[3.5rem] text-center font-medium border-b border-emeraude/25">
                      Rang
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lignesAffichees.map((ligne, r) => (
                    <tr key={ligne.eleveId} className="group">
                      <td className="sticky left-0 z-10 bg-craie group-hover:bg-carte px-3 py-1.5 border-b border-r border-emeraude/20 shadow-[2px_0_4px_-2px_rgba(27,43,75,0.18)] max-w-[8.5rem] sm:max-w-[13rem] truncate">
                        <Link
                          href={`/classes/${classeId}/eleves/${ligne.eleveId}`}
                          className="hover:text-emeraude"
                          title={`${ligne.nom} ${ligne.prenom}`}
                        >
                          <span className="font-medium">{ligne.nom}</span> {ligne.prenom}
                        </Link>
                      </td>
                      {feuille.devoirs.map((d, c) => {
                        const k = cle(ligne.eleveId, d.id);
                        const enAttenteCellule = enAttente[k] !== undefined;
                        const valeur = brouillons[k] ?? enAttente[k] ?? valeurServeur(ligne.eleveId, d);
                        const cellule = ligne.cellules[d.id];
                        const ajustement = cellule?.ajustement ?? 0;
                        const aUneNote = !!cellule && !enAttenteCellule;
                        const etat = cellule?.etat ?? "normale";
                        const barree = etat === "non_retenue" || etat === "ecartee";
                        return (
                          <td
                            key={d.id}
                            className="px-1.5 py-1 border-b border-emeraude/20 group-hover:bg-carte text-center"
                          >
                            <div className="relative inline-block">
                              <input
                                data-cell={`${r}-${c}`}
                                value={valeur}
                                inputMode="decimal"
                                autoComplete="off"
                                aria-label={`${ligne.nom} ${ligne.prenom} — ${d.nom}`}
                                title={
                                  enAttenteCellule
                                    ? "Gardée sur cet appareil — sera envoyée au retour du réseau"
                                    : undefined
                                }
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  setBrouillons((prev) => ({ ...prev, [k]: e.target.value }))
                                }
                                onBlur={() => enregistrer(ligne.eleveId, d)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === "ArrowDown") {
                                    e.preventDefault();
                                    if (r + 1 >= lignesAffichees.length) {
                                      // Dernier élève affiché : retour à la recherche pour enchaîner
                                      if (recherche.trim() !== "") {
                                        rechercheRef.current?.focus();
                                        rechercheRef.current?.select();
                                      } else {
                                        e.currentTarget.blur();
                                      }
                                    } else {
                                      aller(r + 1, c);
                                    }
                                  } else if (e.key === "ArrowUp") {
                                    e.preventDefault();
                                    aller(r - 1, c);
                                  } else if (e.key === "Escape") {
                                    annulee.current = k;
                                    setBrouillons((prev) => {
                                      const { [k]: _omit, ...reste } = prev;
                                      return reste;
                                    });
                                    e.currentTarget.blur();
                                  }
                                }}
                                className={`w-16 rounded-lg bg-craie border px-2 py-1.5 text-center text-sm focus:outline-none focus:border-emeraude/60 ${
                                  barree ? "line-through opacity-50" : ""
                                } ${enAttenteCellule ? "!border-amber-600/70 border-dashed" : ""} ${etat === "ecartee" ? "border-dashed" : ""} ${
                                  etat === "retenue" ? "ring-1 ring-emeraude/60" : ""
                                } ${
                                  valeur.toUpperCase() === "A"
                                    ? "border-amber-600/40 text-amber-700/90"
                                    : ajustement > 0
                                      ? "border-emerald-600/50"
                                      : ajustement < 0
                                        ? "border-red-400/50"
                                        : "border-emeraude/25"
                                }`}
                              />
                              {aUneNote && (
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => {
                                    if (!enLigne) {
                                      showToast(
                                        "Bonus, malus et notes écartées demandent une connexion.",
                                        "error"
                                      );
                                      return;
                                    }
                                    setCibleAjustement({ ligne, devoir: d, cellule });
                                  }}
                                  title={
                                    etat === "ecartee"
                                      ? "Note écartée du calcul (cliquer pour modifier)"
                                      : etat === "non_retenue"
                                        ? "Non retenue : une meilleure note du groupe compte pour cet élève"
                                        : ajustement !== 0
                                      ? `${signe(ajustement)} point(s)${
                                          cellule.motif ? ` — ${cellule.motif}` : ""
                                        } → note retenue : ${formater(cellule.valeurRetenue)}/${d.baremeMax}`
                                      : "Ajouter un bonus ou un malus"
                                  }
                                  className={`absolute -top-2 -right-2 min-w-[1.25rem] h-5 px-1 rounded-full border text-[10px] font-semibold leading-none flex items-center justify-center ${
                                    etat === "ecartee"
                                      ? "bg-craie text-encre/74 border-encre/30"
                                      : ajustement > 0
                                      ? "bg-emerald-600 text-white border-emerald-500"
                                      : ajustement < 0
                                        ? "bg-red-500 text-white border-red-400"
                                        : "bg-craie text-emeraude border-emeraude/30 hover:text-emeraude"
                                  }`}
                                >
                                  {etat === "ecartee" ? "⊘" : ajustement !== 0 ? signe(ajustement) : "±"}
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-1.5 border-b border-l border-emeraude/20 text-center font-semibold text-emeraude group-hover:bg-carte">
                        {formater(ligne.moyenne)}
                      </td>
                      <td className="px-3 py-1.5 border-b border-emeraude/20 text-center text-encre/82 group-hover:bg-carte">
                        <span title={ligne.exaequo ? "Ex æquo : même moyenne qu'au moins un autre élève" : undefined}>
                          {formaterRang(ligne.rang, ligne.exaequo)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-encre/70 mt-3 leading-relaxed">
              Complétude de la saisie : {feuille.completude}%
              {feuille.completude < 100 &&
                " — le rang s'affichera une fois toutes les notes saisies."}
            </p>
          </>
        )}
      </main>

      {groupeOuvert && feuille && (
        <ModaleGroupe
          devoirs={feuille.devoirs}
          onFermer={() => setGroupeOuvert(false)}
          onCreer={creerGroupe}
          enCours={creationGroupe}
        />
      )}

      {cibleAjustement && (
        <ModaleAjustement
          cible={cibleAjustement}
          onFermer={() => setCibleAjustement(null)}
          onEnregistrer={enregistrerAjustement}
          enCours={enregistrementAjustement}
        />
      )}
    </div>
  );
}
