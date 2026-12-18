import Link from "next/link";

interface Props {
  href: string;
  label?: string;
  className?: string;
}

/**
 * Lien de retour visible et cohérent sur toutes les pages internes.
 */
export default function BoutonRetour({
  href,
  label = "Retour",
  className = "",
}: Props) {
  return (
    <Link
      href={href}
      className={`
        group inline-flex items-center gap-2 mb-5
        rounded-xl border border-emeraude/30 bg-carte/80
        px-3 py-2 text-sm text-encre/88
        transition-all duration-200
        hover:border-emeraude/45 hover:bg-emeraude/10 hover:text-emeraude
        active:scale-[0.98]
        ${className}
      `}
    >
      <span
        aria-hidden
        className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emeraude/15 text-emeraude text-sm transition-transform group-hover:-translate-x-0.5"
      >
        ←
      </span>
      <span className="font-medium">{label}</span>
    </Link>
  );
}
