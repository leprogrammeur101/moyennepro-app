import { describe, it, expect } from "vitest";
import { planifierCopie } from "./copie-devoirs";
import { TypeDevoir } from "./devoir.constantes";

const I = TypeDevoir.INTERROGATION;
const D = TypeDevoir.DEVOIR;
const src = (id: string, nom: string, type: TypeDevoir, groupe: string | null = null) => ({
  id,
  nom,
  type,
  groupeMeilleure: groupe,
});

describe("planifierCopie", () => {
  it("copie tous les devoirs quand la cible est vide", () => {
    const p = planifierCopie([src("1", "Interro 1", I), src("2", "Devoir 1", D)], []);
    expect(p.aCreer.map((d) => d.nom)).toEqual(["Interro 1", "Devoir 1"]);
    expect(p.ignores).toEqual([]);
  });

  it("ignore un devoir déjà présent (même nom et type, casse et espaces ignorés)", () => {
    const p = planifierCopie(
      [src("1", "Interro 1", I), src("2", "Devoir 1", D)],
      [{ nom: "  interro   1 ", type: I }]
    );
    expect(p.aCreer.map((d) => d.nom)).toEqual(["Devoir 1"]);
    expect(p.ignores).toEqual(["Interro 1"]);
  });

  it("un même nom avec un autre type n'est pas un doublon", () => {
    const p = planifierCopie([src("1", "Contrôle", D)], [{ nom: "Contrôle", type: I }]);
    expect(p.aCreer).toHaveLength(1);
  });

  it("conserve un groupe quand au moins deux de ses devoirs sont copiés", () => {
    const p = planifierCopie([src("1", "Interro 1", I, "g"), src("2", "Interro 2", I, "g")], []);
    expect(p.aCreer.map((d) => d.groupeCle)).toEqual(["g", "g"]);
  });

  it("supprime le groupe s'il ne reste qu'un seul devoir copié", () => {
    const p = planifierCopie(
      [src("1", "Interro 1", I, "g"), src("2", "Interro 2", I, "g")],
      [{ nom: "Interro 2", type: I }]
    );
    expect(p.aCreer).toHaveLength(1);
    expect(p.aCreer[0].groupeCle).toBeNull();
  });
});
