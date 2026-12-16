/** Phrases types proposées pour l'appréciation, selon la moyenne de l'élève (modifiables ensuite). */
export function suggestionsAppreciation(moyenne: number | null): string[] {
  if (moyenne === null) return [];
  if (moyenne >= 16) {
    return [
      "Excellent travail, félicitations. Continuez ainsi.",
      "Résultats remarquables. Élève sérieux et brillant.",
    ];
  }
  if (moyenne >= 14) {
    return [
      "Très bon trimestre, résultats très satisfaisants.",
      "Très bon travail. Maintenez cet effort.",
    ];
  }
  if (moyenne >= 12) {
    return [
      "Bon travail, des résultats encourageants.",
      "Bon trimestre. Continuez vos efforts pour viser plus haut.",
    ];
  }
  if (moyenne >= 10) {
    return [
      "Résultats satisfaisants, mais peuvent encore progresser.",
      "Travail correct. Plus de rigueur permettrait de mieux réussir.",
    ];
  }
  if (moyenne >= 8) {
    return [
      "Résultats insuffisants. Il faut travailler davantage et participer plus en classe.",
      "Des difficultés persistent. Un travail plus régulier est nécessaire.",
    ];
  }
  return [
    "Résultats très faibles. Un travail sérieux et régulier est indispensable.",
    "Situation préoccupante. Des efforts importants sont attendus dès maintenant.",
  ];
}
