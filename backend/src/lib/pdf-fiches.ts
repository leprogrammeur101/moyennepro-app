import PDFDocument from "pdfkit";
import { nombreFr, observationNote, texteNote, texteRang, CelluleFiche } from "./fiche-eleve";

export interface FicheDevoir {
  id: string;
  nom: string;
  date: string;
  baremeMax: number;
}

export interface FicheLigne {
  eleveId: string;
  nom: string;
  prenom: string;
  matricule: string | null;
  cellules: Record<string, CelluleFiche>;
  moyenne: number | null;
  rang: number | null;
  exaequo: boolean;
}

export interface DonneesFiches {
  classeNom: string;
  niveau: string;
  periodeNom: string;
  anneeScolaire: string;
  matiere: string | null;
  enseignantNom: string | null;
  devoirs: FicheDevoir[];
  /** Élèves dont on imprime la fiche. */
  lignes: FicheLigne[];
  /** Effectif total de la classe (pour « 3e / 45 »). */
  effectifClasse: number;
  completude: number;
  moyenneClasse: number | null;
  appreciations: Map<string, string>;
}

/** Dessine les fiches de notes (une page par élève) et renvoie le PDF. Pas d'accès à la base. */
export function rendrePdfFiches(d: DonneesFiches): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk) => buffers.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);

    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const col = { devoir: 190, date: 70, note: 70, obs: largeur - 330 };

    d.lignes.forEach((ligne, index) => {
      if (index > 0) doc.addPage();

      // ---- En-tête
      doc.font("Helvetica-Bold").fontSize(16).fillColor("#000").text("FICHE DE NOTES", gauche, 40, {
        width: largeur,
        align: "center",
      });
      doc.moveDown(0.3);
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#444")
        .text(
          `${d.classeNom} (${d.niveau}) - ${d.periodeNom} - ${d.anneeScolaire}`,
          gauche,
          doc.y,
          { width: largeur, align: "center" }
        );
      const sousTitre = [
        d.matiere ? `Matière : ${d.matiere}` : null,
        d.enseignantNom ? `Enseignant : ${d.enseignantNom}` : null,
      ].filter(Boolean);
      if (sousTitre.length > 0) {
        doc.text(sousTitre.join("   -   "), gauche, doc.y, { width: largeur, align: "center" });
      }
      doc.moveDown(0.6);
      doc.moveTo(gauche, doc.y).lineTo(gauche + largeur, doc.y).strokeColor("#999").stroke();
      doc.moveDown(0.8);

      // ---- Élève
      doc
        .font("Helvetica-Bold")
        .fontSize(13)
        .fillColor("#000")
        .text(`${ligne.nom.toUpperCase()} ${ligne.prenom}`, gauche, doc.y, { width: largeur });
      if (ligne.matricule) {
        doc.font("Helvetica").fontSize(9).fillColor("#555").text(`Matricule : ${ligne.matricule}`);
      }
      doc.moveDown(0.8);

      // ---- Tableau des notes
      const enTete = () => {
        const y = doc.y;
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#000");
        doc.text("Devoir", gauche, y, { width: col.devoir });
        doc.text("Date", gauche + col.devoir, y, { width: col.date });
        doc.text("Note", gauche + col.devoir + col.date, y, { width: col.note });
        doc.text("Observation", gauche + col.devoir + col.date + col.note, y, { width: col.obs });
        doc.moveDown(0.4);
        doc.moveTo(gauche, doc.y).lineTo(gauche + largeur, doc.y).strokeColor("#ccc").stroke();
        doc.moveDown(0.3);
      };
      enTete();

      doc.font("Helvetica").fontSize(9).fillColor("#000");
      if (d.devoirs.length === 0) {
        doc.fillColor("#777").text("Aucun devoir pour cette période.", gauche, doc.y);
        doc.fillColor("#000");
      }
      for (const devoir of d.devoirs) {
        const cellule = ligne.cellules[devoir.id];
        const observation = observationNote(cellule, devoir.baremeMax);
        const hauteur = Math.max(
          doc.heightOfString(devoir.nom, { width: col.devoir - 6 }),
          doc.heightOfString(observation || " ", { width: col.obs })
        );
        if (doc.y + hauteur > doc.page.height - 260) {
          doc.addPage();
          enTete();
          doc.font("Helvetica").fontSize(9).fillColor("#000");
        }
        const y = doc.y;
        doc.text(devoir.nom, gauche, y, { width: col.devoir - 6 });
        doc.text(devoir.date, gauche + col.devoir, y, { width: col.date });
        doc.text(texteNote(cellule, devoir.baremeMax), gauche + col.devoir + col.date, y, {
          width: col.note,
        });
        doc.fillColor("#555").text(observation, gauche + col.devoir + col.date + col.note, y, {
          width: col.obs,
        });
        doc.fillColor("#000");
        doc.y = y + hauteur + 5;
      }

      // ---- Résultats
      doc.moveDown(0.8);
      if (doc.y > doc.page.height - 230) doc.addPage();
      const yBloc = doc.y;
      const rang = texteRang(ligne.rang, ligne.exaequo, d.effectifClasse);
      doc.rect(gauche, yBloc, largeur, 62).strokeColor("#999").stroke();
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#000");
      doc.text(
        `Moyenne : ${ligne.moyenne !== null ? nombreFr(ligne.moyenne) + " / 20" : "-"}`,
        gauche + 12,
        yBloc + 10,
        { width: largeur / 2 - 12 }
      );
      doc.text(`Rang : ${rang ?? "non disponible"}`, gauche + largeur / 2, yBloc + 10, {
        width: largeur / 2 - 12,
      });
      doc.font("Helvetica").fontSize(9).fillColor("#555");
      doc.text(
        `Moyenne de la classe : ${d.moyenneClasse !== null ? nombreFr(d.moyenneClasse) + " / 20" : "-"}`,
        gauche + 12,
        yBloc + 32,
        { width: largeur / 2 - 12 }
      );
      if (rang === null) {
        doc.text(
          `Rang indisponible : saisie complète à ${d.completude}% seulement.`,
          gauche + largeur / 2,
          yBloc + 32,
          { width: largeur / 2 - 12 }
        );
      }
      doc.y = yBloc + 62 + 14;

      // ---- Appréciation
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#000").text("Appréciation", gauche, doc.y);
      doc.moveDown(0.3);
      const yApp = doc.y;
      const texteApp = d.appreciations.get(ligne.eleveId) ?? "";
      doc.rect(gauche, yApp, largeur, 70).strokeColor("#999").stroke();
      doc.font("Helvetica").fontSize(10).fillColor("#000");
      if (texteApp) {
        doc.text(texteApp, gauche + 10, yApp + 8, { width: largeur - 20, height: 54 });
      }
      doc.y = yApp + 70 + 24;

      // ---- Signature
      doc.font("Helvetica").fontSize(9).fillColor("#555");
      doc.text("Signature de l'enseignant", gauche + largeur - 170, doc.y, { width: 170 });
      doc
        .moveTo(gauche + largeur - 170, doc.y + 38)
        .lineTo(gauche + largeur, doc.y + 38)
        .strokeColor("#999")
        .stroke();

      // ---- Pied de page
      doc
        .fontSize(8)
        .fillColor("#888")
        .text(
          `Généré le ${new Date().toLocaleDateString("fr-FR")} via MoyennePro`,
          gauche,
          doc.page.height - 50,
          { width: largeur, align: "right", lineBreak: false }
        );
    });

    doc.end();
  });
}
