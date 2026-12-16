import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import {
  getResultatsClasse,
  telechargerPdfResultats,
  telechargerFichesPdf,
  ResultatClasse,
} from "../../lib/api";
import { echapperCsv } from "../../lib/csv";
import { useRequireAuth } from "../../lib/useAuth";
import Navbar from "../../components/Navbar";
import BoutonRetour from "../../components/BoutonRetour";
import { Skeleton, SkeletonTableau } from "../../components/Skeleton";
import ModaleUpgrade from "../../components/ModaleUpgrade";
import { useToast } from "../../components/Toast";
import { usePeriode } from "../../lib/periode";
import { formaterRang } from "../../lib/rang";
import { enregistrerFichier, lireErreurBlob } from "../../lib/telechargement";

export default function ResultatsClasse() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;

  const { periodes, periodeId, periode } = usePeriode();
  const [resultats, setResultats] = useState<ResultatClasse | null>(null);
  const [chargement, setChargement] = useState(true);
  const [export_, setExport] = useState(false);
  const { showToast } = useToast();
  const [modaleUpgradeOuverte, setModaleUpgradeOuverte] = useState(false);
  const [messageLimite, setMessageLimite] = useState("");

  useEffect(() => {
    if (!classeId || !periodeId) return;
    setChargement(true);
    getResultatsClasse(classeId as string, periodeId)
      .then(setResultats)
      .finally(() => setChargement(false));
  }, [classeId, periodeId]);

  function exporterCsv() {
    if (!resultats) return;
    const nomPeriode = periode
      ? `${periode.nom}_${periode.annee_scolaire}`.
          replace(/\s+/g, "_")
          .replace(/[^\w\-.]/g, "")
      : "periode";

    // Ordre alphabétique (nom puis prénom), pas par rang
    const tries = [...resultats.resultats].sort((a, b) => {
      const cmpNom = a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" });
      if (cmpNom !== 0) return cmpNom;
      return a.prenom.localeCompare(b.prenom, "fr", { sensitivity: "base" });
    });

    const enTete = ["Matricule", "Nom", "Prénom", "Moyenne", "Rang"];
    const lignes = tries.map((r) =>
      [
        echapperCsv(r.matricule || ""),
        echapperCsv(r.nom),
        echapperCsv(r.prenom),
        // Virgule comme séparateur décimal (format Excel FR)
        r.moyenne !== null && r.moyenne !== undefined
          ? String(r.moyenne).replace(".", ",")
          : "",
        r.rang !== null && r.rang !== undefined ? formaterRang(r.rang, r.exaequo) : "",
      ].join(";")
    );

    // BOM UTF-8 + séparateur ; pour ouverture correcte dans Excel FR/CI
    const contenu =
      "\uFEFF" + [enTete.join(";"), ...lignes].join("\r\n") + "\r\n";
    const blob = new Blob([contenu], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = `resultats_${nomPeriode}.csv`;
    lien.click();
    window.URL.revokeObjectURL(url);
    showToast("CSV téléchargé (ordre alphabétique)", "success");
  }

  async function telechargerPdf() {
    if (!classeId || !periodeId) return;
    setExport(true);
    try {
      const blob = await telechargerPdfResultats(
        classeId as string,
        periodeId
      );
      const url = window.URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = "resultats.pdf";
      lien.click();
      window.URL.revokeObjectURL(url);
      showToast("PDF téléchargé", "success");
    } catch (err: any) {
      if (
        err?.response?.status === 403 ||
        err?.response?.data?.code === "LIMITE_PDF"
      ) {
        setMessageLimite(
          err?.response?.data?.message ||
            "Limite de 5 exports PDF / mois atteinte."
        );
        setModaleUpgradeOuverte(true);
      } else {
        showToast(
          err?.response?.data?.message || "Erreur lors de l'export PDF",
          "error"
        );
      }
    } finally {
      setExport(false);
    }
  }

  const [fichesEnCours, setFichesEnCours] = useState(false);

  async function telechargerFiches() {
    if (!classeId || !periodeId) return;
    setFichesEnCours(true);
    try {
      const blob = await telechargerFichesPdf(classeId as string, periodeId);
      enregistrerFichier(blob, "fiches-classe.pdf");
      showToast("Fiches PDF téléchargées (une page par élève)", "success");
    } catch (err: any) {
      const e = await lireErreurBlob(err);
      if (e.status === 403 || e.code === "LIMITE_PDF") {
        setMessageLimite(e.message || "Limite de 5 exports PDF / mois atteinte.");
        setModaleUpgradeOuverte(true);
      } else {
        showToast(e.message || "Erreur lors de l'export des fiches", "error");
      }
    } finally {
      setFichesEnCours(false);
    }
  }

  const hrefRetour = classeId ? `/classes/${classeId}` : "/classes";

  if (periodes.length === 0) {
    return (
      <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans">
        <Navbar />
        <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
          <BoutonRetour href={hrefRetour} label="Retour à la classe" />
          <p className="text-sm text-ivoire/50">
            Chargement des périodes…
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto w-full">
        <BoutonRetour href={hrefRetour} label="Retour à la classe" />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <h1 className="font-landing italic text-xl sm:text-2xl">
            Moyennes et rangs
          </h1>
          {periode && (
            <p className="text-sm text-champagne/80">
              {periode.nom} · {periode.annee_scolaire}
            </p>
          )}
        </div>

        {chargement ? (
          <div>
            <Skeleton className="h-4 w-56 mb-4" />
            <SkeletonTableau rows={8} />
          </div>
        ) : !resultats ? (
          <p className="text-sm text-red-400">
            Impossible de charger les résultats.
          </p>
        ) : (
          <>
            <p className="text-sm text-ivoire/50 mb-4 leading-relaxed">
              Complétude de la saisie : {resultats.completude}%
              {resultats.completude < 100 &&
                " — le rang s'affichera une fois toutes les notes saisies"}
            </p>

            <div className="sm:hidden space-y-2 mb-4">
              {resultats.resultats.map((r) => (
                <div
                  key={r.eleveId}
                  className="rounded-xl border border-champagne/10 bg-obsidienne-light px-4 py-3 flex items-center justify-between gap-3"
                >
                  <span className="min-w-0 truncate">
                    <span className="text-sm font-medium">
                      {r.nom} {r.prenom}
                    </span>
                    {r.matricule && (
                      <span className="block text-xs text-ivoire/45 font-mono">
                        {r.matricule}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-4 text-sm shrink-0">
                    <span className="text-ivoire/70">{r.moyenne ?? "—"}</span>
                    <span
                      className={
                        r.rang === 1
                          ? "text-champagne font-medium"
                          : "text-ivoire/60"
                      }
                    >
                      {formaterRang(r.rang, r.exaequo)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden sm:block overflow-x-auto -mx-1 mb-4">
              <table className="w-full text-sm border border-champagne/10 bg-obsidienne-light rounded-2xl overflow-hidden">
                <thead>
                  <tr>
                    <th className="border-b border-champagne/10 px-3 py-2 text-left text-ivoire/60 font-medium">
                      Élève
                    </th>
                    <th className="border-b border-champagne/10 px-3 py-2 text-left text-ivoire/60 font-medium">
                      Moyenne
                    </th>
                    <th className="border-b border-champagne/10 px-3 py-2 text-left text-ivoire/60 font-medium">
                      Rang
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {resultats.resultats.map((r) => (
                    <tr key={r.eleveId}>
                      <td className="border-b border-champagne/5 px-3 py-2">
                        <span className="block">
                          {r.nom} {r.prenom}
                        </span>
                        {r.matricule && (
                          <span className="text-xs text-ivoire/45 font-mono">
                            {r.matricule}
                          </span>
                        )}
                      </td>
                      <td className="border-b border-champagne/5 px-3 py-2">
                        {r.moyenne ?? "—"}
                      </td>
                      <td className="border-b border-champagne/5 px-3 py-2">
                        {r.rang === 1 ? (
                          <span className="text-champagne font-medium">
                            {formaterRang(r.rang, r.exaequo)}
                          </span>
                        ) : (
                          formaterRang(r.rang, r.exaequo)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={exporterCsv}
                className="w-full sm:w-auto rounded-xl border border-champagne/25 px-4 py-2.5 text-sm hover:border-champagne/50 transition-colors"
              >
                Exporter Excel (CSV)
              </button>
              <button
                onClick={telechargerPdf}
                disabled={export_}
                className="w-full sm:w-auto rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02] disabled:opacity-60"
              >
                {export_ ? "Génération…" : "Télécharger le PDF"}
              </button>
              <button
                onClick={telechargerFiches}
                disabled={fichesEnCours}
                className="w-full sm:w-auto rounded-xl border border-champagne/25 px-4 py-2.5 text-sm hover:border-champagne/50 transition-colors disabled:opacity-60"
              >
                {fichesEnCours ? "Génération…" : "Fiches élèves (PDF)"}
              </button>
            </div>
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
