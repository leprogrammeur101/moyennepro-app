import { describe, it, expect } from "vitest";
import { rendrePdfFiches, DonneesFiches } from "./pdf-fiches";

function donnees(extra: Partial<DonneesFiches> = {}): DonneesFiches {
  return {
    classeNom: "3eme A",
    niveau: "3eme",
    periodeNom: "Trimestre 2",
    anneeScolaire: "2026-2027",
    matiere: "Mathématiques",
    enseignantNom: "Kolotcholoman Soro",
    devoirs: [
      { id: "d1", nom: "Interrogation 1", date: "2026-12-10", baremeMax: 10 },
      { id: "d2", nom: "Interrogation 2", date: "2026-12-17", baremeMax: 10 },
      { id: "d3", nom: "Devoir de niveau 1", date: "2026-12-20", baremeMax: 20 },
    ],
    lignes: [
      {
        eleveId: "e1",
        nom: "KOUASSI",
        prenom: "Aya",
        matricule: "12345678A",
        cellules: {
          d1: { valeur: 4, absent: false, ajustement: 0, motif: null, valeurRetenue: 4, etat: "non_retenue" },
          d2: { valeur: 8, absent: false, ajustement: 1, motif: "bonne réponse au tableau", valeurRetenue: 9, etat: "retenue" },
          d3: { valeur: 12, absent: false, ajustement: -0.5, motif: null, valeurRetenue: 11.5, etat: "normale" },
        },
        moyenne: 13.33,
        rang: 2,
        exaequo: true,
      },
      {
        eleveId: "e2",
        nom: "TRAORE",
        prenom: "Moussa",
        matricule: null,
        cellules: {
          d1: { valeur: null, absent: true, ajustement: 0, motif: null, valeurRetenue: null, etat: "normale" },
        },
        moyenne: null,
        rang: null,
        exaequo: false,
      },
    ],
    effectifClasse: 2,
    completude: 50,
    moyenneClasse: 12.4,
    appreciations: new Map([["e1", "Bon travail, des résultats encourageants. Continuez ainsi."]]),
    ...extra,
  };
}

const pages = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("rendrePdfFiches", () => {
  it("produit un PDF valide avec une page par élève", async () => {
    const pdf = await rendrePdfFiches(donnees());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pages(pdf)).toBe(2);
  });

  it("supporte une classe d'un seul élève et l'absence d'appréciation", async () => {
    const d = donnees();
    const pdf = await rendrePdfFiches(donnees({ lignes: [d.lignes[0]], appreciations: new Map() }));
    expect(pages(pdf)).toBe(1);
  });

  it("déborde proprement sur une seconde page quand il y a beaucoup de devoirs", async () => {
    const devoirs = Array.from({ length: 40 }, (_, i) => ({
      id: `x${i}`,
      nom: `Devoir numéro ${i + 1}`,
      date: "2026-12-01",
      baremeMax: 20,
    }));
    const d = donnees({ devoirs });
    const pdf = await rendrePdfFiches(donnees({ devoirs, lignes: [d.lignes[0]] }));
    expect(pages(pdf)).toBeGreaterThan(1);
  });
});
