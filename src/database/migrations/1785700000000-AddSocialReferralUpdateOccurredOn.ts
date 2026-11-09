import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha real del resultado de una derivación. En la carga histórica el
// resultado se registra meses después: la fecha de carga (created_at) no sirve
// para cerrar la derivación ni para ordenar su historial.
export class AddSocialReferralUpdateOccurredOn1785700000000 implements MigrationInterface {
  name = 'AddSocialReferralUpdateOccurredOn1785700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_social_referral_updates" ADD "occurred_on" date`,
    );
    // Resultados ya cargados: los de un seguimiento histórico ocurrieron en la
    // fecha de ese seguimiento; el resto, el día en que se registraron.
    await queryRunner.query(
      `UPDATE "patient_social_referral_updates" u
       SET "occurred_on" = CASE
         WHEN f."is_historical"
           THEN COALESCE(f."completed_on", f."scheduled_on", (u."created_at" AT TIME ZONE 'America/Lima')::date)
         ELSE (u."created_at" AT TIME ZONE 'America/Lima')::date
       END
       FROM "follow_ups" f
       WHERE f."id" = u."follow_up_id"`,
    );
    await queryRunner.query(
      `UPDATE "patient_social_referral_updates"
       SET "occurred_on" = ("created_at" AT TIME ZONE 'America/Lima')::date
       WHERE "occurred_on" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_social_referral_updates" ALTER COLUMN "occurred_on" SET NOT NULL`,
    );
    // Las derivaciones cerradas toman la fecha de su último resultado, no la
    // del día en que se cargó.
    await queryRunner.query(
      `UPDATE "patient_social_referrals" r
       SET "closed_at" = latest."occurred_on"
       FROM (
         SELECT DISTINCT ON ("referral_id") "referral_id", "occurred_on"
         FROM "patient_social_referral_updates"
         ORDER BY "referral_id", "occurred_on" DESC, "created_at" DESC
       ) latest
       WHERE latest."referral_id" = r."id" AND r."status" = 'CLOSED'`,
    );
  }

  // No restaura los closed_at anteriores: eran la fecha de carga, no la real.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_social_referral_updates" DROP COLUMN "occurred_on"`,
    );
  }
}
