import { MigrationInterface, QueryRunner } from 'typeorm';

// Ticket #44. En el seguimiento, "¿Le han brindado un diagnóstico no
// oncológico o posible diagnóstico?":
// - No oncológico: se elige de un catálogo nuevo (abierto, se amplía con +).
// - Posible diagnóstico: descarte parcial. No hay cáncer confirmado pero queda
//   una sospecha; se guarda como evento SUSPECTED del estado diagnóstico.
const CATALOG_ITEMS: {
  code: string;
  label: string;
  sortOrder: number;
  aliases?: string[];
}[] = [
  { code: 'GASTRITIS', label: 'Gastritis', sortOrder: 10 },
  { code: 'ANEMIA', label: 'Anemia', sortOrder: 20 },
  {
    code: 'HIPERTENSION_ARTERIAL',
    label: 'Hipertensión arterial',
    sortOrder: 30,
    aliases: ['Hipertensión', 'HTA'],
  },
  {
    code: 'DIABETES_MELLITUS',
    label: 'Diabetes mellitus',
    sortOrder: 40,
    aliases: ['Diabetes'],
  },
  {
    code: 'MIOMA_UTERINO',
    label: 'Mioma uterino',
    sortOrder: 50,
    aliases: ['Mioma', 'Miomatosis uterina'],
  },
  {
    code: 'QUISTE_OVARICO',
    label: 'Quiste ovárico',
    sortOrder: 60,
    aliases: ['Quiste de ovario'],
  },
  {
    code: 'FIBROADENOMA_MAMARIO',
    label: 'Fibroadenoma mamario',
    sortOrder: 70,
    aliases: ['Fibroadenoma'],
  },
  { code: 'MASTITIS', label: 'Mastitis', sortOrder: 80 },
  {
    code: 'NODULO_TIROIDEO_BENIGNO',
    label: 'Nódulo tiroideo benigno',
    sortOrder: 90,
    aliases: ['Nódulo tiroideo'],
  },
  {
    code: 'HIPERPLASIA_PROSTATICA_BENIGNA',
    label: 'Hiperplasia prostática benigna',
    sortOrder: 100,
    aliases: ['HPB', 'Próstata agrandada'],
  },
  {
    code: 'POLIPO',
    label: 'Pólipo',
    sortOrder: 110,
    aliases: ['Pólipo benigno'],
  },
  { code: 'LIPOMA', label: 'Lipoma', sortOrder: 120 },
  {
    code: 'QUERATOSIS_SEBORREICA',
    label: 'Queratosis seborreica',
    sortOrder: 130,
  },
  { code: 'MELASMA', label: 'Melasma', sortOrder: 140 },
  {
    code: 'INFECCION_VPH',
    label: 'Infección por VPH sin lesión maligna',
    sortOrder: 150,
    aliases: ['VPH', 'Virus del papiloma humano'],
  },
  {
    code: 'ULCERA_PEPTICA',
    label: 'Úlcera péptica',
    sortOrder: 160,
    aliases: ['Úlcera gástrica'],
  },
];

export class AddDiagnosticSuspicion1786400000000 implements MigrationInterface {
  name = 'AddDiagnosticSuspicion1786400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" DROP CONSTRAINT IF EXISTS "CHK_patient_diagnostic_status_events_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" ADD CONSTRAINT "CHK_patient_diagnostic_status_events_status" CHECK ("status" IN ('SEARCHING','CONFIRMED','RULED_OUT','SUSPECTED'))`,
    );
    for (const item of CATALOG_ITEMS) {
      await queryRunner.query(
        `INSERT INTO catalog_items (kind, code, label, sort_order, metadata, is_active, is_system)
         VALUES ('non_oncological_diagnosis', $1, $2, $3, $4, true, false)
         ON CONFLICT (kind, code) DO NOTHING`,
        [
          item.code,
          item.label,
          item.sortOrder,
          item.aliases ? JSON.stringify({ aliases: item.aliases }) : null,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM catalog_items WHERE kind = 'non_oncological_diagnosis'`,
    );
    // Un descarte parcial vuelve a ser un descarte.
    await queryRunner.query(
      `UPDATE "patient_diagnostic_status_events" SET "status" = 'RULED_OUT' WHERE "status" = 'SUSPECTED'`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" DROP CONSTRAINT IF EXISTS "CHK_patient_diagnostic_status_events_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_diagnostic_status_events" ADD CONSTRAINT "CHK_patient_diagnostic_status_events_status" CHECK ("status" IN ('SEARCHING','CONFIRMED','RULED_OUT'))`,
    );
  }
}
