import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  obtenirFicheEleve,
  modifierEleve,
  enregistrerAppreciation,
  telechargerFichesPdf,
  FicheEleve,
} from "../../../../lib/api";
import { suggestionsAppreciation } from "../../../../lib/appreciations";
import { enregistrerFichier, lireErreurBlob } from "../../../../lib/telechargement";
import ModaleUpgrade from "../../../../components/ModaleUpgrade";
import { useRequireAuth } from "../../../../lib/useAuth";
import Navbar from "../../../../components/Navbar";
import BoutonRetour from "../../../../components/BoutonRetour";
import { Skeleton, SkeletonTableau } from "../../../../components/Skeleton";
import { useToast } from "../../../../components/Toast";
import { usePeriode } from "../../../../lib/periode";

const REGEX_MATRICULE = /^\d{8}[A-Za-z]$/;

function SectionAppreciation({
  classeId,
  eleveId,
  periodeId,
  moyenne,
  initiale,
}: {
  classeId: string;
  eleveId: string;
  periodeId: string;
  moyenne: number | null;
  initiale: string | null;
}) {
  const { showToast } = useToast();
  const [texte, setTexte] = useState(initiale ?? "");
  const [enregistre, setEnregistre] = useState(initiale ?? "");
  const [enCours, setEnCours] = useState(false);
  const suggestions = suggestionsAppreciation(moyenne);

  async function enregistrer() {
    setEnCours(true);
    try {
      const saved = await enregistrerAppreciation(classeId, eleveId, periodeId, texte);
      setEnregistre(saved ?? "");
      setTexte(saved ?? "");
      showToast(saved ? "Appréciation enregistrée" : "Appréciation supprimée", "success");
    } catch (err: any) {
      showToast(err?.response?.data?.message || "Impossible d'enregistrer l'appréciation", "error");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <section className="mt-8">
      <h2 className="font-landing italic text-base mb-1">Appréciation</h2>
      <p className="text-xs text-ivoire/50 mb-3">
        Elle apparaît sur la fiche de notes PDF de cet élève pour ce trimestre.
      </p>
      <textarea
        value={texte}
        onChange={(e) => setTexte(e.target.value.slice(0, 300))}
        rows={3}
        placeholder="Écris une appréciation ou choisis une suggestion ci-dessous…"
        className="w-full rounded-xl bg-obsidienne-light border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
      />
      <div className="flex items-center justify-between text-xs text-ivoire/40 mt-1 mb-3">
        <span>{texte.length} / 300</span>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5 mb-3">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTexte(s)}
              className="text-left text-xs rounded-lg border border-champagne/15 px-3 py-2 text-ivoire/70 hover:border-champagne/40 hover:text-ivoire"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={enregistrer}
        disabled={enCours || texte.trim() === enregistre.trim()}
        className="rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2 text-sm disabled:opacity-50"
      >
        {enCours ? "Enregistrement…" : "Enregistrer l'appréciation"}
      </button>
    </section>
  );
}

export default function FicheElevePage() {
  useRequireAuth();
  const router = useRouter();
  const { classeId, eleveId } = router.query;
  const { showToast } = useToast();

  const [fiche, setFiche] = useState<FicheEleve | null>(null);
  const { periodeId, periode } = usePeriode();
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const [edition, setEdition] = useState(false);
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [matricule, setMatricule] = useState("");
  const [sauvegarde, setSauvegarde] = useState(false);
  const [exportEnCours, setExportEnCours] = useState(false);
  const [modaleUpgradeOuverte, setModaleUpgradeOuverte] = useState(false);
  const [messageLimite, setMessageLimite] = useState("");

  async function telechargerFiche() {
    if (!classeId || !eleveId || !periodeId) return;
    setExportEnCours(true);
    try {
      const blob = await telechargerFichesPdf(classeId as string, periodeId, eleveId as string);
      enregistrerFichier(blob, "fiche-eleve.pdf");
      showToast("Fiche PDF téléchargée", "success");
    } catch (err: any) {
      const e = await lireErreurBlob(err);
      if (e.status === 403 || e.code === "LIMITE_PDF") {
        setMessageLimite(e.message || "Limite de 5 exports PDF / mois atteinte.");
        setModaleUpgradeOuverte(true);
      } else {
        showToast(e.message || "Erreur lors de l'export PDF", "error");
      }
    } finally {
      setExportEnCours(false);
    }
  }

  function chargerFiche() {
    if (!classeId || !eleveId || !periodeId) return;
    setChargement(true);
    setErreur(null);
    obtenirFicheEleve(classeId as string, eleveId as string, periodeId)
      .then((f) => {
        setFiche(f);
        setNom(f.eleve.nom);
        setPrenom(f.eleve.prenom);
        setMatricule(f.eleve.matricule || "");
      })
      .catch((err: any) => {
        setErreur(
          err?.response?.data?.message || "Impossible de charger la fiche."
        );
        setFiche(null);
      })
      .finally(() => setChargement(false));
  }

  useEffect(() => {
    chargerFiche();
  }, [classeId, eleveId, periodeId]);

  async function enregistrerModifications(e: React.FormEvent) {
    e.preventDefault();
    if (!classeId || !eleveId) return;

    const mat = matricule.trim().toUpperCase();
    if (mat && !REGEX_MATRICULE.test(mat)) {
      showToast(
        "Matricule invalide : 8 chiffres + 1 lettre (ex. 12345678A)",
        "error"
      );
      return;
    }

    setSauvegarde(true);
    try {
      await modifierEleve(classeId as string, eleveId as string, {
        nom: nom.trim(),
        prenom: prenom.trim(),
        matricule: mat || undefined,
      });
      showToast("Élève mis à jour", "success");
      setEdition(false);
      chargerFiche();
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de modifier l'élève",
        "error"
      );
    } finally {
      setSauvegarde(false);
    }
  }

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto w-full">
        <BoutonRetour
          href={`/classes/${classeId}/eleves`}
          label="Liste des élèves"
        />

        {chargement ? (
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-32 mb-6" />
            <Skeleton className="h-10 w-full mb-4 rounded-xl" />
            <SkeletonTableau rows={5} />
          </div>
        ) : erreur ? (
          <p className="text-sm text-red-400">{erreur}</p>
        ) : !fiche ? (
          <p className="text-sm text-ivoire/50">Élève introuvable.</p>
        ) : (
          <>
            {edition ? (
              <form
                onSubmit={enregistrerModifications}
                className="mb-6 space-y-3 rounded-2xl border border-champagne/15 bg-obsidienne-light p-4"
              >
                <p className="text-sm font-medium text-champagne mb-1">
                  Modifier l'élève
                </p>
                <input
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  required
                  placeholder="Nom"
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
                />
                <input
                  value={prenom}
                  onChange={(e) => setPrenom(e.target.value)}
                  required
                  placeholder="Prénom"
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
                />
                <input
                  value={matricule}
                  onChange={(e) => setMatricule(e.target.value.toUpperCase())}
                  placeholder="12345678A (optionnel)"
                  maxLength={9}
                  title="8 chiffres + 1 lettre"
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm font-mono placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
                />
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={sauvegarde}
                    className="w-full sm:w-auto rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm disabled:opacity-60"
                  >
                    {sauvegarde ? "Enregistrement…" : "Enregistrer"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEdition(false);
                      setNom(fiche.eleve.nom);
                      setPrenom(fiche.eleve.prenom);
                      setMatricule(fiche.eleve.matricule || "");
                    }}
                    className="w-full sm:w-auto rounded-xl border border-champagne/20 px-4 py-2.5 text-sm"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            ) : (
              <div className="mb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="font-landing italic text-xl sm:text-2xl mb-1">
                      {fiche.eleve.nom} {fiche.eleve.prenom}
                    </h1>
                    {fiche.eleve.matricule && (
                      <p className="text-sm text-ivoire/50 font-mono">
                        {fiche.eleve.matricule}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEdition(true)}
                    className="shrink-0 text-sm text-champagne/90 hover:text-champagne underline-offset-2 hover:underline"
                  >
                    Modifier
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 mt-1 mb-5">
              <div className="rounded-xl border border-champagne/20 bg-champagne/10 px-3 py-2">
                <p className="text-xs text-ivoire/50">Moyenne</p>
                <p className="text-lg font-medium text-champagne">
                  {fiche.moyenne !== null ? fiche.moyenne : "—"}
                </p>
              </div>
              {periode && (
                <p className="text-sm text-champagne/80">
                  {periode.nom} · {periode.annee_scolaire}
                </p>
              )}
              <button
                type="button"
                onClick={telechargerFiche}
                disabled={exportEnCours}
                className="ml-auto rounded-xl border border-champagne/30 px-3 py-2 text-sm text-champagne hover:border-champagne/60 disabled:opacity-60"
              >
                {exportEnCours ? "Génération…" : "Fiche PDF"}
              </button>
            </div>

            <h2 className="font-landing italic text-base mb-3">Notes</h2>

            {fiche.notes.length === 0 ? (
              <p className="text-sm text-ivoire/50">
                Aucun devoir pour cette période.
              </p>
            ) : (
              <ul className="space-y-2">
                {fiche.notes.map((n) => (
                  <li
                    key={n.devoirId}
                    className="rounded-xl border border-champagne/10 bg-obsidienne-light px-3 py-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {n.devoirNom}
                        </p>
                        <p className="text-xs text-ivoire/50 mt-0.5">
                          {n.type === "INTERROGATION"
                            ? "Interrogation"
                            : "Devoir"}{" "}
                          /{n.baremeMax} · coeff. {n.coefficient} · {n.date}
                                                  </p>
                      </div>
                      <div className="text-right shrink-0">
                        {n.absent ? (
                          <span className="text-sm text-amber-400/90">
                            Absent
                          </span>
                        ) : n.valeur !== null ? (
                          <span className="text-sm font-medium text-champagne">
                            {n.valeur}
                            <span className="text-ivoire/40 font-normal">
                              /{n.baremeMax}
                            </span>
                          </span>
                        ) : (
                          <span className="text-sm text-ivoire/40">—</span>
                        )}
                        {!n.absent && n.valeur !== null && n.ajustement !== 0 && (
                          <span
                            className={`block text-xs ${
                              n.ajustement > 0 ? "text-emerald-300" : "text-red-300"
                            }`}
                          >
                            {n.ajustement > 0 ? "+" : "−"}
                            {Math.abs(n.ajustement)} pt{Math.abs(n.ajustement) > 1 ? "s" : ""}
                            {n.motif ? ` · ${n.motif}` : ""}
                          </span>
                        )}
                        {n.etat === "non_retenue" && (
                          <span className="block text-xs text-ivoire/40">
                            Non retenue — la meilleure note du groupe compte
                          </span>
                        )}
                        {n.etat === "retenue" && (
                          <span className="block text-xs text-champagne/70">
                            Meilleure note retenue
                          </span>
                        )}
                        {n.etat === "ecartee" && (
                          <span className="block text-xs text-ivoire/40">
                            Écartée du calcul
                          </span>
                        )}
                      </div>
                    </div>
                    <Link
                      href={`/devoirs/${n.devoirId}?classeId=${classeId}`}
                      className="inline-block mt-2 text-xs text-champagne/80 hover:text-champagne"
                    >
                      Ouvrir la grille de saisie →
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {periodeId && (
              <SectionAppreciation
                key={`${fiche.eleve.id}-${periodeId}`}
                classeId={classeId as string}
                eleveId={fiche.eleve.id}
                periodeId={periodeId}
                moyenne={fiche.moyenne}
                initiale={fiche.appreciation}
              />
            )}
          </>
        )}
      </main>
      <ModaleUpgrade
        ouvert={modaleUpgradeOuverte}
        onFermer={() => setModaleUpgradeOuverte(false)}
        message={messageLimite}
      />
    </div>
  );
}
