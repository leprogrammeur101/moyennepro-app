// frontend/src/pages/dashboard.tsx
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRequireAuth, obtenirEnseignantLocal } from "../lib/useAuth";
import Navbar from "../components/Navbar";
import {
  obtenirDashboard,
  obtenirAbonnementActif,
  DashboardData,
} from "../lib/api";
import { Skeleton, SkeletonCarte } from "../components/Skeleton";
import { usePeriode } from "../lib/periode";

const COULEURS_CLASSES = [
  "bg-emeraude text-craie",
  "bg-orange text-encre",
  "bg-jaune text-encre",
  "bg-encre text-craie",
];

/** « 3ème A » → « 3A » ; « Terminale D » → « TD » */
function initialesClasse(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return (mots[0][0] + mots[mots.length - 1][0]).toUpperCase();
}

export default function Dashboard() {
  useRequireAuth();
  const { periodeId, chargement: chargementPeriodes } = usePeriode();

  const [data, setData] = useState<DashboardData | null>(null);
  const [modeBeta, setModeBeta] = useState(true);
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [prenom, setPrenom] = useState("");

  useEffect(() => {
    setPrenom(obtenirEnseignantLocal()?.prenom ?? "");
  }, []);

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
      <div className="min-h-screen bg-craie text-encre font-landing-sans">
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
      <div className="min-h-screen bg-craie text-encre font-landing-sans">
        <Navbar />
        <main className="p-6 max-w-2xl mx-auto">
          <p className="text-red-600">{erreur || "Erreur inconnue"}</p>
        </main>
      </div>
    );
  }

  const { resume, saisiesEnAttente, classes } = data;
  const debutant = resume.nombreClasses === 0;

  return (
    <div className="min-h-screen bg-craie text-encre font-landing-sans">
      <Navbar />

      <main
        className={`p-6 max-w-2xl mx-auto transition-opacity ${
          actualisation ? "opacity-60" : ""
        }`}
      >
        <div className="mb-6">
          <h1 className="font-landing font-extrabold text-3xl leading-tight">
            {prenom ? `Bonjour ${prenom}` : "Tableau de bord"}
          </h1>
          <p className="text-sm font-medium text-emeraude mt-1">{resume.periodeEnCours}</p>
        </div>

        {debutant && (
          <section className="mb-8 rounded-2xl border-2 border-emeraude/35 bg-emeraude/5 p-5">
            <h2 className="font-landing font-extrabold text-xl text-emeraude mb-2">
              Bienvenue sur MoyennePro
            </h2>
            <p className="text-base text-encre/82 mb-4 leading-relaxed">
              En 3 étapes, tu es prêt à saisir tes notes :
            </p>
            <ol className="space-y-4 mb-5">
              {[
                ["1", "Crée ta première classe", "Par exemple « 3ème A »"],
                ["2", "Ajoute tes élèves", "À la main, ou depuis un fichier Excel"],
                ["3", "Crée un devoir et saisis les notes", "Les moyennes et les rangs se calculent tout seuls"],
              ].map(([n, titre, aide]) => (
                <li key={n} className="flex gap-3 items-start">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emeraude text-craie text-base font-extrabold">
                    {n}
                  </span>
                  <div>
                    <p className="text-base font-bold leading-snug">{titre}</p>
                    <p className="text-sm text-encre/74">{aide}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-3">
              <Link
                href="/classes"
                className="text-center rounded-2xl bg-emeraude text-craie font-extrabold px-5 py-4 text-base"
              >
                Créer ma première classe
              </Link>
              <Link
                href="/import"
                className="text-center rounded-2xl border-2 border-emeraude text-emeraude font-bold px-5 py-3.5 text-base"
              >
                Importer depuis Excel
              </Link>
            </div>
          </section>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          <div className="rounded-2xl p-4 text-center bg-emeraude text-craie">
            <p className="text-3xl font-extrabold leading-none">{resume.nombreClasses}</p>
            <p className="text-xs font-medium mt-2 text-craie/90">Classes</p>
          </div>
          <div className="rounded-2xl p-4 text-center bg-encre text-craie">
            <p className="text-3xl font-extrabold leading-none">{resume.nombreEleves}</p>
            <p className="text-xs font-medium mt-2 text-craie/80">Élèves</p>
          </div>
          <div className="rounded-2xl p-4 text-center bg-jaune text-encre">
            <p className="text-3xl font-extrabold leading-none">{resume.nombreDevoirs}</p>
            <p className="text-xs font-medium mt-2 text-encre/80">Devoirs</p>
          </div>
          <div className="rounded-2xl p-4 text-center bg-orange text-encre">
            <p className="text-3xl font-extrabold leading-none">{resume.nombreSaisiesEnAttente ?? saisiesEnAttente.length}</p>
            <p className="text-xs font-medium mt-2 text-encre/80">Saisies à terminer</p>
          </div>
        </div>

        {!modeBeta && resume.nombreClasses >= 2 && (
          <div className="mb-6 rounded-xl border border-emeraude/30 bg-emeraude/5 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm text-encre/82">
              Tu utilises {resume.nombreClasses}/2 classes gratuites
            </p>
            <Link href="/abonnement" className="text-sm text-emeraude hover:underline font-bold">
              Passer au plan payant →
            </Link>
          </div>
        )}

        {/* Mes classes : le chemin principal, en premier */}
        {!debutant && (
          <section className="mb-8">
            <h2 className="font-landing font-extrabold text-xl mb-3">Mes classes</h2>
            <p className="text-sm text-encre/74 mb-4">Touche une classe pour voir les notes, les élèves et les devoirs.</p>
            <div className="space-y-3">
              {classes.map((classe, i) => (
                <Link
                  key={classe.id}
                  href={`/classes/${classe.id}`}
                  className="flex items-center gap-4 rounded-2xl border-2 border-emeraude/20 bg-carte p-4 active:scale-[0.99] transition-transform"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold ${COULEURS_CLASSES[i % COULEURS_CLASSES.length]}`}
                  >
                    {initialesClasse(classe.nom)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-extrabold leading-tight truncate">{classe.nom}</span>
                    <span className="block text-sm text-encre/74">
                      {classe.niveau} · {classe.nombreEleves} élève{classe.nombreEleves > 1 ? "s" : ""}
                    </span>
                    <span className="mt-2 block h-2.5 w-full overflow-hidden rounded-full bg-craie">
                      <span
                        className="block h-full rounded-full bg-emeraude transition-all duration-300"
                        style={{ width: `${classe.completude}%` }}
                      />
                    </span>
                    <span className="mt-1 block text-xs text-encre/74">
                      Notes saisies : {classe.completude} %
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-2xl text-emeraude">›</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Saisies à terminer */}
        {!debutant && (
          <section className="mb-8">
            <h2 className="font-landing font-extrabold text-xl mb-3">Saisies à terminer</h2>
            {saisiesEnAttente.length === 0 ? (
              <div className="rounded-2xl border-2 border-emeraude/20 bg-carte p-5 text-center">
                <p className="text-base text-encre/82">
                  {resume.nombreDevoirs === 0
                    ? "Aucun devoir pour ce trimestre. Ouvre une classe pour en ajouter un."
                    : "Tout est à jour ✓ Aucune saisie en cours."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {saisiesEnAttente.map((saisie) => {
                  const progression =
                    saisie.totalEleves > 0
                      ? Math.round((saisie.notesSaisies / saisie.totalEleves) * 100)
                      : 0;
                  return (
                    <Link
                      key={saisie.id}
                      href={`/devoirs/${saisie.id}?classeId=${saisie.classeId}`}
                      className="block rounded-2xl border-2 border-orange/50 bg-orange/10 p-4 active:scale-[0.99] transition-transform"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-base font-extrabold leading-tight truncate">{saisie.nomDevoir}</p>
                          <p className="text-sm text-encre/80">{saisie.classeNom}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-encre text-craie text-xs font-bold px-3 py-1">
                          {saisie.notesSaisies}/{saisie.totalEleves}
                        </span>
                      </div>
                      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-craie">
                        <div className="h-full rounded-full bg-orange" style={{ width: `${progression}%` }} />
                      </div>
                      <p className="mt-2 text-sm font-bold text-emeraude">Continuer la saisie ›</p>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div className="flex flex-col gap-3">
          <Link
            href="/classes"
            className="text-center rounded-2xl bg-emeraude text-craie font-extrabold px-5 py-4 text-base"
          >
            Gérer mes classes
          </Link>
          <Link
            href="/import"
            className="text-center rounded-2xl border-2 border-emeraude text-emeraude font-bold px-5 py-3.5 text-base"
          >
            Importer une liste depuis Excel
          </Link>
        </div>
      </main>
    </div>
  );
}
