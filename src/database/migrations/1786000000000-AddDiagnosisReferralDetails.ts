import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDiagnosisReferralDetails1786000000000 implements MigrationInterface {
  name = 'AddDiagnosisReferralDetails1786000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "patient_diagnoses"
        ADD COLUMN "current_care_health_center_id" uuid REFERENCES "health_centers"("id"),
        ADD COLUMN "referral_date" date,
        ADD COLUMN "referral_origin_health_center_id" uuid REFERENCES "health_centers"("id"),
        ADD COLUMN "no_referral_note" text
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "patient_diagnoses"
        DROP COLUMN "no_referral_note",
        DROP COLUMN "referral_origin_health_center_id",
        DROP COLUMN "referral_date",
        DROP COLUMN "current_care_health_center_id"
    `);
  }
}
