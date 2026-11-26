import { MigrationInterface, QueryRunner } from 'typeorm';

// Nombre libre de la institución cuando se marca "Otro". Es un caso poco
// frecuente, así que no amerita un catálogo propio.
export class AddHealthCenterInstitutionOther1785600000000 implements MigrationInterface {
  name = 'AddHealthCenterInstitutionOther1785600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "health_centers" ADD "institution_other" character varying(120)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "health_centers" DROP COLUMN "institution_other"`,
    );
  }
}
