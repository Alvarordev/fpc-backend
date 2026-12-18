import { MigrationInterface, QueryRunner } from 'typeorm';

// "Fecha del hecho" del resultado de la búsqueda diagnóstica: cuándo le
// encontraron el cáncer, se lo descartaron o le dieron un posible diagnóstico.
// occurred_at sigue siendo la fecha del registro, que ordena el historial.
export class AddDiagnosticResultFactDate1786600000000 implements MigrationInterface {
  name = 'AddDiagnosticResultFactDate1786600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" ADD "fact_date" date`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" DROP COLUMN "fact_date"`,
    );
  }
}
