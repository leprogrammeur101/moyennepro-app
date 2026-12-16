import { describe, it, expect } from "vitest";
import { observationNote, texteNote, texteRang, CelluleFiche } from "./fiche-eleve";

const cellule = (extra: Partial<CelluleFiche> = {}): CelluleFiche => ({
  valeur: 8,
  absent: false,
  ajustement: 0,
  motif: null,
  valeurRetenue: 8,
  etat: "normale",
  ...extra,
});

describe("texteNote", () => {
  it("affiche la note sur son barème, avec virgule", () => {
    expect(texteNote(cellule({ valeur: 12.5 }), 20)).toBe("12,5/20");
  });
  it("gère absent et note manquante", () => {
    expect(texteNote(cellule({ absent: true, valeur: null }), 20)).toBe("Abs.");
    expect(texteNote(undefined, 20)).toBe("-");
  });
});

describe("observationNote", () => {
  it("est vide pour une note normale", () => {
    expect(observationNote(cellule(), 10)).toBe("");
  });
  it("décrit un bonus avec la note retenue et le motif", () => {
    const c = cellule({ ajustement: 1, valeurRetenue: 9, motif: "bonne réponse" });
    expect(observationNote(c, 10)).toBe("Bonus +1 (retenue : 9/10) - bonne réponse");
  });
  it("décrit un malus", () => {
    const c = cellule({ valeur: 12, ajustement: -0.5, valeurRetenue: 11.5 });
    expect(observationNote(c, 20)).toBe("Malus -0,5 (retenue : 11,5/20)");
  });
  it("signale absent, écartée et non retenue", () => {
    expect(observationNote(cellule({ absent: true }), 10)).toBe("Absent");
    expect(observationNote(cellule({ etat: "ecartee" }), 10)).toBe("Note écartée du calcul");
    expect(observationNote(cellule({ etat: "non_retenue" }), 10)).toContain("Non retenue");
    expect(observationNote(cellule({ etat: "retenue" }), 10)).toBe("Meilleure note retenue");
  });
});

describe("texteRang", () => {
  it("formate le rang, avec ex æquo", () => {
    expect(texteRang(1, false, 40)).toBe("1er / 40");
    expect(texteRang(3, false, 40)).toBe("3e / 40");
    expect(texteRang(2, true, 40)).toBe("2e ex / 40");
  });
  it("renvoie null sans rang", () => {
    expect(texteRang(null, false, 40)).toBeNull();
  });
});
