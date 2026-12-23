import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPatientSepaBenefits1787000000000 implements MigrationInterface {
  name = 'AddPatientSepaBenefits1787000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE patient_details
        ADD COLUMN received_nutrition_guide boolean,
        ADD COLUMN received_nutrition_counseling boolean,
        ADD COLUMN sepa_support_groups text[],
        ADD COLUMN sepa_whats_app_channels text[],
        ADD COLUMN attended_sepa_prevenimos_activity boolean
    `);
    await queryRunner.query(`
      CREATE TABLE patient_sepa_workshop_responses (
        follow_up_id uuid PRIMARY KEY REFERENCES follow_ups(id) ON DELETE CASCADE,
        patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
        attended boolean NOT NULL,
        workshops jsonb NOT NULL,
        CONSTRAINT "CHK_patient_sepa_workshops_response" CHECK (attended = (jsonb_array_length(workshops) > 0))
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_sepa_workshops_patient" ON patient_sepa_workshop_responses (patient_id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE patient_sepa_workshop_responses');
    await queryRunner.query(`
      ALTER TABLE patient_details
        DROP COLUMN received_nutrition_guide,
        DROP COLUMN received_nutrition_counseling,
        DROP COLUMN sepa_support_groups,
        DROP COLUMN sepa_whats_app_channels,
        DROP COLUMN attended_sepa_prevenimos_activity
    `);
  }
}
