/** « 2 » ou « 2 ex » pour deux élèves à la même moyenne ; « — » si le rang n'est pas disponible. */
export function formaterRang(rang: number | null | undefined, exaequo?: boolean): string {
  if (rang === null || rang === undefined) return "—";
  return exaequo ? `${rang} ex` : String(rang);
}
