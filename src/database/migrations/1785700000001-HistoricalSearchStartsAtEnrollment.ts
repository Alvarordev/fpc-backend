import { MigrationInterface, QueryRunner } from 'typeorm';

// La búsqueda diagnóstica de un enrolamiento histórico en signos y síntomas se
// registraba con la fecha de carga. Se mueve al día real del enrolamiento (al
// mediodía en Lima, como el resto de hechos históricos) para que los
// seguimientos históricos posteriores puedan registrar su resultado.
export class HistoricalSearchStartsAtEnrollment1785700000001 implements MigrationInterface {
  name = 'HistoricalSearchStartsAtEnrollment1785700000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "patient_diagnostic_status_events" ev
       SET "occurred_at" = (e."enrolled_on" + time '12:00') AT TIME ZONE 'America/Lima'
       FROM "enrollments" e
       WHERE e."is_historical"
         AND ev."follow_up_id" = e."follow_up_id"
         AND ev."status" = 'SEARCHING'
         AND ev."occurred_at" > (e."enrolled_on" + time '12:00') AT TIME ZONE 'America/Lima'`,
    );
  }

  // Sin vuelta atrás: la fecha anterior era la de carga, no un dato real.
  public async down(): Promise<void> {}
}
