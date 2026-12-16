import { describe, it, expect } from "vitest";
import { statistiquesClasse, statistiquesDevoir } from "./statistiques";
import { TypeDevoir } from "./devoir.constantes";

const e = (id: string, moyenne: number | null) => ({
  eleveId: id,
  nom: id.toUpperCase(),
  prenom: "x",
  moyenne,
});

describe("statistiquesClasse", () => {
  it("renvoie des valeurs vides sans moyenne", () => {
    const s = statistiquesClasse([e("a", null)]);
    expect(s.effectifNote).toBe(0);
    expect(s.moyenneClasse).toBeNull();
    expect(s.tauxReussite).toBeNull();
    expect(s.repartition.every((t) => t.effectif === 0)).toBe(true);
  });

  it("calcule moyenne, médiane, extrêmes et taux de réussite", () => {
    const s = statistiquesClasse([e("a", 6), e("b", 10), e("c", 14), e("d", 18), e("z", null)]);
    expect(s.effectifNote).toBe(4);
    expect(s.moyenneClasse).toBe(12);
    expect(s.mediane).toBe(12);
    expect(s.meilleure?.eleveId).toBe("d");
    expect(s.plusFaible?.eleveId).toBe("a");
    expect(s.tauxReussite).toBe(75); // 10, 14 et 18 sont ≥ 10
  });

  it("médiane d'un effectif impair", () => {
    expect(statistiquesClasse([e("a", 4), e("b", 9), e("c", 16)]).mediane).toBe(9);
  });

  it("répartit par tranches (bornes basses incluses, 20 dans la dernière)", () => {
    const s = statistiquesClasse([
      e("a", 0), e("b", 7.99), e("c", 8), e("d", 9.99),
      e("e", 10), e("f", 12), e("g", 15.99), e("h", 16), e("i", 20),
    ]);
    const par = Object.fromEntries(s.repartition.map((t) => [t.label, t.effectif]));
    expect(par).toEqual({ "0–8": 2, "8–10": 2, "10–12": 1, "12–14": 1, "14–16": 1, "16–20": 2 });
  });

  it("liste les élèves sous la moyenne, du plus faible au plus fort", () => {
    const s = statistiquesClasse([e("a", 9.5), e("b", 3), e("c", 10), e("d", 7)]);
    expect(s.sousLaMoyenne.map((x) => x.eleveId)).toEqual(["b", "d", "a"]);
  });
});

describe("statistiquesDevoir", () => {
  const n = (valeur: number, extra = {}) => ({
    devoirId: "d",
    type: TypeDevoir.DEVOIR,
    valeur,
    absent: false,
    ...extra,
  });

  it("compte les absents à part et ignore les notes écartées", () => {
    const s = statistiquesDevoir([
      n(10),
      n(16),
      n(0, { absent: true }),
      n(2, { ecartee: true }),
    ]);
    expect(s.nbNotes).toBe(2);
    expect(s.nbAbsents).toBe(1);
    expect(s.moyenneSur20).toBe(13);
    expect(s.tauxReussite).toBe(100);
  });

  it("ramène une interro /10 sur 20", () => {
    const s = statistiquesDevoir([
      { devoirId: "i", type: TypeDevoir.INTERROGATION, valeur: 4, absent: false },
      { devoirId: "i", type: TypeDevoir.INTERROGATION, valeur: 8, absent: false },
    ]);
    expect(s.moyenneSur20).toBe(12); // (8 + 16) / 2
    expect(s.tauxReussite).toBe(50); // seul 8/10 atteint la moitié du barème
  });

  it("sans note de présent : aucune moyenne", () => {
    const s = statistiquesDevoir([n(0, { absent: true })]);
    expect(s.moyenneSur20).toBeNull();
    expect(s.nbAbsents).toBe(1);
  });
});
