import { MigrationInterface, QueryRunner } from 'typeorm';

// "¿Cuándo fue su primer tratamiento?" en el enrolamiento y la carga
// histórica: Sí (con fecha), No o No recuerda. Solo "Sí" guarda fecha.
export class AddEnrollmentFirstTreatment1786300000000 implements MigrationInterface {
  name = 'AddEnrollmentFirstTreatment1786300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "enrollments" ADD "first_treatment_status" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" ADD "first_treatment_date" date`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" ADD CONSTRAINT "CHK_enrollments_first_treatment_status" CHECK ("first_treatment_status" IS NULL OR "first_treatment_status" IN ('YES','NO','DOES_NOT_REMEMBER'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" ADD CONSTRAINT "CHK_enrollments_first_treatment_date" CHECK ("first_treatment_date" IS NULL OR "first_treatment_status" = 'YES')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "enrollments" DROP CONSTRAINT IF EXISTS "CHK_enrollments_first_treatment_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" DROP CONSTRAINT IF EXISTS "CHK_enrollments_first_treatment_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" DROP COLUMN IF EXISTS "first_treatment_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollments" DROP COLUMN IF EXISTS "first_treatment_status"`,
    );
  }
}
