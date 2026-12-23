import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPatientChildrenWithoutCount1786900000000 implements MigrationInterface {
  name = 'AddPatientChildrenWithoutCount1786900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "patient_details" ADD COLUMN "has_children_without_count" boolean NOT NULL DEFAULT false',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "patient_details" DROP COLUMN "has_children_without_count"',
    );
  }
}
