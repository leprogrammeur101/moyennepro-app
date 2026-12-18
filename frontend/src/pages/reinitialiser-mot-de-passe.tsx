import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { reinitialiserMotDePasse } from "../lib/api";
import Logo from "../components/Logo";

export default function ReinitialiserMotDePasse() {
  const router = useRouter();
  const token =
    typeof router.query.token === "string" ? router.query.token : "";

  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState(false);
  const [chargement, setChargement] = useState(false);

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);

    if (!token) {
      setErreur("Lien invalide. Demande un nouveau lien de réinitialisation.");
      return;
    }
    if (motDePasse !== confirmation) {
      setErreur("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setChargement(true);
    try {
      await reinitialiserMotDePasse(token, motDePasse);
      setSucces(true);
    } catch (err: any) {
      setErreur(
        err?.response?.data?.message ||
          "Impossible de réinitialiser le mot de passe."
      );
    } finally {
      setChargement(false);
    }
  }

  return (
    <main className="min-h-screen bg-craie text-encre font-landing-sans flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-carte border border-emeraude/20 rounded-[2rem] p-8">
        <div className="flex justify-center mb-3">
          <Logo taille={64} empile />
        </div>
        <h1 className="text-center text-encre/74 text-sm mb-6">
          Nouveau mot de passe
        </h1>

        {succes ? (
          <div className="text-center space-y-4">
            <p className="text-sm text-encre/82 leading-relaxed">
              Mot de passe mis à jour. Tu peux te connecter.
            </p>
            <Link
              href="/login"
              className="inline-block rounded-[1.25rem] bg-emeraude text-craie font-medium px-6 py-2.5 text-sm transition-all hover:scale-[1.01]"
            >
              Se connecter
            </Link>
          </div>
        ) : (
          <form onSubmit={soumettre} className="space-y-3">
            <input
              type="password"
              placeholder="Nouveau mot de passe (min. 8 car.)"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm placeholder:text-encre/50 focus:outline-none focus:border-emeraude/40"
            />
            <input
              type="password"
              placeholder="Confirmer le mot de passe"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm placeholder:text-encre/50 focus:outline-none focus:border-emeraude/40"
            />
            {erreur && <p className="text-sm text-red-600">{erreur}</p>}
            <button
              type="submit"
              disabled={chargement || !token}
              className="w-full rounded-[1.25rem] bg-emeraude text-craie font-medium py-2.5 text-sm transition-all hover:scale-[1.01] disabled:opacity-60"
            >
              {chargement ? "Enregistrement…" : "Enregistrer"}
            </button>
          </form>
        )}

        {!succes && (
          <p className="text-center text-xs text-encre/66 mt-5">
            <Link
              href="/mot-de-passe-oublie"
              className="text-emeraude hover:underline"
            >
              Demander un nouveau lien
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
