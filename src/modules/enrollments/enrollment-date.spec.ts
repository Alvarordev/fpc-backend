import { FirstTreatmentStatus } from '../../database/entities/enrollment.entity';
import { PatientHealthPhase } from '../../database/entities/patient-health-phase.enum';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { EnrollmentsService } from './enrollments.service';

it('rejects a first treatment dated tomorrow in Lima after UTC midnight', () => {
  jest.useFakeTimers({ now: new Date('2026-12-23T01:00:00Z') });
  try {
    const input = {
      healthPhase: PatientHealthPhase.CANCER_DIAGNOSIS,
      firstTreatmentStatus: FirstTreatmentStatus.YES,
      firstTreatmentDate: '2026-12-23',
    } as CreateEnrollmentDto;

    expect(() =>
      EnrollmentsService.prototype['validateClinicalBranches'](input),
    ).toThrow(
      'La fecha del primer tratamiento no puede ser posterior al enrolamiento.',
    );
  } finally {
    jest.useRealTimers();
  }
});
