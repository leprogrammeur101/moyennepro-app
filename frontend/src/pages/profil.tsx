import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  obtenirProfil,
  mettreAJourProfil,
  listerMatieres,
  Profil,
} from "../lib/api";
import { useRequireAuth, mettreAJourEnseignantLocal } from "../lib/useAuth";
import Navbar from "../components/Navbar";
import BoutonRetour from "../components/BoutonRetour";
import { Skeleton } from "../components/Skeleton";
import { useToast } from "../components/Toast";

export default function PageProfil() {
  useRequireAuth();
  const router = useRouter();

  const [profil, setProfil] = useState<Profil | null>(null);
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [matieresDisponibles, setMatieresDisponibles] = useState<string[]>([]);
  const [matiereChoisie, setMatiereChoisie] = useState("");
  const [autreMatiere, setAutreMatiere] = useState("");
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    Promise.all([obtenirProfil(), listerMatieres()]).then(([p, matieres]) => {
      setProfil(p);
      setNom(p.nom);
      setPrenom(p.prenom);
      setMatieresDisponibles(matieres);
      setMatiereChoisie(
        p.matiere && matieres.includes(p.matiere)
          ? p.matiere
          : (matieres[0] ?? "")
      );
      setChargement(false);
    });
  }, []);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const nomMatiere =
      matiereChoisie === "__autre__" ? autreMatiere : matiereChoisie;
    if (!nomMatiere.trim()) {
      setErreur("Choisis ou renseigne une matière.");
      return;
    }
    setErreur(null);
    setConfirmation(false);
    setEnregistrement(true);
    try {
      const miseAJour = await mettreAJourProfil({
        nom,
        prenom,
        matiere: nomMatiere,
      });
      mettreAJourEnseignantLocal({
        nom: miseAJour.nom,
        prenom: miseAJour.prenom,
        matiere: miseAJour.matiere,
      });

      if (!profil?.matiere) {
        router.push("/dashboard");
      } else {
        setProfil(miseAJour);
        showToast("Profil mis à jour", "success");
      }
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Impossible d'enregistrer le profil.",
        "error"
      );
    } finally {
      setEnregistrement(false);
    }
  }

  if (chargement) {
    return (
      <div className="min-h-screen bg-craie text-encre font-landing-sans">
        <Navbar />
        <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
          <BoutonRetour href="/dashboard" label="Tableau de bord" />
          <Skeleton className="h-8 w-32 mb-6" />
          <div className="space-y-4 rounded-2xl border border-emeraude/20 bg-carte p-4">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-2/3 rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-xl mt-2" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-craie text-encre font-landing-sans">
      <Navbar />
      <main className="px-4 py-5 sm:p-6 max-w-xl mx-auto">
        <BoutonRetour href="/dashboard" label="Tableau de bord" />
        <h1 className="font-landing font-bold text-2xl mb-1">Mon profil</h1>
        <p className="text-sm text-encre/70 mb-6">{profil?.email}</p>

        {!profil?.matiere && (
          <p className="text-sm text-emeraude bg-emeraude/10 border border-emeraude/30 rounded-2xl p-3 mb-4">
            Il te reste à choisir ta matière avant de continuer — un enseignant
            n'en enseigne qu'une seule dans MoyennePro, ça détermine
            les classes que tu gères.
          </p>
        )}

        <form
          onSubmit={enregistrer}
          className="space-y-4 bg-carte rounded-2xl border border-emeraude/20 p-4"
        >
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-sm text-encre/74 block mb-1">Prénom</label>
              <input
                value={prenom}
                onChange={(e) => setPrenom(e.target.value)}
                required
                className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2 text-sm focus:outline-none focus:border-emeraude/40"
              />
            </div>
            <div className="flex-1">
              <label className="text-sm text-encre/74 block mb-1">Nom</label>
              <input
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                required
                className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2 text-sm focus:outline-none focus:border-emeraude/40"
              />
            </div>
          </div>

          <div>
            <label className="text-sm text-encre/74 block mb-1">
              Matière enseignée
            </label>
            <select
              value={matiereChoisie}
              onChange={(e) => setMatiereChoisie(e.target.value)}
              className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2 text-sm focus:outline-none focus:border-emeraude/40"
            >
              {matieresDisponibles.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="__autre__">Autre (préciser)…</option>
            </select>
          </div>

          {matiereChoisie === "__autre__" && (
            <input
              placeholder="Nom de la matière"
              value={autreMatiere}
              onChange={(e) => setAutreMatiere(e.target.value)}
              className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2 text-sm placeholder:text-encre/50 focus:outline-none focus:border-emeraude/40"
            />
          )}

          {erreur && <p className="text-sm text-red-600">{erreur}</p>}
          {confirmation && (
            <p className="text-sm text-emeraude">Profil mis à jour.</p>
          )}

          <button
            type="submit"
            disabled={enregistrement}
            className="rounded-xl bg-emeraude text-craie font-medium px-4 py-2 text-sm transition-all hover:scale-[1.02] disabled:opacity-60"
          >
            {enregistrement ? "Enregistrement…" : "Enregistrer"}
          </button>
        </form>
      </main>
    </div>
  );
}
