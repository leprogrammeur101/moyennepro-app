import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Règle « garder la meilleure note » :
 * - `devoirs.groupeMeilleure` : les devoirs d'une même classe qui partagent cet
 *   identifiant forment un groupe ; pour chaque élève, seule la meilleure note
 *   du groupe compte ;
 * - `notes.ecartee` : note écartée du calcul pour un élève précis.
 * Rejouable (IF NOT EXISTS).
 */
export class MeilleureNote1797300100000 implements MigrationInterface {
  name = "MeilleureNote1797300100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "devoirs" ADD COLUMN IF NOT EXISTS "groupeMeilleure" uuid`
    );
    await queryRunner.query(
      `ALTER TABLE "notes" ADD COLUMN IF NOT EXISTS "ecartee" boolean NOT NULL DEFAULT false`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" DROP COLUMN IF EXISTS "ecartee"`);
    await queryRunner.query(`ALTER TABLE "devoirs" DROP COLUMN IF EXISTS "groupeMeilleure"`);
  }
}
