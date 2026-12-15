// frontend/src/pages/dashboard.tsx
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRequireAuth } from "../lib/useAuth";
import Navbar from "../components/Navbar";
import {
  obtenirDashboard,
  obtenirAbonnementActif,
  DashboardData,
} from "../lib/api";
import { Skeleton, SkeletonCarte } from "../components/Skeleton";
import { usePeriode } from "../lib/periode";

export default function Dashboard() {
  useRequireAuth();
  const { periodeId, chargement: chargementPeriodes } = usePeriode();

  const [data, setData] = useState<DashboardData | null>(null);
  const [modeBeta, setModeBeta] = useState(true);
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    obtenirAbonnementActif()
      .then((abo) => setModeBeta(abo?.modeBeta !== false))
      .catch(() => {});
  }, []);

  // Recharge toutes les données du tableau de bord à chaque changement de période
  useEffect(() => {
    if (!periodeId) {
      if (!chargementPeriodes) {
        setErreur("Aucune période disponible pour le moment.");
        setChargement(false);
      }
      return;
    }
    let annule = false;
    setActualisation(true);
    obtenirDashboard(periodeId)
      .then((dash) => {
        if (annule) return;
        setData(dash);
        setErreur(null);
      })
      .catch(() => {
        if (!annule) setErreur("Impossible de charger le tableau de bord.");
      })
      .finally(() => {
        if (annule) return;
        setChargement(false);
        setActualisation(false);
      });
    return () => {
      annule = true;
    };
  }, [periodeId, chargementPeriodes]);

  if (chargement) {
    return (
      <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
        <Navbar />
        <main className="p-6 max-w-2xl mx-auto">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-40 mb-8" />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>

          <Skeleton className="h-6 w-40 mb-4" />
          <div className="space-y-3 mb-10">
            <SkeletonCarte />
            <SkeletonCarte />
          </div>

          <Skeleton className="h-6 w-32 mb-4" />
          <div className="space-y-3">
            <SkeletonCarte />
            <SkeletonCarte />
          </div>
        </main>
      </div>
    );
  }

  if (erreur || !data) {
    return (
      <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
        <Navbar />
        <main className="p-6 max-w-2xl mx-auto">
          <p className="text-red-400">{erreur || "Erreur inconnue"}</p>
        </main>
      </div>
    );
  }

  const { resume, saisiesEnAttente, classes } = data;
  const debutant = resume.nombreClasses === 0;

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
      <Navbar />

      <main
        className={`p-6 max-w-2xl mx-auto transition-opacity ${
          actualisation ? "opacity-60" : ""
        }`}
      >
        <div className="mb-8">
          <h1 className="font-landing italic text-3xl mb-1">Tableau de bord</h1>
          <p className="text-sm text-champagne/80">{resume.periodeEnCours}</p>
        </div>

        {debutant && (
          <section className="mb-8 rounded-2xl border border-champagne/25 bg-gradient-to-br from-champagne/10 to-transparent p-5">
            <h2 className="font-landing italic text-xl text-champagne mb-2">
              Bienvenue sur MoyennePro
            </h2>
            <p className="text-sm text-ivoire/70 mb-4 leading-relaxed">
              En 3 étapes, tu es prêt à saisir tes notes et calculer les
              moyennes.
            </p>
            <ol className="space-y-3 mb-5">
              <li className="flex gap-3 items-start">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-champagne text-obsidienne text-sm font-semibold">
                  1
                </span>
                <div>
                  <p className="text-sm font-medium">Crée ta première classe</p>
                  <p className="text-xs text-ivoire/50">
                    Ex. 3ème A — ou importe une liste Excel
                  </p>
                </div>
              </li>
              <li className="flex gap-3 items-start">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-champagne/30 text-champagne text-sm font-semibold">
                  2
                </span>
                <div>
                  <p className="text-sm font-medium">Ajoute tes élèves</p>
                  <p className="text-xs text-ivoire/50">
                    À la main ou via import (matricule optionnel)
                  </p>
                </div>
              </li>
              <li className="flex gap-3 items-start">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-champagne/30 text-champagne text-sm font-semibold">
                  3
                </span>
                <div>
                  <p className="text-sm font-medium">
                    Crée un devoir et saisis les notes
                  </p>
                  <p className="text-xs text-ivoire/50">
                    Moyennes et rangs se calculent automatiquement
                  </p>
                </div>
              </li>
            </ol>
            <div className="flex flex-col sm:flex-row gap-2">
              <Link
                href="/classes"
                className="text-center rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02]"
              >
                Créer ma première classe
              </Link>
              <Link
                href="/import"
                className="text-center rounded-xl border border-champagne/30 px-4 py-2.5 text-sm hover:border-champagne/50 transition-colors"
              >
                Importer depuis Excel
              </Link>
            </div>
          </section>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 text-center">
            <p className="text-2xl font-semibold text-champagne">
              {resume.nombreClasses}
            </p>
            <p className="text-xs text-ivoire/50 mt-1">Classes</p>
          </div>
          <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 text-center">
            <p className="text-2xl font-semibold text-champagne">
              {resume.nombreEleves}
            </p>
            <p className="text-xs text-ivoire/50 mt-1">Élèves</p>
          </div>
          <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 text-center">
            <p className="text-2xl font-semibold text-champagne">
              {resume.nombreDevoirs}
            </p>
            <p className="text-xs text-ivoire/50 mt-1">Devoirs</p>
          </div>
          <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 text-center">
            <p className="text-2xl font-semibold text-champagne">
              {resume.nombreSaisiesEnAttente ?? saisiesEnAttente.length}
            </p>
            <p className="text-xs text-ivoire/50 mt-1">Saisies en cours</p>
          </div>
        </div>

        {!modeBeta && resume.nombreClasses >= 2 && (
          <div className="mb-6 rounded-xl border border-champagne/20 bg-champagne/5 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm text-ivoire/70">
              Tu utilises {resume.nombreClasses}/2 classes gratuites
            </p>
            <Link
              href="/abonnement"
              className="text-sm text-champagne hover:underline font-medium"
            >
              Passer au plan payant →
            </Link>
          </div>
        )}

        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium text-lg">Saisies en attente</h2>
            {(resume.nombreSaisiesEnAttente ?? saisiesEnAttente.length) > 0 && (
              <span className="text-xs text-champagne bg-champagne/10 px-2.5 py-1 rounded-full">
                {resume.nombreSaisiesEnAttente ?? saisiesEnAttente.length} à terminer
              </span>
            )}
          </div>

          {saisiesEnAttente.length === 0 ? (
            <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-6 text-center">
              <p className="text-sm text-ivoire/50">
                {resume.nombreDevoirs === 0
                  ? "Aucun devoir pour cette période."
                  : "Aucune saisie en cours. Tout est à jour ✓"}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {saisiesEnAttente.map((saisie) => {
                const progression =
                  saisie.totalEleves > 0
                    ? Math.round(
                        (saisie.notesSaisies / saisie.totalEleves) * 100
                      )
                    : 0;

                return (
                  <Link
                    key={saisie.id}
                    href={`/devoirs/${saisie.id}?classeId=${saisie.classeId}`}
                    className="block rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 hover:border-champagne/30 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-medium">{saisie.nomDevoir}</p>
                        <p className="text-sm text-ivoire/50">
                          {saisie.classeNom}
                        </p>
                      </div>
                      <span className="text-xs text-ivoire/60 whitespace-nowrap ml-3">
                        {saisie.notesSaisies}/{saisie.totalEleves}
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-obsidienne rounded-full overflow-hidden">
                      <div
                        className="h-full bg-champagne transition-all duration-300"
                        style={{ width: `${progression}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium text-lg">Mes classes</h2>
          </div>

          {classes.length === 0 ? (
            <div className="rounded-2xl border border-champagne/10 bg-obsidienne-light p-6 text-center mb-6">
              <p className="text-sm text-ivoire/50 mb-3">
                Aucune classe pour l'instant.
              </p>
              <Link
                href="/classes"
                className="text-sm text-champagne hover:underline"
              >
                Créer ma première classe →
              </Link>
            </div>
          ) : (
            <div className="space-y-3 mb-6">
              {classes.map((classe) => (
                <Link
                  key={classe.id}
                  href={`/classes/${classe.id}`}
                  className="block rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 hover:border-champagne/30 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="font-medium">{classe.nom}</p>
                      <p className="text-sm text-ivoire/50">
                        {classe.niveau} · {classe.nombreEleves} élèves
                      </p>
                    </div>
                    <span className="text-sm text-champagne font-medium">
                      {classe.completude}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-obsidienne rounded-full overflow-hidden">
                    <div
                      className="h-full bg-champagne/80 transition-all duration-300"
                      style={{ width: `${classe.completude}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="flex gap-3">
            <Link
              href="/classes"
              className="flex-1 text-center rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02]"
            >
              Gérer mes classes
            </Link>
            <Link
              href="/import"
              className="flex-1 text-center rounded-xl border border-champagne/20 px-4 py-2.5 text-sm hover:border-champagne/40 transition-colors"
            >
              Importer Excel
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
