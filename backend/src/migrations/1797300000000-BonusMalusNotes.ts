import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Bonus / malus sur une note précise : `ajustement` (points, signé) et
 * `motif` (facultatif) sur chaque note. Rejouable (IF NOT EXISTS).
 */
export class BonusMalusNotes1797300000000 implements MigrationInterface {
  name = "BonusMalusNotes1797300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notes" ADD COLUMN IF NOT EXISTS "ajustement" numeric(4, 2) NOT NULL DEFAULT 0`
    );
    await queryRunner.query(
      `ALTER TABLE "notes" ADD COLUMN IF NOT EXISTS "motif" character varying(200)`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" DROP COLUMN IF EXISTS "motif"`);
    await queryRunner.query(`ALTER TABLE "notes" DROP COLUMN IF EXISTS "ajustement"`);
  }
}
