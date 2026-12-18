import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  connecter,
  connecterAvecGoogle,
  enregistrerSession,
} from "../lib/api";
import BoutonConnexionGoogle from "../components/BoutonConnexionGoogle";
import Logo from "../components/Logo";

export default function Connexion() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);

  async function soumettreFormulaire(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setChargement(true);
    try {
      const session = await connecter(email, motDePasse);
      enregistrerSession(session);
      router.push(session.enseignant.matiere ? "/classes" : "/profil");
    } catch (err: any) {
      setErreur(err?.response?.data?.message || "Connexion impossible.");
    } finally {
      setChargement(false);
    }
  }

  async function gererCredentialGoogle(credential: string) {
    setErreur(null);
    try {
      const session = await connecterAvecGoogle(credential);
      enregistrerSession(session);
      router.push(session.enseignant.matiere ? "/classes" : "/profil");
    } catch {
      setErreur("Connexion Google impossible.");
    }
  }

  return (
    <main className="min-h-screen bg-craie text-encre font-landing-sans flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-carte border border-emeraude/20 rounded-[2rem] p-8">
        <div className="flex justify-center mb-3">
          <Logo taille={64} empile />
        </div>
        <h1 className="text-center text-encre/74 text-sm mb-6">Connexion</h1>

        <div className="flex justify-center mb-4">
          <BoutonConnexionGoogle onCredential={gererCredentialGoogle} />
        </div>

        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-emeraude/10" />
          <span className="text-xs text-encre/66">ou</span>
          <div className="h-px flex-1 bg-emeraude/10" />
        </div>

        <form onSubmit={soumettreFormulaire} className="space-y-3">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm placeholder:text-encre/50 focus:outline-none focus:border-emeraude/40"
          />
          <input
            type="password"
            placeholder="Mot de passe"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            required
            className="w-full rounded-xl bg-craie border border-emeraude/25 px-3 py-2.5 text-sm placeholder:text-encre/50 focus:outline-none focus:border-emeraude/40"
          />
          <div className="text-right">
            <Link
              href="/mot-de-passe-oublie"
              className="text-xs text-emeraude hover:text-emeraude hover:underline"
            >
              Mot de passe oublié ?
            </Link>
          </div>
          {erreur && <p className="text-sm text-red-600">{erreur}</p>}
          <button
            type="submit"
            disabled={chargement}
            className="w-full rounded-[1.25rem] bg-emeraude text-craie font-medium py-2.5 text-sm transition-all hover:scale-[1.01] disabled:opacity-60"
          >
            {chargement ? "Connexion…" : "Se connecter"}
          </button>
        </form>
        <p className="text-center text-xs text-encre/66 mt-5">
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="text-emeraude hover:underline">
            Créer un compte
          </Link>
        </p>
      </div>
    </main>
  );
}
