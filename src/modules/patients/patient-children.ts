import { BadRequestException } from '@nestjs/common';
import type { PatientDetails } from '../../database/entities/patient-details.entity';

type ChildrenPatch = Partial<
  Pick<PatientDetails, 'childrenCount' | 'hasChildrenWithoutCount'>
>;

export function patientChildrenPatch(
  hasChildren: boolean | undefined,
  childrenCount: number | null | undefined,
): ChildrenPatch {
  if (hasChildren === false) {
    if (childrenCount != null && childrenCount > 0) {
      throw new BadRequestException(
        'La cantidad de hijos debe ser cero si indica que no tiene hijos.',
      );
    }
    return { childrenCount: 0, hasChildrenWithoutCount: false };
  }
  if (hasChildren === true) {
    if (childrenCount === 0) {
      throw new BadRequestException(
        'Indica una cantidad mayor a cero o selecciona «No indica».',
      );
    }
    return {
      childrenCount: childrenCount ?? null,
      hasChildrenWithoutCount: childrenCount == null,
    };
  }
  return childrenCount === undefined
    ? {}
    : { childrenCount, hasChildrenWithoutCount: false };
}
