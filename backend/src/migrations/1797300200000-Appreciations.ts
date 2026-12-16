import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Appréciation de l'enseignant par élève et par trimestre (fiche de notes PDF).
 * Rejouable (IF NOT EXISTS).
 */
export class Appreciations1797300200000 implements MigrationInterface {
  name = "Appreciations1797300200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "appreciations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "texte" character varying(300) NOT NULL,
        "eleveId" uuid NOT NULL,
        "periodeId" uuid NOT NULL,
        CONSTRAINT "PK_appreciations" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_appreciations_eleve_periode" UNIQUE ("eleveId", "periodeId"),
        CONSTRAINT "FK_appreciations_eleve" FOREIGN KEY ("eleveId")
          REFERENCES "eleves"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_appreciations_periode" FOREIGN KEY ("periodeId")
          REFERENCES "periodes"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "appreciations"`);
  }
}
