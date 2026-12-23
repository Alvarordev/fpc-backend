import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePatientIncidents1786800000000 implements MigrationInterface {
  name = 'CreatePatientIncidents1786800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE patient_incidents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
        follow_up_id uuid REFERENCES follow_ups(id) ON DELETE SET NULL,
        status varchar(20) NOT NULL DEFAULT 'REPORTED',
        care_center varchar(255) NOT NULL,
        medical_record_number varchar(100) NOT NULL,
        patient_condition varchar(500) NOT NULL,
        last_medical_action varchar(500) NOT NULL,
        context text NOT NULL,
        needs text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_patient_incidents_status" CHECK (status IN ('REPORTED', 'IN_REVIEW', 'CLOSED'))
      )
    `);
    await queryRunner.query(`
      CREATE TABLE patient_incident_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        incident_id uuid NOT NULL REFERENCES patient_incidents(id) ON DELETE CASCADE,
        author_id uuid REFERENCES users(id) ON DELETE SET NULL,
        follow_up_id uuid REFERENCES follow_ups(id) ON DELETE SET NULL,
        body text,
        status varchar(20),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_patient_incident_events_entry" CHECK (
          (body IS NOT NULL AND status IS NULL) OR
          (body IS NULL AND status IN ('REPORTED', 'IN_REVIEW', 'CLOSED') AND status IS NOT NULL)
        )
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_incidents_patient_updated" ON patient_incidents (patient_id, updated_at, id)',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_incidents_updated" ON patient_incidents (updated_at, id)',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_incident_events_incident_date" ON patient_incident_events (incident_id, created_at, id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE patient_incident_events');
    await queryRunner.query('DROP TABLE patient_incidents');
  }
}
