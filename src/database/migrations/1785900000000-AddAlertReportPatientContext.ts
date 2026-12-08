import { MigrationInterface, QueryRunner } from 'typeorm';

// Contexto del paciente en cada reporte de una alerta: la implicancia de la
// incidencia para quien la reporta. Es interno y nunca va en el correo a los
// pacientes del hospital.
export class AddAlertReportPatientContext1785900000000 implements MigrationInterface {
  name = 'AddAlertReportPatientContext1785900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "alert_reports" ADD "patient_context" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "alert_reports" DROP COLUMN "patient_context"`,
    );
  }
}
