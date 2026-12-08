/**
 * Single source for why a patient left the program (patients cache and
 * patient_activity_events). OTHER is legacy only and requires a detail.
 */
export enum DeactivationReason {
  VOLUNTARY = 'VOLUNTARY',
  UNLOCATABLE = 'UNLOCATABLE',
  DECEASED = 'DECEASED',
  TRANSFERRED_OUT = 'TRANSFERRED_OUT',
  OTHER = 'OTHER',
}

/** Un paciente fallecido no vuelve al programa: no se le puede reenrolar. */
export function isDeceased(patient: {
  deactivationReason: DeactivationReason | null;
  deceasedAt: string | null;
}) {
  return (
    patient.deactivationReason === DeactivationReason.DECEASED ||
    Boolean(patient.deceasedAt)
  );
}

export const DECEASED_NO_REENROLLMENT =
  'El paciente falleció; no se puede reenrolar.';
