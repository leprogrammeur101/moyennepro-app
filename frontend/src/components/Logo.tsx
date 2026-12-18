/**
 * Logo MoyennePro : la médaille « 20 ». Le « 20 » est dessiné en tracés
 * (aucune police requise) pour rester net à toutes les tailles.
 */
export function LogoIcone({ taille = 40, titre = "MoyennePro" }: { taille?: number; titre?: string }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 120 120"
      role="img"
      aria-label={titre}
      className="shrink-0"
    >
      <rect width="120" height="120" rx="32" fill="#1B2B4B" />
      <polygon points="42,76 58,76 50,106" fill="#FF7A1A" />
      <polygon points="62,76 78,76 70,106" fill="#FF7A1A" />
      <circle cx="60" cy="52" r="32" fill="#FFC21A" />
      <circle cx="60" cy="52" r="25" fill="none" stroke="#1B2B4B" strokeWidth="2.5" opacity=".35" />
      <g
        transform="translate(2 0)"
        fill="none"
        stroke="#1B2B4B"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M40.5 46C40.5 38 53.5 38 53.5 46C53.5 51.5 46 56.5 40.5 65H54.5" />
        <ellipse cx="68" cy="52" rx="7" ry="12.5" />
      </g>
    </svg>
  );
}

/** Icône + nom. `empile` place le nom sous l'icône (pages de connexion). */
export default function Logo({
  taille = 32,
  empile = false,
  className = "",
}: {
  taille?: number;
  empile?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center ${empile ? "flex-col gap-2" : "gap-2.5"} ${className}`}
    >
      <LogoIcone taille={taille} titre="" />
      <span
        className={`font-landing font-extrabold leading-none tracking-tight ${
          empile ? "text-2xl" : "text-lg"
        }`}
      >
        Moyenne<span className="text-emeraude">Pro</span>
      </span>
    </span>
  );
}
