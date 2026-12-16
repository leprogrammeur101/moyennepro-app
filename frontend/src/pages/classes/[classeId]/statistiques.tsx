import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useState } from "react";
import { obtenirStatistiques, StatistiquesClasse } from "../../../lib/api";
import { useRequireAuth } from "../../../lib/useAuth";
import { usePeriode } from "../../../lib/periode";
import Navbar from "../../../components/Navbar";
import BoutonRetour from "../../../components/BoutonRetour";
import { SkeletonCarte } from "../../../components/Skeleton";

function f(n: number | null | undefined, suffixe = ""): string {
  return n === null || n === undefined ? "—" : `${String(n).replace(".", ",")}${suffixe}`;
}

function Carte({
  titre,
  valeur,
  detail,
}: {
  titre: string;
  valeur: string;
  detail?: string;
}) {
  return (
    <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4">
      <p className="text-xs text-ivoire/50 mb-1">{titre}</p>
      <p className="text-2xl font-semibold text-champagne">{valeur}</p>
      {detail && <p className="text-xs text-ivoire/50 mt-1 truncate">{detail}</p>}
    </div>
  );
}

export default function PageStatistiques() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;
  const { periodeId, periode } = usePeriode();

  const [stats, setStats] = useState<StatistiquesClasse | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!classeId || !periodeId) return;
    let annule = false;
    setChargement(true);
    setErreur(null);
    obtenirStatistiques(classeId as string, periodeId)
      .then((s) => {
        if (!annule) setStats(s);
      })
      .catch(() => {
        if (!annule) setErreur("Impossible de charger les statistiques.");
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [classeId, periodeId]);

  const hrefRetour = classeId ? `/classes/${classeId}` : "/classes";
  const effectifMax = Math.max(1, ...(stats?.repartition.map((t) => t.effectif) ?? [1]));

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-3xl mx-auto w-full">
        <BoutonRetour href={hrefRetour} label="Retour à la classe" />
        <h1 className="font-landing italic text-xl sm:text-2xl mb-1">Statistiques de la classe</h1>
        {periode && (
          <p className="text-sm text-champagne/80 mb-5">
            {periode.nom} · {periode.annee_scolaire}
          </p>
        )}

        {chargement ? (
          <div className="grid grid-cols-2 gap-3">
            <SkeletonCarte />
            <SkeletonCarte />
          </div>
        ) : erreur || !stats ? (
          <p className="text-sm text-red-400">{erreur || "Statistiques indisponibles."}</p>
        ) : stats.effectifNote === 0 ? (
          <p className="text-sm text-ivoire/50">
            Aucune moyenne à analyser pour cette période. Saisis des notes depuis la{" "}
            <Link href={`/classes/${classeId}/feuille`} className="underline text-champagne">
              feuille de notes
            </Link>
            .
          </p>
        ) : (
          <>
            {stats.completude < 100 && (
              <p className="text-xs text-amber-400/90 border border-amber-400/30 rounded-xl px-3 py-2 mb-4 leading-relaxed">
                Statistiques provisoires : la saisie est complète à {stats.completude}%. Elles
                seront définitives quand toutes les notes seront saisies.
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <Carte
                titre="Moyenne de la classe"
                valeur={f(stats.moyenneClasse)}
                detail={`Médiane : ${f(stats.mediane)}`}
              />
              <Carte
                titre="Taux de réussite"
                valeur={f(stats.tauxReussite, " %")}
                detail="Moyenne ≥ 10/20"
              />
              <Carte
                titre="Meilleure moyenne"
                valeur={f(stats.meilleure?.moyenne)}
                detail={stats.meilleure ? `${stats.meilleure.nom} ${stats.meilleure.prenom}` : undefined}
              />
              <Carte
                titre="Moyenne la plus faible"
                valeur={f(stats.plusFaible?.moyenne)}
                detail={stats.plusFaible ? `${stats.plusFaible.nom} ${stats.plusFaible.prenom}` : undefined}
              />
            </div>

            <h2 className="font-landing italic text-base mb-3">Répartition des moyennes</h2>
            <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 mb-6 space-y-2">
              {stats.repartition.map((t) => (
                <div key={t.label} className="flex items-center gap-3 text-sm">
                  <span className="w-14 shrink-0 text-ivoire/60">{t.label}</span>
                  <div className="flex-1 h-5 rounded-md bg-obsidienne overflow-hidden">
                    <div
                      className={`h-full rounded-md ${t.min < 10 ? "bg-red-400/60" : "bg-champagne/70"}`}
                      style={{ width: `${(t.effectif / effectifMax) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right tabular-nums">{t.effectif}</span>
                </div>
              ))}
              <p className="text-xs text-ivoire/40 pt-1">
                Sur {stats.effectifNote} élève{stats.effectifNote > 1 ? "s" : ""} avec une moyenne
                (classe de {stats.effectifClasse}).
              </p>
            </div>

            <h2 className="font-landing italic text-base mb-3">
              Sous la moyenne ({stats.sousLaMoyenne.length})
            </h2>
            {stats.sousLaMoyenne.length === 0 ? (
              <p className="text-sm text-ivoire/50 mb-6">
                Aucun élève sous 10/20 pour l&apos;instant 🎉
              </p>
            ) : (
              <ul className="rounded-2xl border border-champagne/10 bg-obsidienne-light divide-y divide-champagne/10 mb-6">
                {stats.sousLaMoyenne.map((e) => (
                  <li key={e.eleveId}>
                    <Link
                      href={`/classes/${classeId}/eleves/${e.eleveId}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-obsidienne"
                    >
                      <span className="truncate">
                        <span className="font-medium">{e.nom}</span> {e.prenom}
                      </span>
                      <span className="text-red-300 font-medium shrink-0">{f(e.moyenne)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <h2 className="font-landing italic text-base mb-3">Par devoir</h2>
            {stats.devoirs.length === 0 ? (
              <p className="text-sm text-ivoire/50">Aucun devoir pour cette période.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-champagne/10">
                <table className="min-w-full text-sm">
                  <thead className="bg-obsidienne-light text-ivoire/60">
                    <tr>
                      <th className="text-left font-medium px-3 py-2">Devoir</th>
                      <th className="text-center font-medium px-3 py-2">Moyenne /20</th>
                      <th className="text-center font-medium px-3 py-2">Réussite</th>
                      <th className="text-center font-medium px-3 py-2">Notes</th>
                      <th className="text-center font-medium px-3 py-2">Absents</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.devoirs.map((d) => (
                      <tr key={d.id} className="border-t border-champagne/10">
                        <td className="px-3 py-2">
                          <span className="font-medium">{d.nom}</span>
                          <span className="block text-xs text-ivoire/40">
                            /{d.baremeMax} · {d.date}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center text-champagne font-medium">
                          {f(d.moyenneSur20)}
                        </td>
                        <td className="px-3 py-2 text-center">{f(d.tauxReussite, " %")}</td>
                        <td className="px-3 py-2 text-center">{d.nbNotes}</td>
                        <td className="px-3 py-2 text-center">{d.nbAbsents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-ivoire/40 mt-3">
              Par devoir : moyenne des élèves présents ramenée sur 20 ; réussite = au moins la
              moitié du barème.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
