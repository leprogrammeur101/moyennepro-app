import { useRouter } from "next/router";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  obtenirFeuille,
  enregistrerCellules,
  Feuille,
  FeuilleDevoir,
} from "../../../lib/api";
import { useRequireAuth } from "../../../lib/useAuth";
import { usePeriode } from "../../../lib/periode";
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

    if (texte.trim().toUpperCase() === valeurServeur(eleveId, devoir).toUpperCase()) {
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

    setStatut("enregistrement");
    file.current = file.current.then(async () => {
      try {
        await enregistrerCellules(classeId as string, [
          { devoirId: devoir.id, eleveId, ...saisie },
        ]);
        await charger(); // moyennes et rangs recalculés côté serveur
        retirerBrouillon();
        setStatut("ok");
      } catch (err: any) {
        retirerBrouillon();
        setStatut("erreur");
        showToast(
          err?.response?.data?.message || "Impossible d'enregistrer la note",
          "error"
        );
      }
    });
  }

  function aller(ligne: number, colonne: number) {
    document
      .querySelector<HTMLInputElement>(`[data-cell="${ligne}-${colonne}"]`)
      ?.focus();
  }

  const hrefRetour = classeId ? `/classes/${classeId}` : "/classes";

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-6xl mx-auto w-full">
        <BoutonRetour href={hrefRetour} label="Retour à la classe" />

        <div className="flex flex-wrap items-end justify-between gap-2 mb-1">
          <h1 className="font-landing italic text-xl sm:text-2xl">Feuille de notes</h1>
          <span
            className={`text-xs ${
              statut === "erreur"
                ? "text-red-400"
                : statut === "enregistrement"
                  ? "text-champagne"
                  : "text-ivoire/40"
            }`}
          >
            {statut === "enregistrement"
              ? "Enregistrement…"
              : statut === "erreur"
                ? "Dernier enregistrement en échec"
                : "Tout est enregistré ✓"}
          </span>
        </div>
        {periode && (
          <p className="text-sm text-champagne/80 mb-1">
            {periode.nom} · {periode.annee_scolaire}
          </p>
        )}
        <p className="text-xs text-ivoire/50 mb-4 leading-relaxed">
          Tape une note puis Entrée (ou ↓ / ↑ pour changer d&apos;élève). « A » = absent,
          case vide = pas de note.
        </p>

        {chargement ? (
          <SkeletonTableau rows={8} />
        ) : erreur || !feuille ? (
          <p className="text-sm text-red-400">{erreur || "Feuille indisponible."}</p>
        ) : feuille.lignes.length === 0 ? (
          <p className="text-sm text-ivoire/50">
            Cette classe n&apos;a pas encore d&apos;élèves.{" "}
            <Link href={`/classes/${classeId}/eleves`} className="underline text-champagne">
              Ajouter des élèves
            </Link>
          </p>
        ) : feuille.devoirs.length === 0 ? (
          <p className="text-sm text-ivoire/50">
            Aucun devoir ni interrogation pour cette période.{" "}
            <Link href={hrefRetour} className="underline text-champagne">
              En créer depuis la page de la classe
            </Link>
          </p>
        ) : (
          <>
            <div className="overflow-auto rounded-2xl border border-champagne/10 max-h-[70vh]">
              <table className="border-separate border-spacing-0 text-sm min-w-full">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 bg-obsidienne-light text-left font-medium px-3 py-2 min-w-[8.5rem] sm:min-w-[13rem] border-b border-r border-champagne/15 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.6)]">
                      Nom et Prénoms
                    </th>
                    {feuille.devoirs.map((d) => (
                      <th
                        key={d.id}
                        className="sticky top-0 z-20 bg-obsidienne-light px-2 py-2 min-w-[5.5rem] text-center font-medium border-b border-champagne/15 align-top"
                      >
                        <Link
                          href={`/devoirs/${d.id}?classeId=${classeId}`}
                          className="block max-w-[7rem] mx-auto truncate hover:text-champagne"
                          title={`${d.nom} — ouvrir la grille de ce devoir`}
                        >
                          {d.nom}
                        </Link>
                        <span className="block text-[11px] font-normal text-ivoire/50">
                          /{d.baremeMax} · coeff. {formater(d.coefficient)}
                        </span>
                        <span className="block text-[11px] font-normal text-ivoire/35">
                          {d.date}
                        </span>
                      </th>
                    ))}
                    <th className="sticky top-0 z-20 bg-obsidienne-light px-3 py-2 min-w-[5rem] text-center font-medium text-champagne border-b border-l border-champagne/15">
                      Moyenne
                    </th>
                    <th className="sticky top-0 z-20 bg-obsidienne-light px-3 py-2 min-w-[3.5rem] text-center font-medium border-b border-champagne/15">
                      Rang
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {feuille.lignes.map((ligne, r) => (
                    <tr key={ligne.eleveId} className="group">
                      <td className="sticky left-0 z-10 bg-obsidienne group-hover:bg-obsidienne-light px-3 py-1.5 border-b border-r border-champagne/10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.6)] max-w-[8.5rem] sm:max-w-[13rem] truncate">
                        <Link
                          href={`/classes/${classeId}/eleves/${ligne.eleveId}`}
                          className="hover:text-champagne"
                          title={`${ligne.nom} ${ligne.prenom}`}
                        >
                          <span className="font-medium">{ligne.nom}</span> {ligne.prenom}
                        </Link>
                      </td>
                      {feuille.devoirs.map((d, c) => {
                        const k = cle(ligne.eleveId, d.id);
                        const valeur = brouillons[k] ?? valeurServeur(ligne.eleveId, d);
                        return (
                          <td
                            key={d.id}
                            className="px-1.5 py-1 border-b border-champagne/10 group-hover:bg-obsidienne-light text-center"
                          >
                            <input
                              data-cell={`${r}-${c}`}
                              value={valeur}
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label={`${ligne.nom} ${ligne.prenom} — ${d.nom}`}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                setBrouillons((prev) => ({ ...prev, [k]: e.target.value }))
                              }
                              onBlur={() => enregistrer(ligne.eleveId, d)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "ArrowDown") {
                                  e.preventDefault();
                                  aller(r + 1, c);
                                  if (r + 1 >= feuille.lignes.length) e.currentTarget.blur();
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
                              className={`w-16 rounded-lg bg-obsidienne border px-2 py-1.5 text-center text-sm focus:outline-none focus:border-champagne/60 ${
                                valeur.toUpperCase() === "A"
                                  ? "border-amber-400/40 text-amber-400/90"
                                  : "border-champagne/15"
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-1.5 border-b border-l border-champagne/10 text-center font-semibold text-champagne group-hover:bg-obsidienne-light">
                        {formater(ligne.moyenne)}
                      </td>
                      <td className="px-3 py-1.5 border-b border-champagne/10 text-center text-ivoire/70 group-hover:bg-obsidienne-light">
                        {ligne.rang ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ivoire/50 mt-3 leading-relaxed">
              Complétude de la saisie : {feuille.completude}%
              {feuille.completude < 100 &&
                " — le rang s'affichera une fois toutes les notes saisies."}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
