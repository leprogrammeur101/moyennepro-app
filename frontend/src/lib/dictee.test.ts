import { describe, it, expect } from "vitest";
import { interpreterDictee } from "./dictee";

const note = (t: string, bareme = 20) => interpreterDictee(t, bareme);

describe("interpreterDictee — notes", () => {
  it("comprend les chiffres", () => {
    expect(note("14")).toEqual({ type: "note", valeur: 14 });
    expect(note("0")).toEqual({ type: "note", valeur: 0 });
    expect(note("20")).toEqual({ type: "note", valeur: 20 });
  });
  it("comprend les nombres en lettres", () => {
    expect(note("quatorze")).toEqual({ type: "note", valeur: 14 });
    expect(note("Zéro")).toEqual({ type: "note", valeur: 0 });
    expect(note("dix-sept")).toEqual({ type: "note", valeur: 17 });
    expect(note("dix sept")).toEqual({ type: "note", valeur: 17 });
    expect(note("dix huit")).toEqual({ type: "note", valeur: 18 });
    expect(note("dix-neuf")).toEqual({ type: "note", valeur: 19 });
    expect(note("vingt")).toEqual({ type: "note", valeur: 20 });
    expect(note("dix")).toEqual({ type: "note", valeur: 10 });
  });
  it("comprend les décimales", () => {
    expect(note("12,5")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("12.5")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("12 virgule 5")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("douze virgule cinq")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("douze point cinq")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("huit et demi", 10)).toEqual({ type: "note", valeur: 8.5 });
    expect(note("sept et demie", 10)).toEqual({ type: "note", valeur: 7.5 });
    expect(note("8½", 10)).toEqual({ type: "note", valeur: 8.5 });
  });
  it("ignore les mots autour du nombre", () => {
    expect(note("il a eu quatorze")).toEqual({ type: "note", valeur: 14 });
    expect(note("note 15")).toEqual({ type: "note", valeur: 15 });
  });
  it("refuse une note au-dessus du barème", () => {
    expect(note("quatorze", 10)).toEqual({ type: "hors_bareme", valeur: 14 });
    expect(note("21")).toEqual({ type: "hors_bareme", valeur: 21 });
  });
});

describe("interpreterDictee — commandes", () => {
  it.each([
    ["absent", "absent"], ["Absente", "absent"], ["abs", "absent"],
    ["suivant", "suivant"], ["passe", "suivant"], ["prochain", "suivant"],
    ["retour", "retour"], ["précédent", "retour"], ["reviens", "retour"],
    ["annule", "annuler"], ["non", "annuler"], ["erreur", "annuler"], ["corriger", "annuler"],
    ["efface", "effacer"], ["supprime", "effacer"],
    ["stop", "stop"], ["terminé", "stop"], ["fin", "stop"],
  ])("« %s » → %s", (phrase, attendu) => {
    expect(note(phrase).type).toBe(attendu);
  });
  it("une commande l'emporte sur un nombre", () => {
    expect(note("non quatorze").type).toBe("annuler");
  });
});

describe("interpreterDictee — plusieurs nombres", () => {
  it("refuse deux notes dites d'un coup", () => {
    expect(note("quatorze douze").type).toBe("plusieurs");
    expect(note("14 12 9").type).toBe("plusieurs");
  });
  it("accepte « sur » et les décimales sans les confondre avec plusieurs notes", () => {
    expect(note("quatorze sur vingt")).toEqual({ type: "note", valeur: 14 });
    expect(note("8 sur 10", 10)).toEqual({ type: "note", valeur: 8 });
    expect(note("douze virgule cinq")).toEqual({ type: "note", valeur: 12.5 });
    expect(note("huit et demi", 10)).toEqual({ type: "note", valeur: 8.5 });
  });
});

describe("interpreterDictee — incompris", () => {
  it("renvoie inconnu pour du bruit ou du vide", () => {
    expect(note("").type).toBe("inconnu");
    expect(note("euh bonjour").type).toBe("inconnu");
  });
});
