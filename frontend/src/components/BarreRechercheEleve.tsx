import { RefObject } from "react";

interface Props {
  valeur: string;
  onChange: (valeur: string) => void;
  /** Touche Entrée dans le champ : le parent place le curseur sur la case de note. */
  onEntree: () => void;
  nbAffiches: number;
  nbTotal: number;
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Recherche d'élève pour aller vite à la case de saisie d'une note. */
export default function BarreRechercheEleve({
  valeur,
  onChange,
  onEntree,
  nbAffiches,
  nbTotal,
  inputRef,
}: Props) {
  const recherche = valeur.trim() !== "";
  return (
    <div className="sticky top-14 z-10 bg-craie/95 backdrop-blur py-2 mb-2">
      <div className="relative">
        <span
          aria-hidden="true"
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-encre/66 text-lg pointer-events-none"
        >
          ⌕
        </span>
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="go"
          autoComplete="off"
          aria-label="Rechercher un élève"
          placeholder="Rechercher un élève (nom ou prénom)…"
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onEntree();
            } else if (e.key === "Escape") {
              onChange("");
            }
          }}
          className="w-full rounded-xl bg-carte border-2 border-emeraude/30 pl-10 pr-11 py-3 text-base placeholder:text-encre/50 focus:outline-none focus:border-emeraude"
        />
        {recherche && (
          <button
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-encre/74 hover:bg-emeraude/10"
          >
            ✕
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-encre/74">
        {recherche
          ? nbAffiches === 0
            ? "Aucun élève trouvé."
            : `${nbAffiches} élève${nbAffiches > 1 ? "s" : ""} sur ${nbTotal} · Entrée = aller à la note`
          : "Tape un nom, puis Entrée : le curseur va directement sur la case de la note."}
      </p>
    </div>
  );
}
