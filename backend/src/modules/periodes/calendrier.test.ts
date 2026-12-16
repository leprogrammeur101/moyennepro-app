import { describe, it, expect } from "vitest";
import { anneeScolaireCourante, trimestresDeLAnnee } from "./calendrier";

describe("anneeScolaireCourante", () => {
  it("bascule en août", () => {
    expect(anneeScolaireCourante(new Date("2026-07-31T12:00:00Z"))).toBe("2025-2026");
    expect(anneeScolaireCourante(new Date("2026-08-01T12:00:00Z"))).toBe("2026-2027");
  });

  it("couvre septembre à décembre et janvier à juin", () => {
    expect(anneeScolaireCourante(new Date("2026-12-16T12:00:00Z"))).toBe("2026-2027");
    expect(anneeScolaireCourante(new Date("2027-03-20T12:00:00Z"))).toBe("2026-2027");
  });
});

describe("trimestresDeLAnnee", () => {
  it("utilise le calendrier officiel 2026-2027", () => {
    const t = trimestresDeLAnnee("2026-2027");
    expect(t.map((x) => x.nom)).toEqual(["Trimestre 1", "Trimestre 2", "Trimestre 3"]);
    expect(t[0]).toMatchObject({ date_debut: "2026-09-14", date_fin: "2026-12-04" });
    expect(t[1]).toMatchObject({ date_debut: "2026-12-07", date_fin: "2027-03-12" });
    expect(t[2]).toMatchObject({ date_debut: "2027-03-15", date_fin: "2027-06-11" });
  });

  it("génère des dates approximatives pour une année sans calendrier officiel", () => {
    const t = trimestresDeLAnnee("2030-2031");
    expect(t[0].date_debut).toBe("2030-09-14");
    expect(t[2].date_fin).toBe("2031-06-11");
  });

  it("les trimestres se suivent sans chevauchement", () => {
    for (const annee of ["2026-2027", "2027-2028"]) {
      const t = trimestresDeLAnnee(annee);
      expect(t[0].date_fin < t[1].date_debut).toBe(true);
      expect(t[1].date_fin < t[2].date_debut).toBe(true);
    }
  });
});
