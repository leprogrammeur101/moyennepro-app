import { describe, it, expect } from "vitest";
import {
  calculerMoyenne,
  evaluerNotes,
  valeurRetenue,
  attribuerRangs,
  NoteCalcul,
} from "./calcul";
import { TypeDevoir } from "./devoir.constantes";

const I = TypeDevoir.INTERROGATION; // /10, coefficient 0,5
const D = TypeDevoir.DEVOIR; // /20, coefficient 1

function note(
  devoirId: string,
  type: TypeDevoir,
  valeur: number,
  extra: Partial<NoteCalcul> = {}
): NoteCalcul {
  return { devoirId, type, valeur, absent: false, ...extra };
}

describe("calculerMoyenne — base", () => {
  it("n'a pas de moyenne sans note", () => {
    expect(calculerMoyenne([])).toBeNull();
  });

  it("combine interro /10 (coeff 0,5) et devoir /20 (coeff 1) en valeurs brutes", () => {
    // (8 + 12) / (0,5 + 1) = 13,33
    expect(calculerMoyenne([note("i", I, 8), note("d", D, 12)])).toBe(13.33);
  });

  it("une interro à 10/10 vaut 20/20", () => {
    expect(calculerMoyenne([note("i", I, 10)])).toBe(20);
  });

  it("arrondit à deux décimales", () => {
    expect(calculerMoyenne([note("a", D, 10), note("b", D, 11), note("c", D, 11)])).toBe(10.67);
  });

  it("un absent vaut 0 mais son coefficient compte", () => {
    const absent = note("i", I, 0, { absent: true });
    // (0 + 12) / 1,5 = 8
    expect(calculerMoyenne([absent, note("d", D, 12)])).toBe(8);
  });
});

describe("bonus / malus sur une note précise", () => {
  it("ajoute le bonus à la note (puis divise par les coefficients)", () => {
    // interro 8 + 1 = 9 ; (9 + 12) / 1,5 = 14
    expect(
      calculerMoyenne([note("i", I, 8, { ajustement: 1 }), note("d", D, 12)])
    ).toBe(14);
  });

  it("retire le malus", () => {
    expect(valeurRetenue(note("d", D, 12, { ajustement: -2 }))).toBe(10);
  });

  it("plafonne la note retenue au barème", () => {
    expect(valeurRetenue(note("i", I, 10, { ajustement: 1 }))).toBe(10);
    expect(valeurRetenue(note("d", D, 19, { ajustement: 3 }))).toBe(20);
  });

  it("ne descend jamais sous 0", () => {
    expect(valeurRetenue(note("i", I, 0.5, { ajustement: -2 }))).toBe(0);
  });

  it("ignore le bonus d'un absent", () => {
    expect(valeurRetenue(note("i", I, 0, { absent: true, ajustement: 3 }))).toBe(0);
  });
});

describe("règle « garder la meilleure note »", () => {
  const groupe = "g1";

  it("ne retient que la meilleure note du groupe, comptée une seule fois", () => {
    const r = evaluerNotes([
      note("i1", I, 4, { groupe }),
      note("i2", I, 8, { groupe }),
      note("d", D, 12),
    ]);
    // (8 + 12) / 1,5
    expect(r.moyenne).toBe(13.33);
    expect(r.etats.get("i2")).toBe("retenue");
    expect(r.etats.get("i1")).toBe("non_retenue");
    expect(r.etats.get("d")).toBe("normale");
  });

  it("sans groupe, les deux interros comptent", () => {
    // (4 + 8 + 12) / 2 = 12
    expect(calculerMoyenne([note("i1", I, 4), note("i2", I, 8), note("d", D, 12)])).toBe(12);
  });

  it("le bonus compte dans la comparaison", () => {
    const r = evaluerNotes([
      note("i1", I, 5, { groupe, ajustement: 4 }), // 9
      note("i2", I, 8, { groupe }),
    ]);
    expect(r.etats.get("i1")).toBe("retenue");
    expect(r.moyenne).toBe(18); // 9 / 0,5
  });

  it("absent à une des deux : l'autre compte", () => {
    const r = evaluerNotes([
      note("i1", I, 0, { groupe, absent: true }),
      note("i2", I, 6, { groupe }),
      note("d", D, 12),
    ]);
    expect(r.moyenne).toBe(12); // (6 + 12) / 1,5
  });

  it("absent aux deux : 0 compté une seule fois", () => {
    const r = evaluerNotes([
      note("i1", I, 0, { groupe, absent: true }),
      note("i2", I, 0, { groupe, absent: true }),
      note("d", D, 12),
    ]);
    expect(r.moyenne).toBe(8); // (0 + 12) / 1,5
  });

  it("à égalité de valeur, la vraie note passe avant l'absence", () => {
    const r = evaluerNotes([
      note("i1", I, 0, { groupe, absent: true }),
      note("i2", I, 0, { groupe }),
    ]);
    expect(r.etats.get("i2")).toBe("retenue");
    expect(r.etats.get("i1")).toBe("non_retenue");
  });

  it("deux groupes indépendants", () => {
    const r = evaluerNotes([
      note("a1", I, 2, { groupe: "A" }),
      note("a2", I, 6, { groupe: "A" }),
      note("b1", D, 15, { groupe: "B" }),
      note("b2", D, 9, { groupe: "B" }),
    ]);
    expect(r.etats.get("a2")).toBe("retenue");
    expect(r.etats.get("b1")).toBe("retenue");
    expect(r.moyenne).toBe(14); // (6 + 15) / 1,5
  });
});

describe("note écartée", () => {
  it("ne compte pas du tout dans la moyenne", () => {
    const r = evaluerNotes([note("i", I, 2, { ecartee: true }), note("d", D, 12)]);
    expect(r.moyenne).toBe(12);
    expect(r.etats.get("i")).toBe("ecartee");
  });

  it("une note écartée sort aussi du groupe", () => {
    const r = evaluerNotes([
      note("i1", I, 9, { groupe: "g", ecartee: true }),
      note("i2", I, 4, { groupe: "g" }),
    ]);
    expect(r.etats.get("i2")).toBe("normale");
    expect(r.moyenne).toBe(8); // 4 / 0,5
  });

  it("pas de moyenne si tout est écarté", () => {
    expect(calculerMoyenne([note("i", I, 2, { ecartee: true })])).toBeNull();
  });
});

describe("attribuerRangs", () => {
  it("classe de la meilleure à la moins bonne moyenne", () => {
    const rangs = attribuerRangs([
      { id: "a", moyenne: 10 },
      { id: "b", moyenne: 15 },
      { id: "c", moyenne: 12 },
    ]);
    expect(rangs.get("b")).toEqual({ rang: 1, exaequo: false });
    expect(rangs.get("c")).toEqual({ rang: 2, exaequo: false });
    expect(rangs.get("a")).toEqual({ rang: 3, exaequo: false });
  });

  it("ex æquo : même rang, le suivant saute (1, 2, 2, 4)", () => {
    const rangs = attribuerRangs([
      { id: "a", moyenne: 15 },
      { id: "b", moyenne: 14 },
      { id: "c", moyenne: 14 },
      { id: "d", moyenne: 12 },
    ]);
    expect(rangs.get("a")).toEqual({ rang: 1, exaequo: false });
    expect(rangs.get("b")).toEqual({ rang: 2, exaequo: true });
    expect(rangs.get("c")).toEqual({ rang: 2, exaequo: true });
    expect(rangs.get("d")).toEqual({ rang: 4, exaequo: false });
  });

  it("ignore les élèves sans moyenne", () => {
    const rangs = attribuerRangs([
      { id: "a", moyenne: null },
      { id: "b", moyenne: 9 },
    ]);
    expect(rangs.has("a")).toBe(false);
    expect(rangs.get("b")).toEqual({ rang: 1, exaequo: false });
  });
});
