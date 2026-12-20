import { useRouter } from "next/router";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  obtenirGrilleSaisie,
  enregistrerNotes,
  LigneSaisie,
} from "../../lib/api";
import { useRequireAuth } from "../../lib/useAuth";
import Navbar from "../../components/Navbar";
import BoutonRetour from "../../components/BoutonRetour";
import { Skeleton, SkeletonTableau } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import {
  ajouterNoteEnAttente,
  listerNotesPourDevoir,
  synchroniserNotesDevoir,
} from "../../lib/offlineQueue";
import { correspondRecherche } from "../../lib/recherche";
import BarreRechercheEleve from "../../components/BarreRechercheEleve";
import PanneauDictee from "../../components/PanneauDictee";
import { dicteeSupportee } from "../../lib/useDictee";

type StatutLigne = "idle" | "saving" | "saved" | "pending" | "error";

export default function SaisieNotes() {
  useRequireAuth();
  const router = useRouter();
  const { devoirId, classeId } = router.query;
  const { showToast } = useToast();

  const [nomDevoir, setNomDevoir] = useState("");
  const [baremeMax, setBaremeMax] = useState(20);
  const [lignes, setLignes] = useState<LigneSaisie[]>([]);
  /** Texte brut saisi par l'utilisateur (supporte virgule/point et états intermédiaires type "12.") */
  const [textesNotes, setTextesNotes] = useState<Record<string, string>>({});
  const [chargement, setChargement] = useState(true);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const [enregistrement, setEnregistrement] = useState(false);
  const [statuts, setStatuts] = useState<Record<string, StatutLigne>>({});

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [dicteeOuverte, setDicteeOuverte] = useState(false);
  const [recherche, setRecherche] = useState("");
  const rechercheRef = useRef<HTMLInputElement | null>(null);
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {}
  );
  const syncEnCours = useRef(false);

  // Nettoyer les sauvegardes différées encore en attente au démontage.
  useEffect(() => {
    const timers = debounceTimers.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  /** Parse une saisie note (accepte virgule ou point comme séparateur décimal). */
  function parseValeurNote(texte: string): number | null {
    const t = texte.trim().replace(/\s/g, "");
    if (t === "" || t === "." || t === ",") return null;
    const normalized = t.replace(",", ".");
    // Autoriser un point/virgule final pendant la frappe (ex. "12.")
    if (normalized.endsWith(".")) {
      const base = normalized.slice(0, -1);
      if (base === "") return null;
      const n = Number(base);
      return Number.isNaN(n) ? null : n;
    }
    const n = Number(normalized);
    return Number.isNaN(n) ? null : n;
  }

  function formatValeurAffichage(valeur: number | null): string {
    if (valeur === null || valeur === undefined) return "";
    // Afficher avec point (standard JS) ; l'utilisateur peut retaper une virgule
    return String(valeur);
  }

  useEffect(() => {
    if (!devoirId || !classeId) return;

    setChargement(true);
    setErreurChargement(null);

    obtenirGrilleSaisie(classeId as string, devoirId as string)
      .then((grille) => {
        setNomDevoir(grille.devoir.nom);
        setBaremeMax(grille.devoir.baremeMax);
        setLignes(grille.lignes);
        const textes: Record<string, string> = {};
        grille.lignes.forEach((l) => {
          textes[l.eleveId] = formatValeurAffichage(l.valeur);
        });
        setTextesNotes(textes);
      })
      .catch((err: any) => {
        console.error("Erreur chargement grille:", err);
        setErreurChargement(
          err?.response?.data?.message ||
            "Impossible de charger la grille de saisie."
        );
      })
      .finally(() => {
        setChargement(false);
      });
  }, [devoirId, classeId]);

  useEffect(() => {
    const cId = typeof classeId === "string" ? classeId : undefined;
    const dId = typeof devoirId === "string" ? devoirId : undefined;
    if (!cId || !dId) return;

    let cancelled = false;

    async function restaurerEtSync() {
      try {
        const pending = await listerNotesPourDevoir(cId!, dId!);
        if (cancelled) return;
        if (pending.length > 0) {
          setStatuts((prev) => {
            const next = { ...prev };
            pending.forEach((n) => {
              next[n.eleveId] = "pending";
            });
            return next;
          });
        }
      } catch (e) {
        console.error("Lecture file offline:", e);
      }

      if (!navigator.onLine) return;
      await lancerSync(cId!, dId!);
    }

    async function lancerSync(cId: string, dId: string) {
      if (syncEnCours.current || !navigator.onLine) return;
      syncEnCours.current = true;

      try {
        const { synced, errors } = await synchroniserNotesDevoir(
          cId,
          dId,
          async (note) => {
            await enregistrerNotes(note.classeId, note.devoirId, [
              {
                eleveId: note.eleveId,
                valeur: note.valeur,
                absent: note.absent,
              },
            ]);
          }
        );

        if (cancelled) return;

        setStatuts((prev) => {
          const next = { ...prev };
          synced.forEach((id) => {
            next[id] = "saved";
          });
          errors.forEach((id) => {
            next[id] = "error";
          });
          return next;
        });

        if (synced.length > 0) {
          showToast(
            `${synced.length} note${synced.length > 1 ? "s" : ""} synchronisée${synced.length > 1 ? "s" : ""}`,
            "success"
          );
          const grille = await obtenirGrilleSaisie(cId, dId);
          if (!cancelled) {
            setLignes(grille.lignes);
            setLignes(grille.lignes);
            const textes: Record<string, string> = {};
            grille.lignes.forEach((l) => {
              textes[l.eleveId] = formatValeurAffichage(l.valeur);
            });
            setTextesNotes(textes);
          }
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
    }

    restaurerEtSync();

    function onOnline() {
      if (cId && dId) lancerSync(cId, dId);
    }
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [devoirId, classeId, showToast]);

  const notesSaisies = lignes.filter(
    (l) => !l.absent && l.valeur !== null && l.valeur !== undefined
  ).length;
  const totalEleves = lignes.length;
  const progression = totalEleves > 0 ? (notesSaisies / totalEleves) * 100 : 0;
  const estComplet = notesSaisies === totalEleves && totalEleves > 0;

  /** Statistiques de la note (devoir) — calculées en direct depuis la grille */
  const stats = useMemo(() => {
    const absents = lignes.filter((l) => l.absent).length;

    // Notes réellement saisies (hors absents) → min / max / réussite
    const notesSaisiesValeurs: number[] = [];
    // Toutes les notes comptées dans la moyenne (absents = 0)
    const pourMoyenne: number[] = [];

    for (const l of lignes) {
      if (l.absent) {
        pourMoyenne.push(0);
      } else if (l.valeur !== null && l.valeur !== undefined) {
        const v = Number(l.valeur);
        notesSaisiesValeurs.push(v);
        pourMoyenne.push(v);
      }
    }

    if (pourMoyenne.length === 0) {
      return {
        absents,
        notesComptees: 0,
        notesSaisiesCount: 0,
        moyenne: null as number | null,
        min: null as number | null,
        max: null as number | null,
        nbReussite: 0,
        reussite: null as number | null,
      };
    }

    const somme = pourMoyenne.reduce((a, b) => a + b, 0);
    const moyenne = Math.round((somme / pourMoyenne.length) * 100) / 100;

    let min: number | null = null;
    let max: number | null = null;
    let nbReussite = 0;
    let reussite: number | null = null;

    if (notesSaisiesValeurs.length > 0) {
      min = Math.min(...notesSaisiesValeurs);
      max = Math.max(...notesSaisiesValeurs);
      const seuil = baremeMax / 2;
      nbReussite = notesSaisiesValeurs.filter((v) => v >= seuil).length;
      reussite =
        Math.round((nbReussite / notesSaisiesValeurs.length) * 1000) / 10;
    }

    return {
      absents,
      notesComptees: pourMoyenne.length,
      notesSaisiesCount: notesSaisiesValeurs.length,
      moyenne,
      min,
      max,
      nbReussite,
      reussite,
    };
  }, [lignes, baremeMax]);

  const sauvegarderNote = useCallback(
    async (ligne: LigneSaisie) => {
      if (!devoirId || !classeId) return;

      setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "saving" }));

      const payload = {
        eleveId: ligne.eleveId,
        // null = supprimer la note (champ vidé), jamais 0 par défaut.
        valeur: ligne.valeur,
        absent: ligne.absent,
      };

      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          await ajouterNoteEnAttente({
            classeId: classeId as string,
            devoirId: devoirId as string,
            ...payload,
          });
          setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "pending" }));
          return;
        }

        await enregistrerNotes(classeId as string, devoirId as string, [
          payload,
        ]);
        setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "saved" }));

        setTimeout(() => {
          setStatuts((prev) =>
            prev[ligne.eleveId] === "saved"
              ? { ...prev, [ligne.eleveId]: "idle" }
              : prev
          );
        }, 2000);
      } catch (err: any) {
        const status = err?.response?.status;
        const message = err?.response?.data?.message;

        if (status && status >= 400 && status < 500) {
          setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "error" }));
          showToast(message || "Note invalide", "error");
          return;
        }

        try {
          await ajouterNoteEnAttente({
            classeId: classeId as string,
            devoirId: devoirId as string,
            ...payload,
          });
          setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "pending" }));
        } catch {
          setStatuts((prev) => ({ ...prev, [ligne.eleveId]: "error" }));
          showToast("Impossible d'enregistrer la note", "error");
        }
      }
    },
    [devoirId, classeId, showToast]
  );

  function planifierSauvegarde(ligne: LigneSaisie) {
    const id = ligne.eleveId;
    if (debounceTimers.current[id]) {
      clearTimeout(debounceTimers.current[id]);
    }
    debounceTimers.current[id] = setTimeout(() => {
      sauvegarderNote(ligne);
    }, 800);
  }

  function modifierValeur(eleveId: string, valeur: string) {
    // Accepter chiffres, un seul séparateur décimal (point ou virgule), et état intermédiaire
    const filtre = valeur.replace(/[^\d.,]/g, "");
    // Un seul séparateur décimal
    let nettoye = "";
    let separateurVu = false;
    for (const c of filtre) {
      if (c === "." || c === ",") {
        if (separateurVu) continue;
        separateurVu = true;
        nettoye += c;
      } else {
        nettoye += c;
      }
    }

    setTextesNotes((prev) => ({ ...prev, [eleveId]: nettoye }));

    const ligne = lignes.find((l) => l.eleveId === eleveId);
    if (!ligne) return;

    const nombre = parseValeurNote(nettoye);
    const enCours = nettoye.endsWith(".") || nettoye.endsWith(",");

    // « 12. » / « 12, » = saisie incomplète : on affiche la valeur sans
    // sauvegarder tant que l'utilisateur n'a pas terminé.
    if (enCours) {
      setLignes((prev) =>
        prev.map((l) => (l.eleveId === eleveId ? { ...l, valeur: nombre } : l))
      );
      return;
    }

    const ligneMaj: LigneSaisie = { ...ligne, valeur: nombre };
    setLignes((prev) =>
      prev.map((l) => (l.eleveId === eleveId ? ligneMaj : l))
    );

    // nombre === null (champ vidé) → le backend supprime la note : on
    // n'écrit jamais 0 à la place d'une note effacée.
    if (!ligneMaj.absent) {
      planifierSauvegarde(ligneMaj);
    }
  }

  function basculerAbsent(eleveId: string) {
    const ligne = lignes.find((l) => l.eleveId === eleveId);
    if (!ligne) return;

    const absent = !ligne.absent;
    const ligneMaj: LigneSaisie = {
      ...ligne,
      absent,
      valeur: absent ? null : ligne.valeur,
    };

    setLignes((prev) =>
      prev.map((l) => (l.eleveId === eleveId ? ligneMaj : l))
    );
    if (absent) {
      setTextesNotes((prev) => ({ ...prev, [eleveId]: "" }));
    }
    planifierSauvegarde(ligneMaj);
  }

  /** Note donnée par la voix : enregistrée tout de suite, sans attendre la saisie différée. */
  function enregistrerDictee(eleveId: string, valeur: number | null, absent: boolean) {
    const ligne = lignes.find((l) => l.eleveId === eleveId);
    if (!ligne) return;
    if (debounceTimers.current[eleveId]) clearTimeout(debounceTimers.current[eleveId]);
    const ligneMaj: LigneSaisie = { ...ligne, valeur, absent };
    setLignes((prev) => prev.map((l) => (l.eleveId === eleveId ? ligneMaj : l)));
    setTextesNotes((prev) => ({
      ...prev,
      [eleveId]: valeur === null ? "" : formatValeurAffichage(valeur),
    }));
    sauvegarderNote(ligneMaj);
  }

  function ouvrirDictee() {
    if (!dicteeSupportee()) {
      showToast(
        "La dictée n'est pas disponible sur ce navigateur. Utilise Google Chrome sur Android.",
        "error"
      );
      return;
    }
    if (lignes.length === 0) return;
    setDicteeOuverte(true);
  }

  const lignesAffichees = useMemo(
    () => lignes.filter((l) => correspondRecherche(l, recherche)),
    [lignes, recherche]
  );

  /** Entrée dans la recherche : curseur sur la case de note du premier élève trouvé. */
  function allerAuPremierResultat() {
    const premier = lignesAffichees[0];
    if (!premier) return;
    const champ = inputRefs.current[0];
    if (champ && !champ.disabled) {
      champ.focus();
      champ.select();
    }
  }

  function handleKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>,
    index: number
  ) {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const next =
        index + 1 < lignesAffichees.length ? inputRefs.current[index + 1] : null;
      if (next) {
        next.focus();
        next.select();
      } else if (e.key === "Enter" && recherche.trim() !== "") {
        // Dernier élève affiché : retour à la recherche pour enchaîner avec le suivant
        rechercheRef.current?.focus();
        rechercheRef.current?.select();
      }
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = inputRefs.current[index - 1];
      if (prev) {
        prev.focus();
        prev.select();
      }
    }
  }

  async function enregistrerTout() {
    if (!devoirId || !classeId) return;

    if (lignes.length === 0) {
      showToast("Aucun élève dans cette classe.", "info");
      return;
    }

    // Une valeur null = « pas de note » : le backend ne crée rien et supprime
    // la note existante si le champ a été vidé. On n'envoie donc jamais 0
    // pour un champ vide.
    if (lignes.some((l) => l.valeur !== null && !Number.isFinite(l.valeur))) {
      showToast("Corrige les notes invalides avant d'enregistrer.", "error");
      return;
    }

    setEnregistrement(true);
    try {
      await enregistrerNotes(
        classeId as string,
        devoirId as string,
        lignes.map((l) => ({
          eleveId: l.eleveId,
          valeur: l.valeur,
          absent: l.absent,
        }))
      );
      setStatuts((prev) => {
        const next = { ...prev };
        lignes.forEach((l) => {
          next[l.eleveId] = "saved";
        });
        return next;
      });
      const n = lignes.filter(
        (l) => l.absent || l.valeur !== null
      ).length;
      showToast(
        n > 0
          ? `${n} note${n > 1 ? "s" : ""} enregistrée${n > 1 ? "s" : ""}`
          : "Notes mises à jour",
        "success"
      );
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Erreur lors de l'enregistrement",
        "error"
      );
    } finally {
      setEnregistrement(false);
    }
  }

  function iconeStatut(eleveId: string) {
    const s = statuts[eleveId] || "idle";
    if (s === "saving")
      return <span className="text-encre/66 text-xs">💾</span>;
    if (s === "saved") return <span className="text-emeraude text-xs">✓</span>;
    if (s === "pending")
      return <span className="text-amber-700 text-xs">⏳</span>;
    if (s === "error") return <span className="text-red-600 text-xs">⚠</span>;
    return null;
  }

  if (chargement) {
    return (
      <div className="min-h-screen bg-craie text-encre font-landing-sans">
        <Navbar />
        <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
          <Skeleton className="h-4 w-32 mb-6" />
          <Skeleton className="h-8 w-52 mb-2" />
          <Skeleton className="h-4 w-24 mb-6" />
          <div className="mb-6">
            <div className="flex justify-between mb-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
          <SkeletonTableau rows={10} />
        </main>
      </div>
    );
  }

  if (erreurChargement) {
    return (
      <div className="min-h-screen bg-craie text-encre font-landing-sans">
        <Navbar />
        <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
          <BoutonRetour
            href={classeId ? `/classes/${classeId}` : "/dashboard"}
            label="Retour"
          />
          <p className="text-red-600 text-sm mb-4">{erreurChargement}</p>
          <button
            onClick={() => router.reload()}
            className="rounded-xl border border-emeraude/30 px-4 py-2 text-sm hover:border-emeraude/40"
          >
            Réessayer
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-craie text-encre font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
        <BoutonRetour
          href={`/classes/${classeId}`}
          label="Retour à la classe"
        />

        <h1 className="font-landing font-bold text-2xl mb-1">{nomDevoir}</h1>
        <p className="text-sm text-encre/70 mb-6">Noté sur {baremeMax}</p>

        {totalEleves > 0 && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-encre/88">
                {notesSaisies} / {totalEleves} notes saisies
              </p>
              {estComplet && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emeraude/15 text-emeraude border border-emeraude/40">
                  ✓ Complet
                </span>
              )}
            </div>
            <div className="w-full h-2 bg-craie/80 rounded-full overflow-hidden border border-emeraude/30">
              <div
                className="h-full bg-emeraude transition-all duration-300 ease-out"
                style={{ width: `${progression}%` }}
              />
            </div>
            <p className="text-xs text-encre/66 mt-2">
              Sauvegarde automatique activée
            </p>
          </div>
        )}

        {/* Statistiques de la note */}
        {stats.notesComptees > 0 && (
          <div className="mb-6 rounded-2xl border border-emeraude/25 bg-carte/60 p-4">
            <p className="text-xs uppercase tracking-wider text-emeraude mb-3 font-medium">
              Statistiques de la note
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-craie/50 border border-emeraude/20 px-3 py-2.5">
                <p className="text-[11px] text-encre/70 mb-0.5">Moyenne</p>
                <p className="text-lg font-semibold text-emeraude tabular-nums">
                  {stats.moyenne !== null ? stats.moyenne.toFixed(2) : "—"}
                  <span className="text-xs text-encre/66 font-normal ml-1">
                    /{baremeMax}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-craie/50 border border-emeraude/20 px-3 py-2.5">
                <p className="text-[11px] text-encre/70 mb-0.5">Min / Max</p>
                <p className="text-lg font-semibold text-encre tabular-nums">
                  {stats.min !== null ? stats.min : "—"}
                  <span className="text-encre/66 mx-1">/</span>
                  {stats.max !== null ? stats.max : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-craie/50 border border-emeraude/20 px-3 py-2.5">
                <p className="text-[11px] text-encre/70 mb-0.5">Réussite</p>
                <p className="text-lg font-semibold text-encre tabular-nums">
                  {stats.notesSaisiesCount > 0 ? (
                    <>
                      {stats.nbReussite}
                      <span className="text-encre/66 font-normal mx-0.5">
                        /
                      </span>
                      {stats.notesSaisiesCount}
                    </>
                  ) : (
                    "—"
                  )}
                </p>
                <p className="text-[10px] text-encre/66 mt-0.5">
                  {stats.reussite !== null ? `${stats.reussite}%` : ""} ≥{" "}
                  {baremeMax / 2}
                </p>
              </div>
              <div className="rounded-xl bg-craie/50 border border-emeraude/20 px-3 py-2.5">
                <p className="text-[11px] text-encre/70 mb-0.5">Absents</p>
                <p className="text-lg font-semibold text-encre tabular-nums">
                  {stats.absents}
                  <span className="text-xs text-encre/66 font-normal ml-1">
                    / {totalEleves}
                  </span>
                </p>
              </div>
            </div>
            {stats.absents > 0 && (
              <p className="text-[11px] text-encre/66 mt-3">
                Les absents comptent pour 0 dans la moyenne de la note.
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={ouvrirDictee}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-orange bg-orange/10 px-5 py-3.5 text-base font-extrabold active:scale-[0.99] transition-transform"
        >
          <span aria-hidden="true" className="text-xl">🎤</span>
          Dicter les notes à voix haute
        </button>

        <BarreRechercheEleve
          valeur={recherche}
          onChange={setRecherche}
          onEntree={allerAuPremierResultat}
          nbAffiches={lignesAffichees.length}
          nbTotal={lignes.length}
          inputRef={rechercheRef}
        />

        <div className="overflow-x-auto -mx-4 px-4 mb-4">
          <table className="w-full min-w-[320px] text-sm border border-emeraude/20 bg-carte rounded-2xl overflow-hidden">
            <thead>
              <tr>
                <th className="border-b border-emeraude/20 px-3 py-2.5 text-left text-encre/74 font-medium">
                  Élève
                </th>
                <th className="border-b border-emeraude/20 px-3 py-2.5 text-left text-encre/74 font-medium">
                  Note
                </th>
                <th className="border-b border-emeraude/20 px-3 py-2.5 text-left text-encre/74 font-medium">
                  Absent
                </th>
                <th className="border-b border-emeraude/20 px-2 py-2.5 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {lignesAffichees.map((ligne, index) => {
                const estRemplie =
                  !ligne.absent &&
                  ligne.valeur !== null &&
                  ligne.valeur !== undefined;

                return (
                  <tr
                    key={ligne.eleveId}
                    className={`
                    border-b border-emeraude/15 transition-colors
                    ${estRemplie ? "bg-emeraude/[0.06]" : "bg-transparent"}
                  `}
                  >
                    <td className="px-3 py-2.5">
                      <span className="block">
                        {ligne.nom} {ligne.prenom}
                      </span>
                      {ligne.matricule && (
                        <span className="text-xs text-encre/66">
                          {ligne.matricule}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        disabled={ligne.absent}
                        value={
                          textesNotes[ligne.eleveId] !== undefined
                            ? textesNotes[ligne.eleveId]
                            : formatValeurAffichage(ligne.valeur)
                        }
                        onChange={(e) =>
                          modifierValeur(ligne.eleveId, e.target.value)
                        }
                        onBlur={() => {
                          const texte = textesNotes[ligne.eleveId] ?? "";
                          const nombre = parseValeurNote(texte);
                          setTextesNotes((prev) => ({
                            ...prev,
                            [ligne.eleveId]: formatValeurAffichage(nombre),
                          }));
                          // Une saisie incomplète (« 12, ») n'a pas été
                          // sauvegardée : on la valide ici, une seule fois.
                          if (
                            !ligne.absent &&
                            (ligne.valeur !== nombre || /[.,]$/.test(texte))
                          ) {
                            const ligneMaj: LigneSaisie = {
                              ...ligne,
                              valeur: nombre,
                            };
                            setLignes((prev) =>
                              prev.map((l) =>
                                l.eleveId === ligne.eleveId ? ligneMaj : l
                              )
                            );
                            planifierSauvegarde(ligneMaj);
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => handleKeyDown(e, index)}
                        className="w-20 min-w-[4.5rem] rounded-lg bg-craie border border-emeraude/25 px-2 py-2
                                 focus:outline-none focus:border-emeraude/50 focus:ring-1 focus:ring-emeraude/30
                                 disabled:opacity-40 disabled:cursor-not-allowed text-encre text-base"
                        placeholder="—"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={ligne.absent}
                        onChange={() => basculerAbsent(ligne.eleveId)}
                        tabIndex={-1}
                        className="accent-emeraude w-4 h-4 cursor-pointer"
                      />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {iconeStatut(ligne.eleveId)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <button
            onClick={enregistrerTout}
            disabled={enregistrement}
            className="rounded-xl bg-emeraude text-craie font-medium px-5 py-2.5 text-sm
                       transition-all hover:scale-[1.02] active:scale-[0.98]
                       disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {enregistrement ? "Enregistrement…" : "Enregistrer tout"}
          </button>

          {estComplet ? (
            <Link
              href={`/notes/${classeId}`}
              className="rounded-xl border border-emeraude/40 bg-emeraude/10 text-emeraude font-medium px-5 py-2.5 text-sm
                         transition-all hover:bg-emeraude/20 hover:scale-[1.02]"
            >
              Voir les moyennes et rangs →
            </Link>
          ) : (
            <Link
              href={`/notes/${classeId}`}
              className="text-sm text-encre/70 hover:text-emeraude transition-colors self-center"
            >
              Voir les moyennes (en l'état) →
            </Link>
          )}
        </div>
        {dicteeOuverte && <div aria-hidden="true" className="h-96" />}
      </main>
      {dicteeOuverte && (
        <PanneauDictee
          lignes={lignes}
          baremeMax={baremeMax}
          nomDevoir={nomDevoir}
          onNote={enregistrerDictee}
          onFermer={() => setDicteeOuverte(false)}
        />
      )}
    </div>
  );
}
