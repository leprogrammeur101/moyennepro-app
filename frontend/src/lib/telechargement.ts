/** Déclenche le téléchargement d'un fichier reçu sous forme de Blob. */
export function enregistrerFichier(blob: Blob, nomFichier: string) {
  const url = window.URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier;
  lien.click();
  window.URL.revokeObjectURL(url);
}

/**
 * Les exports PDF sont renvoyés en Blob : en cas d'erreur, le message JSON du
 * serveur est lui aussi un Blob. Cette fonction le relit pour retrouver
 * le message et le code (ex. LIMITE_PDF).
 */
export async function lireErreurBlob(
  err: any
): Promise<{ status?: number; message?: string; code?: string }> {
  const status = err?.response?.status;
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      const json = JSON.parse(await data.text());
      return { status, message: json.message, code: json.code };
    } catch {
      return { status };
    }
  }
  return { status, message: data?.message, code: data?.code };
}
