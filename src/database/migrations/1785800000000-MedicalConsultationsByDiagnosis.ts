import { MigrationInterface, QueryRunner } from 'typeorm';

// Las consultas médicas se registran por diagnóstico: un paciente puede
// enrolarse ya con un segundo diagnóstico oncológico y atenderse por cada uno
// por separado (a veces en la misma especialidad).
// - La cita guarda su diagnóstico y la vigente pasa a ser única por paciente,
//   diagnóstico y especialidad (antes, paciente y especialidad).
// - El diagnóstico guarda si el paciente asiste a sus consultas por él y, si no,
//   la nota de por qué.
const NO_DIAGNOSIS = `'00000000-0000-0000-0000-000000000000'::uuid`;

export class MedicalConsultationsByDiagnosis1785800000000 implements MigrationInterface {
  name = 'MedicalConsultationsByDiagnosis1785800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_medical_appointments" ADD "diagnosis_id" uuid REFERENCES "patient_diagnoses"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_patient_medical_appointments_diagnosis_id" ON "patient_medical_appointments" ("diagnosis_id")`,
    );
    // Pacientes con un solo diagnóstico: sus citas son de ese diagnóstico. Con
    // varios no se puede saber y quedan sin diagnóstico.
    await queryRunner.query(
      `UPDATE "patient_medical_appointments" a
          SET "diagnosis_id" = single_dx."id"
         FROM (
           SELECT (array_agg("id"))[1] AS "id", "patient_id"
             FROM "patient_diagnoses"
            GROUP BY "patient_id"
           HAVING count(*) = 1
         ) single_dx
        WHERE single_dx."patient_id" = a."patient_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "UQ_patient_medical_appointments_current"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_patient_medical_appointments_current" ON "patient_medical_appointments" ("patient_id", "specialty", COALESCE("diagnosis_id", ${NO_DIAGNOSIS})) WHERE "is_current" = true`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnoses" ADD "attending_consultations" boolean`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnoses" ADD "not_attending_consultations_note" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_diagnoses" DROP COLUMN "not_attending_consultations_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnoses" DROP COLUMN "attending_consultations"`,
    );
    // Falla si hay dos citas vigentes de la misma especialidad en distintos
    // diagnósticos: hay que resolverlas a mano antes de volver atrás.
    await queryRunner.query(
      `DROP INDEX "UQ_patient_medical_appointments_current"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_patient_medical_appointments_current" ON "patient_medical_appointments" ("patient_id", "specialty") WHERE "is_current" = true`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_medical_appointments" DROP COLUMN "diagnosis_id"`,
    );
  }
}
