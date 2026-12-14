import { MigrationInterface, QueryRunner } from 'typeorm';

// Alertas cargadas desde la carga histórica: se marcan para que solo esa
// carga las edite y para saber quién las registró. Su fecha de creación y la
// de sus eventos son las del hecho original, no la del momento de la carga.
export class AddHistoricalAlerts1786200000000 implements MigrationInterface {
  name = 'AddHistoricalAlerts1786200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD "is_historical" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD "historical_loaded_by_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "FK_alerts_historical_loaded_by_id" FOREIGN KEY ("historical_loaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_alerts_historical_loaded_by_id" ON "alerts" ("historical_loaded_by_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_alerts_historical_loaded_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT IF EXISTS "FK_alerts_historical_loaded_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP COLUMN IF EXISTS "historical_loaded_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP COLUMN IF EXISTS "is_historical"`,
    );
  }
}
