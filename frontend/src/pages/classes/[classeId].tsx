import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  listerClasses,
  listerEleves,
  listerDevoirs,
  Classe,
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

  const [classe, setClasse] = useState<Classe | null>(null);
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

  useEffect(() => {
    if (!classeId) return;
    listerClasses()
      .then((liste) => setClasse(liste.find((c) => c.id === classeId) ?? null))
      .catch(() => {});
  }, [classeId]);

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
    <div className="min-h-screen bg-craie text-encre font-landing-sans overflow-x-hidden">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto w-full">
        <BoutonRetour href="/classes" label="Mes classes" />

        <h1 className="font-landing font-extrabold text-2xl sm:text-3xl leading-tight">
          {classe ? classe.nom : "Ma classe"}
        </h1>
        <p className="text-sm text-encre/74 mt-1 mb-5">
          {classe ? `${classe.niveau} · ` : ""}
          {chargementEleves
            ? "Chargement…"
            : `${nombreEleves} élève${nombreEleves > 1 ? "s" : ""}`}
          {periodeActive ? ` · ${periodeActive.nom}` : ""}
        </p>

        {/* Accès rapides : grosses cartes, tout est visible d'un coup d'œil */}
        <div className="grid grid-cols-2 gap-3 mb-8">
          <Link
            href={`/classes/${classeId}/feuille`}
            className="col-span-2 flex items-center gap-4 rounded-2xl bg-emeraude text-craie p-4 shadow-sm active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true" className="text-3xl">📝</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-extrabold leading-tight">Notes de la classe</span>
              <span className="block text-sm text-craie/90">Voir et saisir toutes les notes</span>
            </span>
            <span aria-hidden="true" className="text-2xl">›</span>
          </Link>

          <Link
            href={`/classes/${classeId}/eleves`}
            className="flex flex-col gap-2 rounded-2xl border-2 border-emeraude/25 bg-carte p-4 active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true" className="text-3xl">👥</span>
            <span className="block text-base font-extrabold leading-tight">Élèves</span>
            <span className="block text-xs text-encre/74">
              {nombreEleves === 0 && !chargementEleves ? "Ajouter ou importer" : "Liste et ajout"}
            </span>
          </Link>

          <Link
            href={`/notes/${classeId}`}
            className="flex flex-col gap-2 rounded-2xl border-2 border-jaune bg-jaune/20 p-4 active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true" className="text-3xl">🏆</span>
            <span className="block text-base font-extrabold leading-tight">Moyennes et rangs</span>
            <span className="block text-xs text-encre/80">Classement de la classe</span>
          </Link>

          <Link
            href={`/classes/${classeId}/statistiques`}
            className="col-span-2 flex items-center gap-4 rounded-2xl border-2 border-orange/40 bg-orange/10 p-4 active:scale-[0.99] transition-transform"
          >
            <span aria-hidden="true" className="text-3xl">📊</span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-extrabold leading-tight">Statistiques</span>
              <span className="block text-xs text-encre/80">Moyenne, réussite, élèves en difficulté</span>
            </span>
            <span aria-hidden="true" className="text-2xl">›</span>
          </Link>
        </div>

        {/* Devoirs : visibles tout de suite, avec de gros boutons d'action */}
        <h2 className="font-landing font-extrabold text-xl mb-1">Devoirs et interrogations</h2>
        <p className="text-sm text-encre/74 mb-4">
          {periodeActive
            ? `${periodeActive.nom} · ${periodeActive.annee_scolaire}. Pour changer de trimestre, utilise le menu « Période » en haut de l'écran.`
            : "Chargement du trimestre…"}
        </p>

        {nombreEleves === 0 && !chargementEleves ? (
          <div className="rounded-2xl border-2 border-dashed border-emeraude/40 bg-emeraude/5 p-5 mb-6 text-center">
            <p className="text-base font-bold mb-1">Première étape : ajoute tes élèves</p>
            <p className="text-sm text-encre/74 mb-4">
              Il faut d&apos;abord la liste des élèves avant de créer des devoirs.
            </p>
            <Link
              href={`/classes/${classeId}/eleves`}
              className="inline-flex w-full justify-center rounded-xl bg-emeraude text-craie font-bold px-5 py-3.5 text-base"
            >
              Ajouter les élèves
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3 mb-5">
            <button
              type="button"
              onClick={() => setAfficherFormulaireDevoir((v) => !v)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emeraude text-craie font-extrabold px-5 py-4 text-base shadow-sm active:scale-[0.99] transition-transform"
            >
              <span aria-hidden="true" className="text-xl leading-none">{afficherFormulaireDevoir ? "✕" : "＋"}</span>
              {afficherFormulaireDevoir ? "Fermer" : "Ajouter un devoir ou une interrogation"}
            </button>
            {periodeActive && periodes.length > 1 && (
              <button
                type="button"
                onClick={() => setCopieOuverte(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-emeraude text-emeraude font-bold px-5 py-3.5 text-base active:scale-[0.99] transition-transform"
              >
                <span aria-hidden="true">📋</span>
                Copier les devoirs d&apos;un autre trimestre
              </button>
            )}
          </div>
        )}

        {afficherFormulaireDevoir && (
          <form
            onSubmit={soumettreNouveauDevoir}
            className="space-y-4 bg-carte rounded-2xl border-2 border-emeraude/30 p-4 mb-5"
          >
            {!periodeActive ? (
              <p className="text-sm text-emeraude">Chargement de la période…</p>
            ) : (
              <>
                <p className="text-sm text-encre/74">
                  Ce devoir sera ajouté à <strong>{periodeActive.nom}</strong>.
                </p>
                <label className="block">
                  <span className="block text-sm font-bold mb-1.5">Nom du devoir</span>
                  <input
                    placeholder="ex. Interrogation 1"
                    value={nomDevoir}
                    onChange={(e) => setNomDevoir(e.target.value)}
                    required
                    className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude"
                  />
                </label>
                <label className="block">
                  <span className="block text-sm font-bold mb-1.5">Type</span>
                  <select
                    value={typeDevoir}
                    onChange={(e) => setTypeDevoir(e.target.value as TypeDevoir)}
                    className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base focus:outline-none focus:border-emeraude"
                  >
                    <option value="DEVOIR">Devoir (noté sur 20)</option>
                    <option value="INTERROGATION">Interrogation (notée sur 10)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="block text-sm font-bold mb-1.5">Date</span>
                  <input
                    type="date"
                    value={dateDevoir}
                    onChange={(e) => setDateDevoir(e.target.value)}
                    required
                    className="w-full rounded-xl bg-craie border-2 border-emeraude/25 px-4 py-3 text-base focus:outline-none focus:border-emeraude"
                  />
                </label>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emeraude text-craie font-extrabold px-4 py-3.5 text-base"
                >
                  Créer le devoir
                </button>
              </>
            )}
          </form>
        )}

        {chargementDevoirs ? (
          <div className="space-y-3 mb-6">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : devoirs.length === 0 ? (
          nombreEleves > 0 && (
            <p className="rounded-2xl bg-carte border border-emeraude/20 p-5 text-center text-sm text-encre/74 mb-6">
              {periodeActive
                ? `Aucun devoir pour le ${periodeActive.nom.toLowerCase()}. Appuie sur le bouton vert pour en ajouter un.`
                : "Aucun devoir pour le moment."}
            </p>
          )
        ) : (
          <ul className="space-y-3 mb-6">
            {devoirs.map((devoir) => (
              <li
                key={devoir.id}
                className="rounded-2xl border-2 border-emeraude/20 bg-carte p-4"
              >
                <p className="text-base font-extrabold leading-snug break-words">{devoir.nom}</p>
                <p className="text-sm text-encre/74 mt-0.5 mb-3">
                  {devoir.type === "INTERROGATION" ? "Interrogation sur 10" : "Devoir sur 20"} ·{" "}
                  {devoir.date}
                </p>
                <Link
                  href={`/devoirs/${devoir.id}?classeId=${classeId}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emeraude text-craie font-bold px-4 py-3 text-base mb-2"
                >
                  <span aria-hidden="true">✏️</span> Voir et saisir les notes
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDevoirAModifier(devoir)}
                    className="rounded-xl border-2 border-emeraude/40 text-emeraude font-bold px-3 py-2.5 text-sm"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => gererSuppressionDevoir(devoir.id)}
                    className="rounded-xl border-2 border-red-300 text-red-600 font-bold px-3 py-2.5 text-sm"
                  >
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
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
