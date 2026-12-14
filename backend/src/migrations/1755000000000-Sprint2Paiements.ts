import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Sprint 2 : suivi du cycle de vie des paiements CinetPay.
 *
 * - `statut` permet l'idempotence du webhook (un paiement PAYE n'est plus rejoué) ;
 * - `montant_recu` trace le montant réellement encaissé (contrôle anti-manipulation) ;
 * - `date_confirmation` horodate la confirmation ;
 * - index sur `reference_transaction`, recherchée à chaque webhook.
 *
 * Les clauses IF NOT EXISTS / duplicate_object rendent la migration rejouable
 * sur une base où `synchronize` aurait déjà créé ces colonnes.
 */
export class Sprint2Paiements1755000000000 implements MigrationInterface {
  name = "Sprint2Paiements1755000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "paiements_statut_enum" AS ENUM (
          'EN_ATTENTE', 'PAYE', 'ECHOUE', 'MONTANT_INVALIDE'
        );
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "paiements"
        ADD COLUMN IF NOT EXISTS "statut" "paiements_statut_enum" NOT NULL DEFAULT 'EN_ATTENTE'
    `);
    await queryRunner.query(`
      ALTER TABLE "paiements"
        ADD COLUMN IF NOT EXISTS "montant_recu" numeric(10, 2)
    `);
    await queryRunner.query(`
      ALTER TABLE "paiements"
        ADD COLUMN IF NOT EXISTS "date_confirmation" timestamptz
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_paiements_reference_transaction"
        ON "paiements" ("reference_transaction")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_paiements_reference_transaction"`
    );
    await queryRunner.query(
      `ALTER TABLE "paiements" DROP COLUMN IF EXISTS "date_confirmation"`
    );
    await queryRunner.query(
      `ALTER TABLE "paiements" DROP COLUMN IF EXISTS "montant_recu"`
    );
    await queryRunner.query(
      `ALTER TABLE "paiements" DROP COLUMN IF EXISTS "statut"`
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "paiements_statut_enum"`);
  }
}
