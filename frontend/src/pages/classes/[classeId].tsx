import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  listerEleves,
  listerDevoirs,
  creerDevoir,
  supprimerDevoir,
  Devoir,
  TypeDevoir,
} from "../../lib/api";
import { useRequireAuth } from "../../lib/useAuth";
import Navbar from "../../components/Navbar";
import BoutonRetour from "../../components/BoutonRetour";
import { Skeleton } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import { usePeriode } from "../../lib/periode";
import ModaleCopieDevoirs from "../../components/ModaleCopieDevoirs";
import ModaleModifierDevoir from "../../components/ModaleModifierDevoir";

export default function DetailClasse() {
  useRequireAuth();
  const router = useRouter();
  const { classeId } = router.query;

  const [nombreEleves, setNombreEleves] = useState(0);
  const [chargementEleves, setChargementEleves] = useState(true);

  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [chargementDevoirs, setChargementDevoirs] = useState(true);
  const { periodeId, periode: periodeActive, periodes } = usePeriode();
  const [copieOuverte, setCopieOuverte] = useState(false);
  const [devoirAModifier, setDevoirAModifier] = useState<Devoir | null>(null);
  const [afficherFormulaireDevoir, setAfficherFormulaireDevoir] =
    useState(false);
  const [nomDevoir, setNomDevoir] = useState("");
  const [typeDevoir, setTypeDevoir] = useState<TypeDevoir>("DEVOIR");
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
  }, [classeId]);

  // Recharger les devoirs quand la période globale change
  useEffect(() => {
    if (!classeId || !periodeId) return;
    chargerDevoirs(periodeId);
  }, [classeId, periodeId]);

  async function soumettreNouveauDevoir(e: React.FormEvent) {
    e.preventDefault();
    if (!classeId || !periodeId) return;

    try {
      await creerDevoir(classeId as string, {
        nom: nomDevoir,
        type: typeDevoir,
        periodeId,
        date: dateDevoir,
      });
      setNomDevoir("");
      setAfficherFormulaireDevoir(false);
      // Recharge en respectant le filtre de période courant
      chargerDevoirs(periodeId);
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
      chargerDevoirs(periodeId);
      showToast("Devoir supprimé", "success");
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible de supprimer le devoir",
        "error"
      );
    }
  }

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

        <Link
          href={`/classes/${classeId}/feuille`}
          className="flex items-center justify-between gap-3 rounded-2xl border border-champagne/25 bg-champagne/5 p-4 mb-6 hover:border-champagne/50 transition-colors"
        >
          <div className="min-w-0">
            <p className="font-medium">Feuille de notes</p>
            <p className="text-sm text-ivoire/50">
              Toutes les notes de la classe dans un tableau — voir et saisir au même endroit
            </p>
          </div>
          <span className="text-champagne text-sm shrink-0">Ouvrir →</span>
        </Link>

        <Link
          href={`/classes/${classeId}/statistiques`}
          className="flex items-center justify-between gap-3 rounded-2xl border border-champagne/15 p-4 mb-6 hover:border-champagne/40 transition-colors"
        >
          <div className="min-w-0">
            <p className="font-medium">Statistiques de la classe</p>
            <p className="text-sm text-ivoire/50">
              Moyenne, taux de réussite, répartition et élèves sous la moyenne
            </p>
          </div>
          <span className="text-champagne text-sm shrink-0">Voir →</span>
        </Link>

        {/* Période active (choisie dans la barre de navigation) */}
        {periodeActive && (
          <div className="mb-4 rounded-2xl border border-champagne/25 bg-champagne/5 px-4 py-3">
            <p className="text-sm font-medium text-champagne">
              {periodeActive.nom} · {periodeActive.annee_scolaire}
            </p>
            <p className="text-xs text-ivoire/50 mt-0.5">
              Change de trimestre depuis le sélecteur « Période » de la barre de
              navigation : les devoirs et les notes affichés suivent ce choix.
            </p>
          </div>
        )}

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
            <div className="flex items-center gap-4 shrink-0">
              {periodeActive && periodes.length > 1 && (
                <button
                  onClick={() => setCopieOuverte(true)}
                  className="text-sm text-champagne/80 hover:text-champagne"
                  title="Reprendre les devoirs d'un autre trimestre"
                >
                  Copier d&apos;un autre trimestre
                </button>
              )}
              <button
                onClick={() => setAfficherFormulaireDevoir((v) => !v)}
                className="text-sm text-champagne"
              >
                {afficherFormulaireDevoir ? "Annuler" : "+ Nouveau"}
              </button>
            </div>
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
            {!periodeActive ? (
              <p className="text-sm text-champagne/80">Chargement de la période…</p>
            ) : (
              <>
                <p className="text-xs text-ivoire/50">
                  Ce devoir sera rattaché à {periodeActive.nom} ({periodeActive.annee_scolaire}).
                </p>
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
                <div className="self-end sm:self-center shrink-0 flex items-center gap-1">
                  <button
                    onClick={() => setDevoirAModifier(devoir)}
                    className="text-sm text-champagne/80 hover:text-champagne px-2 py-1"
                  >
                    Modifier
                  </button>
                  <button
                    onClick={() => gererSuppressionDevoir(devoir.id)}
                    className="text-sm text-red-400 hover:text-red-300 px-2 py-1"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {nombreEleves > 0 && periodeId && (
          <Link
            href={`/notes/${classeId}`}
            className="inline-flex w-full sm:w-auto justify-center rounded-xl bg-champagne text-obsidienne font-medium px-4 py-2.5 text-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            Voir moyennes et rangs
            {periodeActive ? ` (${periodeActive.nom})` : ""}
          </Link>
        )}
      </main>

      {copieOuverte && periodeActive && classeId && (
        <ModaleCopieDevoirs
          classeId={classeId as string}
          periodes={periodes}
          periodeCible={periodeActive}
          onFermer={() => setCopieOuverte(false)}
          onTermine={(r) => {
            setCopieOuverte(false);
            chargerDevoirs(periodeId);
            const ignores = r.ignores.length;
            showToast(
              `${r.crees} devoir${r.crees > 1 ? "s" : ""} copié${r.crees > 1 ? "s" : ""}` +
                (ignores > 0
                  ? ` · ${ignores} ignoré${ignores > 1 ? "s" : ""} (déjà présent${ignores > 1 ? "s" : ""})`
                  : ""),
              r.crees > 0 ? "success" : "error"
            );
          }}
        />
      )}

      {devoirAModifier && classeId && (
        <ModaleModifierDevoir
          classeId={classeId as string}
          devoir={devoirAModifier}
          onFermer={() => setDevoirAModifier(null)}
          onModifie={() => {
            setDevoirAModifier(null);
            chargerDevoirs(periodeId);
            showToast("Devoir modifié", "success");
          }}
        />
      )}
    </div>
  );
}
