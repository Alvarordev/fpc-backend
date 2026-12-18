import { PatientHealthSubcategory } from '../../../database/entities/patient-health-subcategory.enum';
import { TreatmentSituation } from '../../../database/entities/treatment-situation.enum';
import {
  deriveCancerSubcategory,
  deriveEnrollmentSubcategory,
} from './patient-health-subcategory.service';

const surgery = (treatmentSituation: TreatmentSituation) => ({
  treatmentType: 'CIRUGIA',
  treatmentSituation,
});

describe('deriveEnrollmentSubcategory (ticket #46)', () => {
  it('keeps the treatment rule when the answer is no or missing', () => {
    const done = [surgery(TreatmentSituation.CULMINADO)];
    expect(deriveCancerSubcategory(done)).toBe(
      PatientHealthSubcategory.UNDER_CONTROLS,
    );
    expect(deriveEnrollmentSubcategory(done, false)).toBe(
      PatientHealthSubcategory.UNDER_CONTROLS,
    );
    expect(deriveEnrollmentSubcategory(done, undefined)).toBe(
      PatientHealthSubcategory.UNDER_CONTROLS,
    );
  });

  it('starts in active treatment when the patient says they are receiving it', () => {
    expect(
      deriveEnrollmentSubcategory(
        [surgery(TreatmentSituation.CULMINADO)],
        true,
      ),
    ).toBe(PatientHealthSubcategory.ACTIVE_TREATMENT);
    expect(deriveEnrollmentSubcategory([], true)).toBe(
      PatientHealthSubcategory.ACTIVE_TREATMENT,
    );
  });

  it('does not override an ongoing palliative treatment', () => {
    expect(
      deriveEnrollmentSubcategory(
        [
          {
            treatmentType: 'CUIDADOS_PALIATIVOS',
            treatmentSituation: TreatmentSituation.EN_PROCESO,
          },
        ],
        true,
      ),
    ).toBe(PatientHealthSubcategory.PALLIATIVE_NO_ACTIVE_TREATMENT);
  });
});
