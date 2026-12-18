import { MigrationInterface, QueryRunner } from 'typeorm';

// Ticket #51. Al completar una cita médica, "Dificultades" se elige del
// catálogo de barreras de acceso (el mismo de los tratamientos), que ahora es
// abierto: los agentes agregan nuevas barreras con +. Se suman las barreras
// del proceso de atención; "Otra" ya existe (OTHER, 90) y queda al final.
const CATALOG_ITEMS: { code: string; label: string; sortOrder: number }[] = [
  {
    code: 'ARBITRARY_CONSULTATION_CANCELLATION',
    label: 'Cancelación arbitraria de consultas médicas',
    sortOrder: 81,
  },
  {
    code: 'ARBITRARY_TREATMENT_SESSION_CANCELLATION',
    label: 'Cancelación arbitraria de sesiones de tratamiento',
    sortOrder: 82,
  },
  {
    code: 'FORGOT_APPOINTMENT',
    label: 'Olvidó que tenía programada la cita',
    sortOrder: 83,
  },
  {
    code: 'NO_MONEY_TO_TRAVEL',
    label: 'No pudo viajar por falta de dinero',
    sortOrder: 84,
  },
  {
    code: 'HEALTH_PROBLEMS',
    label: 'No se presentó por problemas de salud',
    sortOrder: 85,
  },
];

export class AddAppointmentAccessBarriers1786500000000 implements MigrationInterface {
  name = 'AddAppointmentAccessBarriers1786500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const item of CATALOG_ITEMS) {
      await queryRunner.query(
        `INSERT INTO catalog_items (kind, code, label, sort_order, is_active, is_system)
         VALUES ('access_barrier', $1, $2, $3, true, false)
         ON CONFLICT (kind, code) DO NOTHING`,
        [item.code, item.label, item.sortOrder],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM catalog_items WHERE kind = 'access_barrier' AND code = ANY($1)`,
      [CATALOG_ITEMS.map((item) => item.code)],
    );
  }
}
