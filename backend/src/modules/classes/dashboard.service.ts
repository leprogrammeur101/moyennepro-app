// backend/src/modules/classes/dashboard.service.ts
import { AppDataSource } from "../../data-source";
import { Classe } from "../../entities/Classe";
import { Devoir } from "../../entities/Devoir";
import { Note } from "../../entities/Note";
import { Eleve } from "../../entities/Eleve";
import {
    obtenirPeriode,
    obtenirPeriodeCourante,
} from "../periodes/periodes.service";

export async function obtenirDashboard(enseignantId: string, periodeId?: string) {
    const classeRepo = AppDataSource.getRepository(Classe);
    const devoirRepo = AppDataSource.getRepository(Devoir);
    const noteRepo = AppDataSource.getRepository(Note);
    const eleveRepo = AppDataSource.getRepository(Eleve);

    // 0. Période affichée : celle demandée, sinon le trimestre en cours
    const periode = periodeId
        ? await obtenirPeriode(periodeId)
        : await obtenirPeriodeCourante();

    // 1. Classes de l'enseignant
    const classes = await classeRepo.find({
        where: { enseignant: { id: enseignantId } },
        relations: { eleves: true },
        order: { nom: "ASC" },
    });

    const classeIds = classes.map((c) => c.id);

    // 2. Devoirs de ces classes pour la période sélectionnée uniquement
    const devoirs = classeIds.length && periode
        ? await devoirRepo
            .createQueryBuilder("devoir")
            .leftJoinAndSelect("devoir.classe", "classe")
            .leftJoinAndSelect("devoir.notes", "notes")
            .innerJoin("devoir.periode", "periode")
            .where("classe.id IN (:...classeIds)", { classeIds })
            .andWhere("periode.id = :periodeId", { periodeId: periode.id })
            .orderBy("devoir.date", "DESC")
            .getMany()
        : [];

    // Effectifs par classe : `devoir.classe.eleves` n'est pas chargé par la
    // requête ci-dessus, on réutilise donc les classes déjà chargées avec
    // leurs élèves (sinon totalEleves = 0 et la liste reste vide).
    const effectifParClasse = new Map(
        classes.map((c) => [c.id, c.eleves?.length || 0])
    );

    // 3. Calcul des saisies en attente (devoirs non complets)
    const saisiesEnAttente = [];

    for (const devoir of devoirs) {
        const classeDevoir = devoir.classe;
        if (!classeDevoir) continue;

        const totalEleves = effectifParClasse.get(classeDevoir.id) || 0;
        if (totalEleves === 0) continue;

        const notesSaisies = (devoir.notes || []).filter(
            (n) => n.absent || (n.valeur !== null && n.valeur !== undefined)
        ).length;

        // On ne garde que les devoirs incomplets
        if (notesSaisies < totalEleves) {
            saisiesEnAttente.push({
                id: devoir.id,
                nomDevoir: devoir.nom,
                classeNom: classeDevoir.nom,
                classeId: classeDevoir.id,
                notesSaisies,
                totalEleves,
            });
        }
    }

    // On limite à 5 saisies en attente max pour le dashboard
    const saisiesLimitees = saisiesEnAttente.slice(0, 5);

    // 4. Résumé
    const nombreEleves = classes.reduce(
        (acc, c) => acc + (c.eleves?.length || 0),
        0
    );

    // 5. Classes enrichies avec complétude (simplifiée pour V1)
    const classesEnrichies = classes.map((classe) => {
        const devoirsClasse = devoirs.filter((d) => d.classe.id === classe.id);
        let totalNotesAttendues = 0;
        let totalNotesSaisies = 0;

        for (const devoir of devoirsClasse) {
            const nbEleves = classe.eleves?.length || 0;
            totalNotesAttendues += nbEleves;
            totalNotesSaisies += (devoir.notes || []).filter(
                (n) => n.absent || n.valeur !== null
            ).length;
        }

        const completude =
            totalNotesAttendues > 0
                ? Math.round((totalNotesSaisies / totalNotesAttendues) * 100)
                : 0;

        return {
            id: classe.id,
            nom: classe.nom,
            niveau: classe.niveau,
            anneeScolaire: classe.annee_scolaire,
            nombreEleves: classe.eleves?.length || 0,
            completude,
        };
    });

    return {
        resume: {
            nombreClasses: classes.length,
            nombreEleves,
            nombreDevoirs: devoirs.length,
            nombreSaisiesEnAttente: saisiesEnAttente.length,
            periodeEnCours: periode
                ? `${periode.nom} · ${periode.annee_scolaire}`
                : "Aucune période",
        },
        periode: periode
            ? { id: periode.id, nom: periode.nom, anneeScolaire: periode.annee_scolaire }
            : null,
        saisiesEnAttente: saisiesLimitees,
        classes: classesEnrichies,
    };
}