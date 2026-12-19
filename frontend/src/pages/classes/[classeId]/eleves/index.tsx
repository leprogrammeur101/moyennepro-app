import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  listerEleves,
  ajouterEleve,
  supprimerEleve,
  Eleve,
} from "../../../../lib/api";
import { useRequireAuth } from "../../../../lib/useAuth";
import Navbar from "../../../../components/Navbar";
import BoutonRetour from "../../../../components/BoutonRetour";
import { Skeleton } from "../../../../components/Skeleton";
import { useToast } from "../../../../components/Toast";

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const COULEURS = [
  "bg-emeraude/15 text-emeraude",
  "bg-orange/20 text-encre",
  "bg-jaune/30 text-encre",
  "bg-encre/10 text-encre",
];

/** 8 chiffres + 1 lettre (ex. 12345678A) */
const REGEX_MATRICULE = /^\d{8}[A-Za-z]$/;

export default function ListeElevesClasse() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;

  const [eleves, setEleves] = useState<Eleve[]>([]);
  const [chargement, setChargement] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [matricule, setMatricule] = useState("");
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const { showToast } = useToast();

  function charger() {
    if (!classeId) return;
    setChargement(true);
    listerEleves(classeId as string)
      .then(setEleves)
      .finally(() => setChargement(false));
  }

  useEffect(() => {
    charger();
  }, [classeId]);

  // Classe vide : on ouvre directement le formulaire d'ajout
  useEffect(() => {
    if (!chargement && eleves.length === 0) setFormulaireOuvert(true);
  }, [chargement, eleves.length]);

  const elevesFiltres = useMemo(() => {
    const q = normaliser(recherche.trim());
    if (!q) return eleves;
    return eleves.filter((e) => {
      const nomN = normaliser(e.nom);
      const prenomN = normaliser(e.prenom);
      const matN = normaliser(e.matricule || "");
      const complet = `${nomN} ${prenomN}`;
      const completInverse = `${prenomN} ${nomN}`;
      return (
        nomN.includes(q) ||
        prenomN.includes(q) ||
        matN.includes(q) ||
        complet.includes(q) ||
        completInverse.includes(q)
      );
    });
  }, [eleves, recherche]);

  async function soumettreNouvelEleve(e: React.FormEvent) {
    e.preventDefault();
    if (!classeId) return;

    const mat = matricule.trim().toUpperCase();
    if (mat && !REGEX_MATRICULE.test(mat)) {
      showToast(
        "Matricule invalide : 8 chiffres + 1 lettre (ex. 12345678A)",
        "error"
      );
      return;
    }

    try {
      await ajouterEleve(classeId as string, {
        nom,
        prenom,
        matricule: mat || undefined,
      });
      setNom("");
      setPrenom("");
      setMatricule("");
      charger();
      showToast("Élève ajouté", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible d'ajouter l'élève",
        "error"
      );
    }
  }

  async function gererSuppression(eleveId: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!classeId) return;
    if (!confirm("Supprimer cet élève et toutes ses notes ?")) return;
    try {
      await supprimerEleve(classeId as string, eleveId);
      charger();
      showToast("Élève supprimé", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de supprimer l'élève",
        "error"
      );
    }
  }

  return (
    <div className="min-h-screen bg-craie text-encre font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto w-full">
        <BoutonRetour
          href={`/classes/${classeId}`}
          label="Retour à la classe"
        />

        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <h1 className="font-landing font-extrabold text-2xl sm:text-3xl leading-tight">
            Élèves de la classe
          </h1>
          {!chargement && (
            <span className="rounded-full bg-emeraude/10 text-emeraude text-sm font-bold px-3 py-1">
              {eleves.length} élève{eleves.length > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {/* Actions principales, bien visibles */}
        <div className="flex flex-col gap-3 mb-5">
          <button
            type="button"
            onClick={() => setFormulaireOuvert((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emeraude text-craie font-extrabold px-5 py-4 text-base shadow-sm active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true" className="text-xl leading-none">{formulaireOuvert ? "✕" : "＋"}</span>
            {formulaireOuvert ? "Fermer" : "Ajouter un élève"}
          </button>
          <Link
            href="/import"
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-emeraude text-emeraude font-bold px-5 py-3.5 text-base active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true">📄</span>
            Importer la liste depuis Excel
          </Link>
        </div>

        {formulaireOuvert && (
          <form
            onSubmit={soumettreNouvelEleve}
            className="space-y-4 bg-carte rounded-2xl border-2 border-emeraude/30 p-4 mb-6"
          >
            <label className="block">
              <span className="block text-sm font-bold mb-1.5">Nom</span>
              <input
                placeholder="ex. KOUASSI"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                required
                autoComplete="off"
                className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude"
              />
            </label>
            <label className="block">
              <span className="block text-sm font-bold mb-1.5">Prénom</span>
              <input
                placeholder="ex. Aya"
                value={prenom}
                onChange={(e) => setPrenom(e.target.value)}
                required
                autoComplete="off"
                className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude"
              />
            </label>
            <label className="block">
              <span className="block text-sm font-bold mb-1.5">
                Matricule <span className="font-normal text-encre/74">(facultatif)</span>
              </span>
              <input
                placeholder="12345678A"
                title="8 chiffres suivis d'une lettre (ex. 12345678A)"
                value={matricule}
                onChange={(e) => setMatricule(e.target.value.toUpperCase())}
                maxLength={9}
                pattern="[0-9]{8}[A-Za-z]"
                autoComplete="off"
                className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude font-mono"
              />
              <span className="block text-xs text-encre/74 mt-1">
                8 chiffres suivis d&apos;une lettre, par exemple 12345678A.
              </span>
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-emeraude text-craie font-extrabold px-4 py-3.5 text-base"
            >
              Enregistrer l&apos;élève
            </button>
          </form>
        )}

        {eleves.length > 8 && (
          <div className="relative mb-4">
            <input
              type="search"
              placeholder="Rechercher un élève…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              className="w-full rounded-xl bg-carte border-2 border-emeraude/25 px-4 py-3 pl-10 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude"
              autoComplete="off"
            />
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-encre/66 text-lg pointer-events-none">
              ⌕
            </span>
          </div>
        )}

        {chargement ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        ) : eleves.length === 0 ? (
          <p className="text-base text-encre/74 leading-relaxed text-center">
            Aucun élève pour l&apos;instant. Remplis le formulaire ci-dessus ou importe un fichier Excel.
          </p>
        ) : elevesFiltres.length === 0 ? (
          <p className="text-base text-encre/74 text-center">
            Aucun élève ne correspond à « {recherche} ».
          </p>
        ) : (
          <ul className="space-y-3">
            {elevesFiltres.map((eleve, i) => (
              <li key={eleve.id}>
                <Link
                  href={`/classes/${classeId}/eleves/${eleve.id}`}
                  className="flex items-center gap-3 rounded-2xl border-2 border-emeraude/20 bg-carte p-3 active:scale-[0.99] transition-transform"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${COULEURS[i % COULEURS.length]}`}
                  >
                    {(eleve.nom[0] ?? "") + (eleve.prenom[0] ?? "")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold leading-tight truncate">
                      {eleve.nom} {eleve.prenom}
                    </span>
                    {eleve.matricule && (
                      <span className="block text-xs text-encre/74 truncate font-mono">
                        {eleve.matricule}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => gererSuppression(eleve.id, e)}
                    className="shrink-0 rounded-xl border-2 border-red-300 text-red-600 font-bold px-3 py-2 text-sm"
                  >
                    Supprimer
                  </button>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
