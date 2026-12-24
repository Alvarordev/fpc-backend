import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHealthBackgroundSnapshot1787100000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "patient_health_background_assessments" ADD COLUMN "is_snapshot" boolean NOT NULL DEFAULT false',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "patient_health_background_assessments" DROP COLUMN "is_snapshot"',
    );
  }
}
