import { MigrationInterface, QueryRunner } from 'typeorm';

// Ticket #53: encuesta de navegación SEPA (indicador AT-007). Su respuesta es
// categórica (Sí, mucho / Sí, un poco / No), así que va en navigation_answer y
// rating queda NULL. Además, las encuestas se pueden corregir y ocultar dejando
// quién lo hizo; el trigger audit_surveys sigue guardando cada cambio.
export class AddSepaNavigationSurvey1786700000000 implements MigrationInterface {
  name = 'AddSepaNavigationSurvey1786700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await dropTypeChecks(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "surveys" ADD CONSTRAINT "CHK_surveys_type" CHECK ("type" IN ('ENROLLMENT', 'THREE_MONTHS', 'PSYCHOONCOLOGY', 'TALK', 'SEPA_NAVIGATION'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "surveys" ALTER COLUMN "rating" DROP NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "surveys"
        ADD "navigation_answer" varchar(20)
          CONSTRAINT "CHK_surveys_navigation_answer" CHECK ("navigation_answer" IN ('MUCH', 'A_LITTLE', 'NO')),
        ADD "updated_by_user_id" uuid REFERENCES "users"("id"),
        ADD "hidden_at" timestamptz,
        ADD "hidden_by_user_id" uuid REFERENCES "users"("id"),
        ADD "hidden_reason" text
    `);
    await queryRunner.query(`
      ALTER TABLE "surveys" ADD CONSTRAINT "CHK_surveys_answer_by_type" CHECK (
        ("type" = 'SEPA_NAVIGATION' AND "rating" IS NULL AND "navigation_answer" IS NOT NULL)
        OR ("type" <> 'SEPA_NAVIGATION' AND "rating" IS NOT NULL AND "navigation_answer" IS NULL)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "surveys" WHERE "type" = 'SEPA_NAVIGATION'`,
    );
    await queryRunner.query(
      `ALTER TABLE "surveys" DROP CONSTRAINT "CHK_surveys_answer_by_type"`,
    );
    await queryRunner.query(`
      ALTER TABLE "surveys"
        DROP COLUMN "navigation_answer",
        DROP COLUMN "updated_by_user_id",
        DROP COLUMN "hidden_at",
        DROP COLUMN "hidden_by_user_id",
        DROP COLUMN "hidden_reason"
    `);
    await queryRunner.query(
      `ALTER TABLE "surveys" ALTER COLUMN "rating" SET NOT NULL`,
    );
    await dropTypeChecks(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "surveys" ADD CONSTRAINT "CHK_surveys_type" CHECK ("type" IN ('ENROLLMENT', 'THREE_MONTHS', 'PSYCHOONCOLOGY', 'TALK'))`,
    );
  }
}

// El CHECK original del tipo no tiene nombre; se reconoce por sus valores.
async function dropTypeChecks(queryRunner: QueryRunner) {
  await queryRunner.query(`
    DO $$
    DECLARE c record;
    BEGIN
      FOR c IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'surveys'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%''ENROLLMENT''%'
          AND pg_get_constraintdef(oid) NOT LIKE '%psychooncology_appointment_id%'
      LOOP
        EXECUTE format('ALTER TABLE surveys DROP CONSTRAINT %I', c.conname);
      END LOOP;
    END $$;
  `);
}
