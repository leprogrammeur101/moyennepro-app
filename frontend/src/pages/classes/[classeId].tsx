import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  listerEleves,
  listerDevoirs,
  creerDevoir,
  supprimerDevoir,
  listerPeriodes,
  creerPeriode,
  modifierPeriode,
  supprimerPeriode,
  Devoir,
  Periode,
  TypeDevoir,
} from "../../lib/api";
import { useRequireAuth } from "../../lib/useAuth";
import Navbar from "../../components/Navbar";
import BoutonRetour from "../../components/BoutonRetour";
import { Skeleton } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";

export default function DetailClasse() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;

  const [nombreEleves, setNombreEleves] = useState(0);
  const [chargementEleves, setChargementEleves] = useState(true);

  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [chargementDevoirs, setChargementDevoirs] = useState(true);
  const [periodes, setPeriodes] = useState<Periode[]>([]);
  const [periodeSelectionneeId, setPeriodeSelectionneeId] = useState("");
  const [afficherFormulaireDevoir, setAfficherFormulaireDevoir] =
    useState(false);
  const [afficherFormulairePeriode, setAfficherFormulairePeriode] =
    useState(false);
  const [periodeEnEdition, setPeriodeEnEdition] = useState<Periode | null>(null);
  const [nomPeriode, setNomPeriode] = useState("");
  const [anneePeriode, setAnneePeriode] = useState("2026-2027");
  const [dateDebutPeriode, setDateDebutPeriode] = useState("");
  const [dateFinPeriode, setDateFinPeriode] = useState("");
  const [nomDevoir, setNomDevoir] = useState("");
  const [typeDevoir, setTypeDevoir] = useState<TypeDevoir>("DEVOIR");
  const [periodeIdDevoir, setPeriodeIdDevoir] = useState("");
  const [dateDevoir, setDateDevoir] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const { showToast } = useToast();

  function chargerEleves() {
    if (!classeId) return;
    setChargementEleves(true);
    listerEleves(classeId as string)
      .then((liste) => setNombreEleves(liste.length))
      .finally(() => setChargementEleves(false));
  }

  function chargerDevoirs(periodeId?: string) {
    if (!classeId) return;
    setChargementDevoirs(true);
    listerDevoirs(classeId as string, periodeId || undefined)
      .then(setDevoirs)
      .finally(() => setChargementDevoirs(false));
  }

  useEffect(() => {
    chargerEleves();
    listerPeriodes().then((liste) => {
      setPeriodes(liste);
      if (liste.length > 0) {
        const premiere = liste[0].id;
        setPeriodeSelectionneeId(premiere);
        setPeriodeIdDevoir(premiere);
      }
    });
  }, [classeId]);

  // Recharger les devoirs quand la période sélectionnée change
  useEffect(() => {
    if (!classeId) return;
    chargerDevoirs(periodeSelectionneeId || undefined);
  }, [classeId, periodeSelectionneeId]);

  function ouvrirFormulaireNouvellePeriode() {
    setPeriodeEnEdition(null);
    setNomPeriode("");
    setAnneePeriode("2026-2027");
    setDateDebutPeriode("");
    setDateFinPeriode("");
    setAfficherFormulairePeriode(true);
  }

  function ouvrirFormulaireEditionPeriode(p: Periode) {
    setPeriodeEnEdition(p);
    setNomPeriode(p.nom);
    setAnneePeriode(p.annee_scolaire);
    setDateDebutPeriode(p.date_debut);
    setDateFinPeriode(p.date_fin);
    setAfficherFormulairePeriode(true);
  }

  function fermerFormulairePeriode() {
    setAfficherFormulairePeriode(false);
    setPeriodeEnEdition(null);
    setNomPeriode("");
    setDateDebutPeriode("");
    setDateFinPeriode("");
  }

  async function creerPeriodeParDefaut() {
    try {
      const periode = await creerPeriode({
        nom: "Trimestre 1",
        annee_scolaire: "2026-2027",
        date_debut: "2026-09-01",
        date_fin: "2026-12-20",
      });
      setPeriodes((prev) => [...prev, periode]);
      setPeriodeSelectionneeId(periode.id);
      setPeriodeIdDevoir(periode.id);
      showToast("Trimestre 1 créé", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de créer la période",
        "error"
      );
    }
  }

  async function soumettrePeriode(e: React.FormEvent) {
    e.preventDefault();
    if (!nomPeriode.trim() || !anneePeriode.trim() || !dateDebutPeriode || !dateFinPeriode) {
      showToast("Remplis tous les champs de la période", "error");
      return;
    }
    try {
      if (periodeEnEdition) {
        const periode = await modifierPeriode(periodeEnEdition.id, {
          nom: nomPeriode.trim(),
          annee_scolaire: anneePeriode.trim(),
          date_debut: dateDebutPeriode,
          date_fin: dateFinPeriode,
        });
        setPeriodes((prev) =>
          prev
            .map((p) => (p.id === periode.id ? periode : p))
            .sort((a, b) => a.date_debut.localeCompare(b.date_debut))
        );
        showToast(`Période « ${periode.nom} » mise à jour`, "success");
      } else {
        const periode = await creerPeriode({
          nom: nomPeriode.trim(),
          annee_scolaire: anneePeriode.trim(),
          date_debut: dateDebutPeriode,
          date_fin: dateFinPeriode,
        });
        setPeriodes((prev) =>
          [...prev, periode].sort((a, b) =>
            a.date_debut.localeCompare(b.date_debut)
          )
        );
        setPeriodeSelectionneeId(periode.id);
        setPeriodeIdDevoir(periode.id);
        showToast(`Période « ${periode.nom} » créée`, "success");
      }
      fermerFormulairePeriode();
    } catch (err: any) {
      showToast(
        err?.response?.data?.message ||
          (periodeEnEdition
            ? "Impossible de modifier la période"
            : "Impossible de créer la période"),
        "error"
      );
    }
  }

  async function gererSuppressionPeriode(periode: Periode) {
    if (
      !confirm(
        `Supprimer la période « ${periode.nom} » ?\n\nAttention : la suppression est refusée s'il reste des devoirs rattachés à cette période.`
      )
    ) {
      return;
    }
    try {
      await supprimerPeriode(periode.id);
      setPeriodes((prev) => {
        const suite = prev.filter((p) => p.id !== periode.id);
        if (periodeSelectionneeId === periode.id) {
          const nouvelle = suite[0]?.id || "";
          setPeriodeSelectionneeId(nouvelle);
          setPeriodeIdDevoir(nouvelle);
        }
        return suite;
      });
      showToast(`Période « ${periode.nom} » supprimée`, "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de supprimer la période",
        "error"
      );
    }
  }

  async function soumettreNouveauDevoir(e: React.FormEvent) {
    e.preventDefault();
    if (!classeId || !periodeIdDevoir) return;

    try {
      await creerDevoir(classeId as string, {
        nom: nomDevoir,
        type: typeDevoir,
        periodeId: periodeIdDevoir,
        date: dateDevoir,
      });
      setNomDevoir("");
      setAfficherFormulaireDevoir(false);
      // Recharge en respectant le filtre de période courant
      chargerDevoirs(periodeSelectionneeId || undefined);
      showToast("Devoir créé", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de créer le devoir",
        "error"
      );
    }
  }

  async function gererSuppressionDevoir(devoirId: string) {
    if (!classeId) return;
    if (!confirm("Supprimer ce devoir et toutes les notes associées ?")) return;

    try {
      await supprimerDevoir(classeId as string, devoirId);
      chargerDevoirs(periodeSelectionneeId || undefined);
      showToast("Devoir supprimé", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de supprimer le devoir",
        "error"
      );
    }
  }

  const periodeActive = periodes.find((p) => p.id === periodeSelectionneeId);

  return (
    <div className="min-h-screen bg-obsidienne text-ivoire font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto w-full">
        <BoutonRetour href="/classes" label="Mes classes" />

        <h1 className="font-landing italic text-xl sm:text-2xl mb-4">
          Classe
        </h1>

        <Link
          href={`/classes/${classeId}/eleves`}
          className="flex items-center justify-between gap-3 rounded-2xl border border-champagne/10 bg-obsidienne-light p-4 mb-6 hover:border-champagne/30 transition-colors"
        >
          <div className="min-w-0">
            <p className="font-medium">Élèves</p>
            <p className="text-sm text-ivoire/50">
              {chargementEleves
                ? "Chargement…"
                : nombreEleves === 0
                  ? "Aucun élève — ajouter ou importer"
                  : `${nombreEleves} élève${nombreEleves > 1 ? "s" : ""}`}
            </p>
          </div>
          <span className="text-champagne text-sm shrink-0">Gérer →</span>
        </Link>

        {/* Gestion des périodes / trimestres */}
        <div className="mb-4 rounded-2xl border border-champagne/10 bg-obsidienne-light p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-medium text-ivoire/80">
              Périodes (trimestres)
            </h3>
            <button
              type="button"
              onClick={() =>
                afficherFormulairePeriode
                  ? fermerFormulairePeriode()
                  : ouvrirFormulaireNouvellePeriode()
              }
              className="text-sm text-champagne shrink-0"
            >
              {afficherFormulairePeriode ? "Annuler" : "+ Nouvelle période"}
            </button>
          </div>

          {periodes.length === 0 ? (
            <p className="text-sm text-ivoire/50 mb-2">
              Aucune période.{" "}
              <button
                type="button"
                onClick={creerPeriodeParDefaut}
                className="underline text-champagne"
              >
                Créer « Trimestre 1 » (2026-2027)
              </button>
            </p>
          ) : (
            <>
              {/* Sélecteur de période active */}
              <div className="mb-3">
                <label className="block text-xs text-ivoire/50 mb-1">
                  Période active (filtre les devoirs et les notes)
                </label>
                <select
                  value={periodeSelectionneeId}
                  onChange={(e) => {
                    setPeriodeSelectionneeId(e.target.value);
                    setPeriodeIdDevoir(e.target.value);
                  }}
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                >
                  {periodes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom} · {p.annee_scolaire}
                    </option>
                  ))}
                </select>
                {periodeActive && (
                  <p className="text-xs text-ivoire/45 mt-1">
                    {periodeActive.date_debut} → {periodeActive.date_fin}
                  </p>
                )}
              </div>

              <ul className="text-sm text-ivoire/70 space-y-2 mb-2">
                {periodes.map((p) => (
                  <li
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 border ${
                      p.id === periodeSelectionneeId
                        ? "border-champagne/30 bg-champagne/5"
                        : "border-transparent"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-ivoire/90">{p.nom}</span>
                      <span className="text-ivoire/50">
                        {" "}· {p.annee_scolaire}
                      </span>
                      <span className="block text-xs text-ivoire/40">
                        {p.date_debut} → {p.date_fin}
                      </span>
                    </span>
                    <span className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => ouvrirFormulaireEditionPeriode(p)}
                        className="text-xs text-champagne hover:underline"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => gererSuppressionPeriode(p)}
                        className="text-xs text-red-400 hover:text-red-300"
                      >
                        Supprimer
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {afficherFormulairePeriode && (
            <form
              onSubmit={soumettrePeriode}
              className="space-y-2 mt-2 border-t border-champagne/10 pt-3"
            >
              <p className="text-xs text-ivoire/50 mb-1">
                {periodeEnEdition
                  ? `Modifier « ${periodeEnEdition.nom} »`
                  : "Nouvelle période"}
              </p>
              <input
                placeholder="Nom (ex. Trimestre 2)"
                value={nomPeriode}
                onChange={(e) => setNomPeriode(e.target.value)}
                required
                className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
              />
              <input
                placeholder="Année scolaire (ex. 2026-2027)"
                value={anneePeriode}
                onChange={(e) => setAnneePeriode(e.target.value)}
                required
                pattern="\d{4}-\d{4}"
                title="Format attendu : 2026-2027"
                className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-ivoire/50">
                  Date début
                  <input
                    type="date"
                    value={dateDebutPeriode}
                    onChange={(e) => setDateDebutPeriode(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                  />
                </label>
                <label className="text-xs text-ivoire/50">
                  Date fin
                  <input
                    type="date"
                    value={dateFinPeriode}
                    onChange={(e) => setDateFinPeriode(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02]"
              >
                {periodeEnEdition ? "Enregistrer" : "Créer la période"}
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-landing italic text-base sm:text-lg">
            Devoirs et interrogations
            {periodeActive ? (
              <span className="text-sm font-normal not-italic text-ivoire/50 ml-2">
                — {periodeActive.nom}
              </span>
            ) : null}
          </h2>
          {nombreEleves > 0 && (
            <button
              onClick={() => setAfficherFormulaireDevoir((v) => !v)}
              className="text-sm text-champagne shrink-0"
            >
              {afficherFormulaireDevoir ? "Annuler" : "+ Nouveau"}
            </button>
          )}
        </div>

        {nombreEleves === 0 && !chargementEleves && (
          <p className="text-sm text-ivoire/50 mb-4 leading-relaxed">
            Ajoute des élèves avant de créer des devoirs.{" "}
            <Link
              href={`/classes/${classeId}/eleves`}
              className="underline text-champagne"
            >
              Gérer les élèves
            </Link>
            .
          </p>
        )}

        {afficherFormulaireDevoir && (
          <form
            onSubmit={soumettreNouveauDevoir}
            className="space-y-3 bg-obsidienne-light rounded-2xl border border-champagne/10 p-3 sm:p-4 mb-4"
          >
            {periodes.length === 0 ? (
              <div className="text-sm text-champagne/80">
                Aucune période créée. Crée d&apos;abord une période ci-dessus, ou{" "}
                <button
                  type="button"
                  onClick={creerPeriodeParDefaut}
                  className="underline text-champagne"
                >
                  créer « Trimestre 1 » (2026-2027)
                </button>
                .
              </div>
            ) : (
              <>
                <input
                  placeholder="Nom (ex. Interrogation 1)"
                  value={nomDevoir}
                  onChange={(e) => setNomDevoir(e.target.value)}
                  required
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm placeholder:text-ivoire/30 focus:outline-none focus:border-champagne/40"
                />
                <select
                  value={typeDevoir}
                  onChange={(e) =>
                    setTypeDevoir(e.target.value as TypeDevoir)
                  }
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                >
                  <option value="DEVOIR">Devoir (/20, coefficient 1)</option>
                  <option value="INTERROGATION">
                    Interrogation (/10, coefficient 0,5)
                  </option>
                </select>
                <select
                  value={periodeIdDevoir}
                  onChange={(e) => setPeriodeIdDevoir(e.target.value)}
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                >
                  {periodes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom} ({p.annee_scolaire})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dateDevoir}
                  onChange={(e) => setDateDevoir(e.target.value)}
                  required
                  className="w-full rounded-xl bg-obsidienne border border-champagne/15 px-3 py-2.5 text-sm focus:outline-none focus:border-champagne/40"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02]"
                >
                  Créer
                </button>
              </>
            )}
          </form>
        )}

        {chargementDevoirs ? (
          <div className="space-y-2 mb-6">
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
          </div>
        ) : devoirs.length === 0 ? (
          <p className="text-sm text-ivoire/50 mb-6">
            {periodeActive
              ? `Aucun devoir pour « ${periodeActive.nom} ».`
              : "Aucun devoir créé pour cette classe."}
          </p>
        ) : (
          <div className="space-y-2 mb-6">
            {devoirs.map((devoir) => (
              <div
                key={devoir.id}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 rounded-2xl border border-champagne/10 bg-obsidienne-light p-3"
              >
                <Link
                  href={`/devoirs/${devoir.id}?classeId=${classeId}`}
                  className="flex-1 min-w-0"
                >
                  <p className="font-medium truncate">{devoir.nom}</p>
                  <p className="text-sm text-ivoire/50">
                    {devoir.type === "INTERROGATION"
                      ? "Interrogation /10"
                      : "Devoir /20"}{" "}
                    · {devoir.date}
                    {devoir.periode && (
                      <span className="text-ivoire/40">
                        {" "}· {devoir.periode.nom}
                      </span>
                    )}
                  </p>
                </Link>
                <button
                  onClick={() => gererSuppressionDevoir(devoir.id)}
                  className="self-end sm:self-center shrink-0 text-sm text-red-400 hover:text-red-300 px-2 py-1"
                >
                  Supprimer
                </button>
              </div>
            ))}
          </div>
        )}

        {nombreEleves > 0 && periodeSelectionneeId && (
          <Link
            href={`/notes/${classeId}?periodeId=${periodeSelectionneeId}`}
            className="inline-flex w-full sm:w-auto justify-center rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            Voir moyennes et rangs
            {periodeActive ? ` (${periodeActive.nom})` : ""}
          </Link>
        )}
      </main>
    </div>
  );
}
